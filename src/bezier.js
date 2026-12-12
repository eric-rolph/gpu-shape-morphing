// Pure quadratic Bezier math and contour correspondence compiler.
// Builds a 1:1 curve correspondence between two arbitrary glyph outlines so the
// render loop can lerp control points. Curve counts are equalized with exact
// de Casteljau subdivision, so both masters render with zero shape error at
// blend 0 and 1 — the interpolation is between true outlines, not resamplings.

import { MAX_CURVES } from './shapes.js';

export function sampleQuad(c, t) {
    const it = 1 - t;
    return {
        x: it * it * c.p0.x + 2.0 * t * it * c.p1.x + t * t * c.p2.x,
        y: it * it * c.p0.y + 2.0 * t * it * c.p1.y + t * t * c.p2.y
    };
}

// Unit tangent vector of quadratic Bezier (p0, p1, p2) at parameter t.
export function getTangent(p0, p1, p2, t) {
    const invT = 1.0 - t;
    const dx = 2.0 * invT * (p1.x - p0.x) + 2.0 * t * (p2.x - p1.x);
    const dy = 2.0 * invT * (p1.y - p0.y) + 2.0 * t * (p2.y - p1.y);
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len === 0) return { x: 1, y: 0 };
    return { x: dx / len, y: dy / len };
}

export function curvePolyLength(c) {
    return Math.hypot(c.p1.x - c.p0.x, c.p1.y - c.p0.y) + Math.hypot(c.p2.x - c.p1.x, c.p2.y - c.p1.y);
}

// Exact split of one quadratic into two at t=0.5 (de Casteljau): the union of
// the halves traces the identical locus, so subdivision never distorts a master.
export function splitQuad(c) {
    const m01 = { x: (c.p0.x + c.p1.x) / 2, y: (c.p0.y + c.p1.y) / 2 };
    const m12 = { x: (c.p1.x + c.p2.x) / 2, y: (c.p1.y + c.p2.y) / 2 };
    const mid = { x: (m01.x + m12.x) / 2, y: (m01.y + m12.y) / 2 };
    return [
        { p0: { x: c.p0.x, y: c.p0.y }, p1: m01, p2: { x: mid.x, y: mid.y } },
        { p0: { x: mid.x, y: mid.y }, p1: m12, p2: { x: c.p2.x, y: c.p2.y } }
    ];
}

// Split flat indexed geometry into closed contours of {p0, p1, p2} curve records.
// A contour break is any positional discontinuity between one curve's end and
// the next curve's start.
export function splitContours(geom) {
    const out = [];
    let current = null;
    for (let i = 0; i < geom.curves.length; i++) {
        const [a, b, c] = geom.curves[i];
        const p0 = geom.points[a], p1 = geom.points[b], p2 = geom.points[c];
        const prev = i > 0 ? geom.points[geom.curves[i - 1][2]] : null;
        if (!prev || Math.abs(prev.x - p0.x) > 1e-6 || Math.abs(prev.y - p0.y) > 1e-6) {
            current = [];
            out.push(current);
        }
        current.push({ p0: { x: p0.x, y: p0.y }, p1: { x: p1.x, y: p1.y }, p2: { x: p2.x, y: p2.y } });
    }
    return out;
}

export function contourSignedArea(contour) {
    // Shoelace over a sampled polyline — 4 samples per curve is plenty for
    // size ranking and orientation.
    const samples = [];
    contour.forEach(c => {
        for (let k = 0; k < 4; k++) samples.push(sampleQuad(c, k / 4));
    });
    let area = 0;
    for (let i = 0; i < samples.length; i++) {
        const a = samples[i], b = samples[(i + 1) % samples.length];
        area += a.x * b.y - b.x * a.y;
    }
    return area / 2;
}

export function contourCentroid(contour) {
    let sx = 0, sy = 0, n = 0;
    contour.forEach(c => {
        for (let k = 0; k < 4; k++) {
            const s = sampleQuad(c, k / 4);
            sx += s.x;
            sy += s.y;
            n++;
        }
    });
    if (n === 0) return { x: 0, y: 0 };
    return { x: sx / n, y: sy / n };
}

export function subdivideToCount(contour, N) {
    const out = contour.map(c => ({ p0: { ...c.p0 }, p1: { ...c.p1 }, p2: { ...c.p2 } }));
    if (out.length === 0) return out;
    while (out.length < N) {
        let longest = -1, li = 0;
        for (let i = 0; i < out.length; i++) {
            const l = curvePolyLength(out[i]);
            if (l > longest) { longest = l; li = i; }
        }
        out.splice(li, 1, ...splitQuad(out[li]));
    }
    return out;
}

export function reverseContour(contour) {
    return contour.slice().reverse().map(c => ({ p0: { ...c.p2 }, p1: { ...c.p1 }, p2: { ...c.p0 } }));
}

// Cyclic phase alignment: rotate ring b so its curve start points sit closest
// to a's, preventing twisting morphs.
export function bestRingRotation(a, b) {
    const N = a.length;
    let best = 0, bestCost = Infinity;
    for (let k = 0; k < N; k++) {
        let cost = 0;
        for (let i = 0; i < N; i++) {
            const pa = a[i].p0, pb = b[(i + k) % N].p0;
            const dx = pa.x - pb.x, dy = pa.y - pb.y;
            cost += dx * dx + dy * dy;
            if (cost >= bestCost) break;
        }
        if (cost < bestCost) { bestCost = cost; best = k; }
    }
    return b.slice(best).concat(b.slice(0, best));
}

export function degenerateContour(center, N) {
    const out = [];
    for (let i = 0; i < N; i++) {
        out.push({ p0: { ...center }, p1: { ...center }, p2: { ...center } });
    }
    return out;
}

// Pair two contour sets: largest against largest (outers match outers, counters
// match counters), pad count mismatches with point-contours so extra holes grow
// from / collapse to their partner's centroid, then equalize curve counts and
// align orientation + ring phase per pair.
export function pairContourSets(contoursA, contoursB) {
    const byArea = list => list
        .map(c => ({ c, a: Math.abs(contourSignedArea(c)) }))
        .sort((u, v) => v.a - u.a)
        .map(o => o.c);
    const A = byArea(contoursA);
    let B = byArea(contoursB);

    // Normalize orientation ONCE per shape, keyed off the dominant contours.
    // Flipping per pair would break B's internal outer/counter winding
    // relationship whenever a pair involves a zero-area degenerate (the
    // counter would stop canceling its outer and render filled).
    if (A.length && B.length && contourSignedArea(A[0]) * contourSignedArea(B[0]) < -1e-12) {
        B = B.map(reverseContour);
    }

    const n = Math.max(A.length, B.length);
    const outA = [], outB = [];
    for (let i = 0; i < n; i++) {
        let a = A[i], b = B[i];
        if (!a) a = degenerateContour(contourCentroid(b), b.length);
        if (!b) b = degenerateContour(contourCentroid(a), a.length);
        const N = Math.max(a.length, b.length);
        a = subdivideToCount(a, N);
        b = subdivideToCount(b, N);
        b = bestRingRotation(a, b);
        outA.push(a);
        outB.push(b);
    }
    return { src: outA, dst: outB };
}

// Flatten contours back to indexed geometry. Join points within a ring share an
// index (and rings close back onto their start index) so the per-point normal
// accumulation keeps weight extrusion continuous across curve joins.
export function flattenContours(contours) {
    const points = [], curves = [];
    contours.forEach(contour => {
        if (contour.length === 0) return;
        const startIdx = points.length;
        let lastIdx = -1;
        for (let i = 0; i < contour.length; i++) {
            const c = contour[i];
            const i0 = (i === 0) ? (points.push({ id: points.length, x: c.p0.x, y: c.p0.y }) - 1) : lastIdx;
            const i1 = points.push({ id: points.length, x: c.p1.x, y: c.p1.y }) - 1;
            const i2 = (i === contour.length - 1)
                ? startIdx
                : (points.push({ id: points.length, x: c.p2.x, y: c.p2.y }) - 1);
            curves.push([i0, i1, i2]);
            lastIdx = i2;
        }
    });
    return { points, curves };
}

// Compile source (and optional target) glyph geometry into shared-topology
// indexed buffers ready for real-time control-point interpolation.
export function compileMorphPair(sourceGeom, targetGeom, maxCurves = MAX_CURVES) {
    if (!sourceGeom) return null;
    const src = splitContours(sourceGeom);
    if (targetGeom) {
        const paired = pairContourSets(src, splitContours(targetGeom));
        const totalCurves = paired.src.reduce((s, c) => s + c.length, 0);
        if (totalCurves > maxCurves) {
            return { ok: false, reason: 'MAX_CURVES_EXCEEDED', totalCurves, maxCurves };
        }
        const flatSrc = flattenContours(paired.src);
        const flatDst = flattenContours(paired.dst);
        return {
            ok: true,
            points: flatSrc.points,
            curves: flatSrc.curves,
            targetPoints: flatDst.points,
            totalCurves
        };
    }
    const flatSrc = flattenContours(src);
    if (flatSrc.curves.length > maxCurves) {
        return { ok: false, reason: 'MAX_CURVES_EXCEEDED', totalCurves: flatSrc.curves.length, maxCurves };
    }
    return {
        ok: true,
        points: flatSrc.points,
        curves: flatSrc.curves,
        targetPoints: null,
        totalCurves: flatSrc.curves.length
    };
}
