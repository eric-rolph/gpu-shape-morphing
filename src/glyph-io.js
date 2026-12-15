// Pure font/outline import & export utilities (OpenType paths, UFO .glif, SVG).
// Completely DOM-free so outline conversion and serialization can be unit-tested in Node.

import { layoutGlyphs } from './typesetting.js';

const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

// Split at t=0.5 (de Casteljau) and fit each half with the 3/4 rule.
// Both CFF paths and UFO cubic segments use this same approximation.
function fitCubic(a, b, c, d) {
    const ab = midpoint(a, b), bc = midpoint(b, c), cd = midpoint(c, d);
    const abc = midpoint(ab, bc), bcd = midpoint(bc, cd);
    const mid = midpoint(abc, bcd);
    const control = (p, q, r, s) => ({
        x: (3 * (q.x + r.x) - p.x - s.x) / 4,
        y: (3 * (q.y + r.y) - p.y - s.y) / 4
    });
    return [control(a, ab, abc, mid), mid, control(mid, bcd, cd, d)];
}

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
            const [q1, mid, q2] = fitCubic(
                { x: currentX, y: currentY }, { x: cmd.x1, y: cmd.y1 }, { x: cmd.x2, y: cmd.y2 }, cmd
            );
            addCurve(currentX, currentY, q1.x, q1.y, mid.x, mid.y);
            addCurve(mid.x, mid.y, q2.x, q2.y, cmd.x, cmd.y);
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
    return {
        points: newPoints,
        curves: newCurves,
        // Original control bounds, in 1000-em units for font runs.
        bounds: {
            width: bounds.maxX - bounds.minX, height: bounds.maxY - bounds.minY,
            top: -bounds.minY, bottom: -bounds.maxY
        }
    };
}

// Apply spacing before normalization so it affects outlines, morphs and exports.
export function extractFontGeometry(font, text, settings = {}) {
    if (!font || !text) return null;
    if (!font.stringToGlyphs || !font.glyphs || !font.tables) {
        return extractPathCommandsGeometry(font.getPath(text, 0, 0, 1000).commands);
    }
    const run = layoutGlyphs(font, text, settings);
    const geometry = extractPathCommandsGeometry(run.flatMap(({ glyph, x }) => glyph.getPath(x, 0, 1000).commands));
    if (!geometry) return null;
    const last = run.at(-1);
    const scale = 1000 / font.unitsPerEm;
    const height = (key, ref) => {
        const value = font.tables.os2?.[key];
        if (value > 0) return value * scale;
        // Some older fonts omit these fields. Use the flat reference
        // glyphs when present and leave unavailable guides out.
        const index = font.charToGlyphIndex(ref);
        return index ? font.glyphs.get(index).getBoundingBox().y2 * scale : null;
    };
    geometry.metrics = {
        advance: last.x + (last.glyph.advanceWidth || 0) * scale,
        glyphs: run.length,
        cap: height('sCapHeight', 'H'),
        xHeight: height('sxHeight', 'x')
    };
    return geometry;
}

// The on-curve endpoint identifies the segment type in a UFO contour.
export function glifContourToQuads(pts) {
    if (pts.length < 2) return [];

    // Start at an anchor, creating one for a purely off-curve quadratic ring.
    const first = pts.findIndex(p => p.on);
    const ring = first < 0
        ? [{ ...midpoint(pts[0], pts[1]), on: true }, ...pts.slice(1), pts[0]]
        : pts.slice(first).concat(pts.slice(0, first));
    ring.push(ring[0]);
    const quads = [];
    const xy = p => ({ x: p.x, y: p.y });
    for (let i = 0; i < ring.length - 1;) {
        let j = i + 1;
        while (!ring[j].on) j++;
        let p0 = xy(ring[i]);
        const end = xy(ring[j]);
        if (j === i + 1) {
            quads.push({ p0, p1: midpoint(p0, end), p2: end });
        } else if (ring[j].type === 'curve' && j === i + 3) {
            const [q1, mid, q2] = fitCubic(p0, ring[i + 1], ring[i + 2], end);
            quads.push({ p0, p1: q1, p2: mid }, { p0: mid, p1: q2, p2: end });
        } else {
            // Consecutive quadratic controls share an implied on-curve midpoint.
            for (let k = i + 1; k < j; k++) {
                const p2 = k + 1 === j ? end : midpoint(ring[k], ring[k + 1]);
                quads.push({ p0, p1: xy(ring[k]), p2 });
                p0 = p2;
            }
        }
        i = j;
    }
    return quads;
}

// Normalize raw UFO contour point lists `Array<Array<{x, y, on, type?}>>` against the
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
            on: Boolean(pt.on),
            type: pt.type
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

// One path definition feeds the print, the echo layers, and the Canvas fallback.
// The atlas-free GPU renderer continues to consume the actual quadratic points.
export function glyphPath(points, curves) {
    const coord = index => {
        const point = points[index];
        return `${+point.x.toFixed(7)} ${+point.y.toFixed(7)}`;
    };
    let path = '';
    let end = null;
    for (const [a, b, c] of curves) {
        const start = coord(a);
        if (end !== start) path += (end ? ' Z M ' : 'M ') + start;
        end = coord(c);
        path += ` Q ${coord(b)} ${end}`;
    }
    return path && path + ' Z';
}

export function buildSVG(points, curves, view = {}) {
    const {
        width = 1024, height = 1024, x = width / 2, y = height / 2, scale = 256,
        ink = '#111111', paper, background = true, echoes = [], stroke = .005, outline = false
    } = view;
    const color = hex => /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#111111';
    const layers = echoes.map(({ dx, dy }) => `<use href="#glyph" x="${dx}" y="${dy}" fill="${color(paper)}" stroke="${color(ink)}"/>`);
    const paint = outline ? `fill="none" stroke="${color(ink)}"` : `fill="${color(ink)}"`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
    <defs><path id="glyph" fill-rule="nonzero" d="${glyphPath(points, curves)}"/></defs>
    ${paper && background ? `<rect width="100%" height="100%" fill="${color(paper)}"/>` : ''}
    <g transform="translate(${x} ${y}) scale(${scale})" stroke-width="${stroke}" stroke-linejoin="round">
        <g transform="scale(1, -1)">
            ${layers.join('\n            ')}
            <use href="#glyph" ${paint}/>
        </g>
    </g>
</svg>`;
}
