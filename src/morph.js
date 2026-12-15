// Pure per-frame glyph deformation pipeline and vector flaw (kink) detection.
// All functions accept optional caller-managed scratch buffers to avoid
// per-frame allocations inside the 60 FPS render loop.

const EPSILON = 1e-9;
const MITER_LIMIT = 2.5;

export function createNormalsBuffer(pointCount) {
    return Array.from({ length: pointCount }, () => ({ x: 0, y: 0, count: 0, join: 0, incoming: -1 }));
}

function coincident(a, b) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < EPSILON;
}

// A zero-length curve (e.g. a disappearing serif) can give one join several
// indices. Treat the whole run as one anchor, including across the ring seam.
function groupJoins(points, curves, scratch) {
    for (let i = 0; i < points.length; i++) scratch[i].join = i;
    for (const c of curves) {
        const a = points[c[0]], b = points[c[1]], d = points[c[2]];
        if (coincident(a, b) && coincident(a, d)) {
            scratch[c[1]].join = scratch[c[2]].join = scratch[c[0]].join;
        }
    }
    for (const n of scratch) n.join = scratch[n.join].join;
}

// The two legs of a quadratic's control polygon are its endpoint tangents.
// Add a unit left normal to both ends of the leg, including the handle.
function addNormal(a, b, n0, n1) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const length = Math.sqrt(dx * dx + dy * dy);
    if (length < EPSILON) return; // a missing contour collapses to a point
    const nx = -dy / length, ny = dx / length;
    n0.x += nx;
    n0.y += ny;
    n0.count++;
    n1.x += nx;
    n1.y += ny;
    n1.count++;
}

export function accumulateVertexNormals(points, curves, normals = createNormalsBuffer(points.length)) {
    groupJoins(points, curves, normals);
    for (let i = 0; i < points.length; i++) {
        normals[i].x = 0;
        normals[i].y = 0;
        normals[i].count = 0;
    }

    for (const c of curves) {
        const p0 = points[c[0]];
        const p1 = points[c[1]];
        const p2 = points[c[2]];

        // A coincident handle still has a limiting tangent along the chord.
        const n0 = normals[normals[c[0]].join], n1 = normals[c[1]], n2 = normals[normals[c[2]].join];
        addNormal(p0, coincident(p1, p0) ? p2 : p1, n0, n1);
        addNormal(coincident(p1, p2) ? p0 : p1, p2, n1, n2);
    }
    for (const n of normals) {
        const join = normals[n.join];
        n.x = join.x;
        n.y = join.y;
        n.count = join.count;
    }

    return normals;
}

// Interpolate between rounded joins (-1), the original drawing (0), and
// straight facets (+1). The compiler shares anchor indices within each ring.
function adjustTension(points, curves, amount, scratch) {
    if (amount > 0) {
        for (const c of curves) {
            const start = points[c[0]], handle = points[c[1]], end = points[c[2]];
            handle.x += ((start.x + end.x) / 2 - handle.x) * amount;
            handle.y += ((start.y + end.y) / 2 - handle.y) * amount;
        }
        return;
    }
    groupJoins(points, curves, scratch);
    for (const n of scratch) n.incoming = -1;
    for (const c of curves) {
        if (scratch[c[1]].join !== c[1]) continue;
        scratch[scratch[c[2]].join].incoming = c[1];
    }
    for (const c of curves) {
        if (scratch[c[1]].join !== c[1]) continue;
        const index = scratch[c[0]].join;
        const handle = points[scratch[index].incoming];
        if (!handle) continue;
        // At full rounding the anchor lies on the line between its handles.
        // Preserve their length ratio so a smooth join never slides sideways.
        const end = points[index], other = points[c[1]];
        const a = Math.hypot(handle.x - end.x, handle.y - end.y);
        const b = Math.hypot(other.x - end.x, other.y - end.y);
        if (a + b < EPSILON) continue;
        const t = a / (a + b);
        end.x += (handle.x + (other.x - handle.x) * t - end.x) * -amount;
        end.y += (handle.y + (other.y - handle.y) * t - end.y) * -amount;
    }
    for (let i = 0; i < points.length; i++) {
        const join = scratch[i].join;
        points[i].x = points[join].x;
        points[i].y = points[join].y;
    }
}

// A missing counter grows from a single point. Its weight must grow by the
// same fraction or it will invert and flash into view near the endpoint.
function scaleMissingContours(master, curves, offsets, fraction) {
    let first = 0;
    let missing = true;
    for (let i = 0; i < curves.length; i++) {
        const c = curves[i];
        const start = master[curves[first][0]];
        missing &&= coincident(start, master[c[1]]) && coincident(start, master[c[2]]);
        if (c[2] !== curves[first][0]) continue;
        if (missing) {
            // In a closed compiled ring each anchor and handle occurs once
            // in the first two slots of a curve.
            for (let j = first; j <= i; j++) {
                for (let k = 0; k < 2; k++) {
                    const offset = offsets[curves[j][k]];
                    offset.x *= fraction;
                    offset.y *= fraction;
                }
            }
        }
        first = i + 1;
        missing = true;
    }
}

function adjustWeight(points, basePoints, curves, normals, weightX, weightY, targetPoints, blend) {
    accumulateVertexNormals(points, curves, normals);

    // TrueType and CFF can wind in opposite directions. Use signed area of
    // the source (integrated over each quadratic, up to a constant factor)
    // to choose a stable outward direction through the entire interpolation.
    let area = 0;
    for (const c of curves) {
        const a = basePoints[c[0]], b = basePoints[c[1]], d = basePoints[c[2]];
        area += 2 * (a.x * b.y - a.y * b.x + b.x * d.y - b.y * d.x) + a.x * d.y - a.y * d.x;
    }
    const sign = area > 0 ? -1 : 1;
    for (const n of normals) {
        // The reciprocal length of the mean normal gives the miter scale:
        // square corners retain the same stroke thickness as the stem.
        const length = Math.sqrt(n.x * n.x + n.y * n.y);
        if (length < EPSILON) {
            n.x = n.y = 0;
            continue;
        }
        const scale = sign * Math.min(n.count / length, MITER_LIMIT) / length;
        n.x *= scale * weightX;
        n.y *= scale * weightY;
    }

    // Different X/Y weights or a capped sharp join can move the endpoints
    // of a straight stem by different amounts. Keep its handle on the line.
    for (const c of curves) {
        const a = points[c[0]], b = points[c[1]], d = points[c[2]];
        const dx = d.x - a.x, dy = d.y - a.y;
        const length2 = dx * dx + dy * dy;
        if (length2 < EPSILON * EPSILON) continue;
        if (Math.abs((b.x - a.x) * dy - (b.y - a.y) * dx) > EPSILON * length2) continue;
        const t = ((b.x - a.x) * dx + (b.y - a.y) * dy) / length2;
        if (t < 0 || t > 1) continue;
        const n0 = normals[c[0]], n1 = normals[c[1]], n2 = normals[c[2]];
        n1.x = n0.x + (n2.x - n0.x) * t;
        n1.y = n0.y + (n2.y - n0.y) * t;
    }
    if (blend > 0 && blend < 1 && targetPoints?.length === points.length) {
        scaleMissingContours(basePoints, curves, normals, blend);
        scaleMissingContours(targetPoints, curves, normals, 1 - blend);
    }
    for (let i = 0; i < points.length; i++) {
        points[i].x += normals[i].x;
        points[i].y += normals[i].y;
    }
}

// Apply master blend, tension morph, breathing pulse, algorithmic weight
// extrusion, and italic shear to basePoints -> currentPoints.
export function applyMorphFrame({
    basePoints,
    targetPoints = null,
    curves,
    currentPoints = basePoints.map(p => ({ x: p.x, y: p.y })),
    normals = createNormalsBuffer(basePoints.length),
    params = {}
}) {
    const {
        glyphBlend = 0.0,
        tension = 0.0,
        weightX = 0.0,
        weightY = 0.0,
        slant = 0.0,
        isBreathing = false,
        time = 0.0
    } = params;

    // Reset tracking structures to base
    for (let i = 0; i < currentPoints.length; i++) {
        currentPoints[i].x = basePoints[i].x;
        currentPoints[i].y = basePoints[i].y;
    }

    // basePoints/targetPoints share topology (built by compileMorphPair), so
    // a straight control-point lerp interpolates the two exact outlines.
    if (glyphBlend > 0 && targetPoints && targetPoints.length === currentPoints.length) {
        for (let i = 0; i < currentPoints.length; i++) {
            currentPoints[i].x += (targetPoints[i].x - currentPoints[i].x) * glyphBlend;
            currentPoints[i].y += (targetPoints[i].y - currentPoints[i].y) * glyphBlend;
        }
    }

    if (tension !== 0.0) adjustTension(currentPoints, curves, tension, normals);

    if (isBreathing) {
        const scale = 1.0 + Math.sin(time * 6.0) * 0.05;
        for (let i = 0; i < currentPoints.length; i++) {
            currentPoints[i].x *= scale;
            currentPoints[i].y *= scale;
        }
    }

    if (weightX !== 0.0 || weightY !== 0.0) {
        adjustWeight(currentPoints, basePoints, curves, normals, weightX, weightY, targetPoints, glyphBlend);
    }

    if (slant !== 0.0) {
        for (let i = 0; i < currentPoints.length; i++) {
            currentPoints[i].x += currentPoints[i].y * slant;
        }
    }

    return currentPoints;
}

// Flags curves whose leading control handle collapses near p0 (sharp inner fold).
export function detectKinks(points, curves, showFlaws, outKinks = new Float32Array(curves.length)) {
    for (let i = 0; i < curves.length; i++) {
        outKinks[i] = 0.0;
        if (showFlaws) {
            const dx = points[curves[i][1]].x - points[curves[i][0]].x;
            const dy = points[curves[i][1]].y - points[curves[i][0]].y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 0.02) outKinks[i] = 1.0;
        }
    }
    return outKinks;
}
