// Pure font/outline import & export utilities (OpenType paths, UFO .glif, SVG).
// Completely DOM-free so outline conversion and serialization can be unit-tested in Node.

// Convert an OpenType.js path command list into flat normalized quadratic geometry.
export function extractPathCommandsGeometry(commands) {
    if (!Array.isArray(commands) || commands.length === 0) return null;

    const newPoints = [];
    const newCurves = [];

    let currentX = 0, currentY = 0;
    let startX = 0, startY = 0;

    // Bounds tracking — include control points (x1/y1, x2/y2) so wide curve
    // handles can't push geometry outside the normalized viewport.
    const bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
    const track = (x, y) => {
        if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return;
        bounds.minX = Math.min(bounds.minX, x);
        bounds.maxX = Math.max(bounds.maxX, x);
        bounds.minY = Math.min(bounds.minY, y);
        bounds.maxY = Math.max(bounds.maxY, y);
    };
    commands.forEach(cmd => {
        track(cmd.x, cmd.y);
        track(cmd.x1, cmd.y1);
        track(cmd.x2, cmd.y2);
    });
    if (!Number.isFinite(bounds.minX)) return null; // nothing drawable (e.g. whitespace only)

    const scale = 1.6 / Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY, 1e-6);
    const offsetX = -(bounds.minX + bounds.maxX) * 0.5 * scale;
    const offsetY = -(bounds.minY + bounds.maxY) * 0.5 * scale;

    const addCurve = (p0x, p0y, p1x, p1y, p2x, p2y) => {
        const scP0 = { x: p0x * scale + offsetX, y: -(p0y * scale + offsetY) };
        const scP1 = { x: p1x * scale + offsetX, y: -(p1y * scale + offsetY) };
        const scP2 = { x: p2x * scale + offsetX, y: -(p2y * scale + offsetY) };

        const idx = newPoints.length;
        newPoints.push({ id: idx, x: scP0.x, y: scP0.y });
        newPoints.push({ id: idx + 1, x: scP1.x, y: scP1.y });
        newPoints.push({ id: idx + 2, x: scP2.x, y: scP2.y });
        newCurves.push([idx, idx + 1, idx + 2]);
    };

    commands.forEach(cmd => {
        if (cmd.type === 'M') {
            currentX = cmd.x; currentY = cmd.y;
            startX = cmd.x; startY = cmd.y;
        } else if (cmd.type === 'L') {
            // Convert line to exact quadratic
            const cx = (currentX + cmd.x) / 2, cy = (currentY + cmd.y) / 2;
            addCurve(currentX, currentY, cx, cy, cmd.x, cmd.y);
            currentX = cmd.x; currentY = cmd.y;
        } else if (cmd.type === 'Q') {
            addCurve(currentX, currentY, cmd.x1, cmd.y1, cmd.x, cmd.y);
            currentX = cmd.x; currentY = cmd.y;
        } else if (cmd.type === 'C') {
            // Cubic -> two quadratics: split at t=0.5 (de Casteljau), then fit
            // each half with the standard 3/4-rule control point. Far closer to
            // CFF outlines than a single midpoint quad.
            const x01 = (currentX + cmd.x1) / 2, y01 = (currentY + cmd.y1) / 2;
            const x12 = (cmd.x1 + cmd.x2) / 2, y12 = (cmd.y1 + cmd.y2) / 2;
            const x23 = (cmd.x2 + cmd.x) / 2, y23 = (cmd.y2 + cmd.y) / 2;
            const x012 = (x01 + x12) / 2, y012 = (y01 + y12) / 2;
            const x123 = (x12 + x23) / 2, y123 = (y12 + y23) / 2;
            const mx = (x012 + x123) / 2, my = (y012 + y123) / 2;
            // Quad control for cubic (P0,C1,C2,P3) ~ (3(C1+C2) - P0 - P3) / 4
            const q1x = (3 * (x01 + x012) - currentX - mx) / 4;
            const q1y = (3 * (y01 + y012) - currentY - my) / 4;
            const q2x = (3 * (x123 + x23) - mx - cmd.x) / 4;
            const q2y = (3 * (y123 + y23) - my - cmd.y) / 4;
            addCurve(currentX, currentY, q1x, q1y, mx, my);
            addCurve(mx, my, q2x, q2y, cmd.x, cmd.y);
            currentX = cmd.x; currentY = cmd.y;
        } else if (cmd.type === 'Z') {
            // Close the contour explicitly so chains form closed rings
            if (Math.abs(currentX - startX) > 1e-6 || Math.abs(currentY - startY) > 1e-6) {
                const cx = (currentX + startX) / 2, cy = (currentY + startY) / 2;
                addCurve(currentX, currentY, cx, cy, startX, startY);
            }
            currentX = startX; currentY = startY;
        }
    });

    if (newCurves.length === 0) return null;
    return { points: newPoints, curves: newCurves };
}

// Extract normalized geometry for `text` from an opentype.js Font instance.
export function extractFontGeometry(font, text) {
    if (!font || !text) return null;
    const path = font.getPath(text, 0, 0, 1000);
    return extractPathCommandsGeometry(path.commands);
}

// Decode one UFO .glif contour (points with on/off-curve flags) into a closed
// chain of quadratics. Runs of consecutive off-curve points get TrueType-style
// implied on-curve midpoints. This honors the actual outline semantics, so
// glyphs exported from this app (or any UFO editor) round-trip correctly.
export function glifContourToQuads(pts) {
    if (pts.length < 2) return [];

    // Insert implied on-curve midpoints between consecutive off-curves
    const expanded = [];
    for (let i = 0; i < pts.length; i++) {
        const cur = pts[i], next = pts[(i + 1) % pts.length];
        expanded.push(cur);
        if (!cur.on && !next.on) {
            expanded.push({ x: (cur.x + next.x) / 2, y: (cur.y + next.y) / 2, on: true });
        }
    }

    // Rotate so the ring starts on an on-curve point
    const firstOn = expanded.findIndex(p => p.on);
    if (firstOn === -1) return [];
    const ring = expanded.slice(firstOn).concat(expanded.slice(0, firstOn));

    // Walk: on-curve -> on-curve is a straight segment (degenerate quad);
    // on-curve -> off-curve -> on-curve is one quadratic.
    const quads = [];
    let i = 0;
    while (i < ring.length) {
        const p0 = ring[i];
        const p1 = ring[(i + 1) % ring.length];
        if (p1.on) {
            quads.push({
                p0: { x: p0.x, y: p0.y },
                p1: { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 },
                p2: { x: p1.x, y: p1.y }
            });
            i += 1;
        } else {
            const p2 = ring[(i + 2) % ring.length];
            quads.push({ p0: { x: p0.x, y: p0.y }, p1: { x: p1.x, y: p1.y }, p2: { x: p2.x, y: p2.y } });
            i += 2;
        }
    }
    return quads;
}

// Normalize raw UFO contour point lists `Array<Array<{x, y, on}>>` against the
// bounds of the WHOLE glyph (never per contour, which would blow counters up to
// the outer outline's size) and convert to flat indexed quadratic geometry.
export function normalizeGlifContours(rawContours) {
    const bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
    const cleanedContours = rawContours.map(contour =>
        contour.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y))
    );

    cleanedContours.forEach(contour => {
        contour.forEach(pt => {
            bounds.minX = Math.min(bounds.minX, pt.x);
            bounds.maxX = Math.max(bounds.maxX, pt.x);
            bounds.minY = Math.min(bounds.minY, pt.y);
            bounds.maxY = Math.max(bounds.maxY, pt.y);
        });
    });

    if (!Number.isFinite(bounds.minX)) {
        return { ok: false, reason: 'NO_POINTS' };
    }

    const scale = 1.6 / Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY, 1e-6);
    const offsetX = -(bounds.minX + bounds.maxX) * 0.5 * scale;
    const offsetY = -(bounds.minY + bounds.maxY) * 0.5 * scale;

    const newPoints = [];
    const newCurves = [];

    cleanedContours.forEach(contour => {
        const pts = contour.map(pt => ({
            x: pt.x * scale + offsetX,
            y: pt.y * scale + offsetY,
            on: Boolean(pt.on)
        }));

        glifContourToQuads(pts).forEach(q => {
            const idx = newPoints.length;
            newPoints.push({ id: idx, x: q.p0.x, y: q.p0.y });
            newPoints.push({ id: idx + 1, x: q.p1.x, y: q.p1.y });
            newPoints.push({ id: idx + 2, x: q.p2.x, y: q.p2.y });
            newCurves.push([idx, idx + 1, idx + 2]);
        });
    });

    if (newCurves.length === 0) {
        return { ok: false, reason: 'NO_CONTOURS' };
    }

    return { ok: true, points: newPoints, curves: newCurves };
}

function escapeXmlAttr(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

// Build a UFO .glif document from indexed quadratic geometry, walking the curve
// list so on-curve points get type="qcurve", control points stay untyped
// (offcurve), and discontinuities start a new contour.
export function buildGlifXML(points, curves, glyphName = 'morphed_export') {
    const fmt = (pt) => `x="${Math.round((pt.x + 1.0) * 500.0)}" y="${Math.round((pt.y + 1.0) * 500.0)}"`;
    const samePos = (a, b) => Math.abs(a.x - b.x) < 1e-3 && Math.abs(a.y - b.y) < 1e-3;

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<glyph name="${escapeXmlAttr(glyphName)}" format="2">\n  <outline>\n`;
    let contourStart = null;

    for (let i = 0; i < curves.length; i++) {
        const p0 = points[curves[i][0]];
        const p1 = points[curves[i][1]];
        const p2 = points[curves[i][2]];

        const prevEnd = i > 0 ? points[curves[i - 1][2]] : null;
        if (!prevEnd || !samePos(prevEnd, p0)) {
            if (contourStart) xml += `    </contour>\n`;
            xml += `    <contour>\n      <point ${fmt(p0)} type="qcurve"/>\n`;
            contourStart = p0;
        }

        xml += `      <point ${fmt(p1)}/>\n`;

        // Suppress the closing on-curve point when the contour wraps back to its
        // start — UFO contours are implicitly closed.
        const nextStart = i + 1 < curves.length ? points[curves[i + 1][0]] : null;
        const endsContour = !nextStart || !samePos(nextStart, p2);
        if (!(endsContour && samePos(p2, contourStart))) {
            xml += `      <point ${fmt(p2)} type="qcurve"/>\n`;
        }
    }
    if (contourStart) xml += `    </contour>\n`;
    xml += `  </outline>\n</glyph>`;
    return xml;
}

// Build an SVG from indexed quadratic geometry. fill-rule="nonzero" matches the
// shader's winding test (winding != 0).
export function buildSVG(points, curves) {
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 4 4" width="1024" height="1024">\n`;
    // Invert Y axis to match graphic design space (WebGL Y points up, SVG Y points down)
    svg += `  <g transform="scale(1, -1)">\n`;
    svg += `    <path fill="#6366f1" fill-rule="nonzero" d="`;

    for (let i = 0; i < curves.length; i++) {
        const p0 = points[curves[i][0]];
        const p1 = points[curves[i][1]];
        const p2 = points[curves[i][2]];

        // Continuous path logic (start subpath if P0 doesn't match last P2)
        if (i === 0) {
            svg += `M ${p0.x} ${p0.y} `;
        } else {
            const lastP2 = points[curves[i - 1][2]];
            if (Math.abs(lastP2.x - p0.x) > 0.001 || Math.abs(lastP2.y - p0.y) > 0.001) {
                svg += `Z M ${p0.x} ${p0.y} `;
            }
        }
        svg += `Q ${p1.x} ${p1.y} ${p2.x} ${p2.y} `;
    }
    if (curves.length > 0) svg += `Z`;
    svg += `" />\n  </g>\n</svg>`;
    return svg;
}
