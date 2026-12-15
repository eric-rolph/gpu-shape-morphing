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

// Exact split of one quadratic into two (de Casteljau): the union of
// the pieces traces the identical locus, so subdivision never distorts a master.
export function splitQuad(c, t = 0.5) {
    const mix = (a, b) => ({ x: (1 - t) * a.x + t * b.x, y: (1 - t) * a.y + t * b.y });
    const m01 = mix(c.p0, c.p1), m12 = mix(c.p1, c.p2);
    const mid = mix(m01, m12);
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
        // OpenType paths often repeat a point before a quadratic. Ignore these
        // zero-length segments and any fully collapsed rings from a .glif.
        if (p0.x === p1.x && p0.y === p1.y && p0.x === p2.x && p0.y === p2.y) continue;
        const prev = current?.at(-1).p2;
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

function distanceSquared(a, b) {
    return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

// Match whole contours in glyph coordinates. Match their anchors in local
// coordinates so changes in width and position do not dominate the alignment.
function describeRing(ring) {
    const xs = ring.map(c => c.p0.x), ys = ring.map(c => c.p0.y);
    const left = Math.min(...xs), bottom = Math.min(...ys);
    const width = Math.max(...xs) - left, height = Math.max(...ys) - bottom;
    const anchors = ring.map(({ p0 }) => ({
        x: (p0.x - left) / (width || 1),
        y: (p0.y - bottom) / (height || 1)
    }));
    return {
        ring, anchors, width, height, area: contourSignedArea(ring),
        x: left + width / 2, y: bottom + height / 2
    };
}

// If one edge spans several on the opposite master, split it in proportion
// to their lengths. A tiny serif should not consume half of a long stem.
function splitAcross(curve, opposite) {
    const lengths = opposite.map(curvePolyLength);
    let remaining = lengths.reduce((sum, length) => sum + length, 0);
    const pieces = [];
    for (let i = 0; i < lengths.length - 1; i++) {
        const t = remaining > 0 ? lengths[i] / remaining : 1 / (lengths.length - i);
        const [piece, rest] = splitQuad(curve, t);
        pieces.push(piece);
        curve = rest;
        remaining -= lengths[i];
    }
    pieces.push(curve);
    return pieces;
}

function midpoint(a, b) {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

// Dynamic time warping on a pair of closed rings. A global rotation alone
// cannot align a serif-heavy foot and a plain stem with different numbers of
// anchors. Take a shared seam, then allow either master to split locally.
function alignRings(a, b) {
    const n = a.ring.length, m = b.ring.length;
    let startA = 0, startB = 0, best = Infinity;
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < m; j++) {
            const d = distanceSquared(a.anchors[i], b.anchors[j]);
            if (d < best) { best = d; startA = i; startB = j; }
        }
    }

    const rotate = (items, start) => items.slice(start).concat(items.slice(0, start));
    const A = rotate(a.anchors, startA), B = rotate(b.anchors, startB);
    const midA = A.map((p, i) => midpoint(p, A[(i + 1) % n]));
    const midB = B.map((p, i) => midpoint(p, B[(i + 1) % m]));

    // Charge a split roughly one edge of a normalized box, with a small
    // floor for dense outlines. Avoid consecutive splits on opposite sides
    // so every matched span always has a single curve on at least one side.
    const penalty = 0.02 + (4 / Math.min(n, m)) ** 2;
    const MATCH = 0, SPLIT_A = 1, SPLIT_B = 2;
    const path = Array.from({ length: n }, () => new Uint8Array(m));
    let previous;
    for (let i = 0; i < n; i++) {
        const row = new Float64Array(m);
        for (let j = 0; j < m; j++) {
            if (!i && !j) continue;
            const match = i && j ? previous[j - 1] + distanceSquared(A[i], B[j]) : Infinity;
            const splitA = j && path[i][j - 1] !== SPLIT_B
                ? row[j - 1] + penalty + distanceSquared(midA[i], B[j]) : Infinity;
            const splitB = i && path[i - 1][j] !== SPLIT_A
                ? previous[j] + penalty + distanceSquared(A[i], midB[j]) : Infinity;
            row[j] = Math.min(match, splitA, splitB);
            path[i][j] = row[j] === match ? MATCH : row[j] === splitA ? SPLIT_A : SPLIT_B;
        }
        previous = row;
    }

    // Walk backwards from the seam, collecting the start of each paired span.
    const cuts = [];
    for (let i = n - 1, j = m - 1; i >= 0 && j >= 0;) {
        const step = path[i][j];
        if (step === MATCH) cuts.push([i, j]);
        if (step !== SPLIT_A) i--;
        if (step !== SPLIT_B) j--;
    }
    const curvesA = rotate(a.ring, startA), curvesB = rotate(b.ring, startB);
    const src = [], dst = [];
    cuts.reverse().push([n, m]);
    for (let k = 1; k < cuts.length; k++) {
        const [i, j] = cuts[k - 1];
        const left = curvesA.slice(i, cuts[k][0]), right = curvesB.slice(j, cuts[k][1]);
        src.push(...(left.length < right.length ? splitAcross(left[0], right) : left));
        dst.push(...(right.length < left.length ? splitAcross(right[0], left) : right));
    }
    return [src, dst];
}

export function pairContourSets(contoursA, contoursB, maxCurves = MAX_CURVES) {
    const rank = (a, b) => Math.abs(b.area) - Math.abs(a.area);
    const describe = rings => rings.filter(ring => ring.length).map(describeRing).sort(rank);
    const A = describe(contoursA);
    let B = describe(contoursB);

    // Flip the whole target at once to preserve its outer/counter winding.
    if (A.length && B.length && A[0].area * B[0].area < -1e-12) {
        B = B.map(({ ring }) => describeRing(reverseContour(ring)));
    }

    // Match each winding separately. Work from the smaller set so an extra
    // counter cannot steal a better match from a neighbouring letter.
    for (const positive of [true, false]) {
        const sameSign = c => (c.area > 0) === positive;
        let from = A.filter(sameSign), to = B.filter(sameSign);
        if (from.length > to.length) [from, to] = [to, from];
        for (const a of from) {
            let best = Infinity, index = 0;
            for (let j = 0; j < to.length; j++) {
                const b = to[j];
                const size = (a.width - b.width) ** 2 + (a.height - b.height) ** 2;
                const cost = distanceSquared(a, b) + 0.4 * size;
                if (cost < best) { best = cost; index = j; }
            }
            const [b] = to.splice(index, 1);
            a.match = b;
            b.match = a;
        }
    }
    const pairs = A.map(a => [a, a.match]);
    for (const b of B) if (!b.match) pairs.push([null, b]);

    // Reserve enough texture slots for all later contours. Near the hardware
    // limit, fall back to equalizing counts with the minimum number of splits.
    let spare = maxCurves - pairs.reduce((total, [a, b]) =>
        total + Math.max(a?.ring.length || 0, b?.ring.length || 0), 0);
    const src = [], dst = [];
    for (const [a, b] of pairs) {
        if (!a || !b) {
            const ring = (a || b).ring;
            const point = degenerateContour(contourCentroid(ring), ring.length);
            src.push(a ? ring : point);
            dst.push(b ? ring : point);
            continue;
        }
        const count = Math.max(a.ring.length, b.ring.length);
        let [left, right] = alignRings(a, b);
        if (left.length - count > spare) {
            left = subdivideToCount(a.ring, count);
            right = bestRingRotation(left, subdivideToCount(b.ring, count));
        }
        spare -= left.length - count;
        src.push(left);
        dst.push(right);
    }
    return { src, dst };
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
        const dst = splitContours(targetGeom);
        // Bound the alignment table before allocating it for an oversized import.
        const count = rings => rings.reduce((n, ring) => n + ring.length, 0);
        const minimum = Math.max(count(src), count(dst));
        if (minimum > maxCurves) {
            return { ok: false, reason: 'MAX_CURVES_EXCEEDED', totalCurves: minimum, maxCurves };
        }
        const paired = pairContourSets(src, dst, maxCurves);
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
