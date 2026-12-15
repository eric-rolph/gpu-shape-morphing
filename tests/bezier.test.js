import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    sampleQuad,
    getTangent,
    curvePolyLength,
    splitQuad,
    splitContours,
    contourSignedArea,
    contourCentroid,
    subdivideToCount,
    reverseContour,
    bestRingRotation,
    degenerateContour,
    pairContourSets,
    flattenContours,
    compileMorphPair
} from '../src/bezier.js';
import {
    MAX_CURVES,
    makeBuiltinSourceGeometry,
    makeBuiltinTargetGeometry
} from '../src/shapes.js';

function assertClose(actual, expected, eps = 1e-6, message = '') {
    assert.ok(
        Math.abs(actual - expected) <= eps,
        `${message ? message + ': ' : ''}expected ${actual} to be within ${eps} of ${expected}`
    );
}

function polygon(coords) {
    const points = coords.map(([x, y]) => ({ x, y }));
    return points.map((p0, index) => {
        const p2 = points[(index + 1) % points.length];
        const p1 = { x: (p0.x + p2.x) / 2, y: (p0.y + p2.y) / 2 };
        return { p0, p1, p2 };
    });
}

describe('Quadratic Bezier primitives', () => {
    const curve = {
        p0: { x: 0, y: 0 },
        p1: { x: 1, y: 2 },
        p2: { x: 2, y: 0 }
    };

    it('sampleQuad evaluates endpoints and midpoint accurately', () => {
        const s0 = sampleQuad(curve, 0);
        const sMid = sampleQuad(curve, 0.5);
        const s1 = sampleQuad(curve, 1);

        assertClose(s0.x, 0);
        assertClose(s0.y, 0);
        assertClose(sMid.x, 1);
        assertClose(sMid.y, 1);
        assertClose(s1.x, 2);
        assertClose(s1.y, 0);
    });

    it('getTangent returns unit-length tangents and handles degenerate curves', () => {
        for (const t of [0, 0.25, 0.5, 0.75, 1]) {
            const tan = getTangent(curve.p0, curve.p1, curve.p2, t);
            assertClose(Math.hypot(tan.x, tan.y), 1.0, 1e-9, `tangent norm at t=${t}`);
        }
        // Horizontal tangent at symmetric apex t=0.5
        const apexTan = getTangent(curve.p0, curve.p1, curve.p2, 0.5);
        assertClose(apexTan.x, 1, 1e-9);
        assertClose(apexTan.y, 0, 1e-9);

        // Degenerate zero-length curve falls back to {x: 1, y: 0}
        const pt = { x: 0.5, y: -0.25 };
        const fallback = getTangent(pt, pt, pt, 0.5);
        assert.deepEqual(fallback, { x: 1, y: 0 });
    });

    it('splitQuad performs exact de Casteljau subdivision without locus error', () => {
        const [left, right] = splitQuad(curve);

        assertClose(left.p0.x, curve.p0.x);
        assertClose(left.p0.y, curve.p0.y);
        assertClose(left.p2.x, right.p0.x);
        assertClose(left.p2.y, right.p0.y);
        assertClose(right.p2.x, curve.p2.x);
        assertClose(right.p2.y, curve.p2.y);

        // Verify exact equivalence across the entire parameter domain [0, 1]
        for (let i = 0; i <= 20; i++) {
            const t = i / 20;
            const orig = sampleQuad(curve, t);
            const sub = t <= 0.5
                ? sampleQuad(left, t * 2)
                : sampleQuad(right, (t - 0.5) * 2);
            assertClose(sub.x, orig.x, 1e-12, `x at t=${t}`);
            assertClose(sub.y, orig.y, 1e-12, `y at t=${t}`);
        }
    });

    it('curvePolyLength computes control-polygon length', () => {
        const flat = { p0: { x: 0, y: 0 }, p1: { x: 3, y: 0 }, p2: { x: 6, y: 0 } };
        assertClose(curvePolyLength(flat), 6);
        assertClose(curvePolyLength(curve), 2 * Math.hypot(1, 2));
    });

    it('splits an asymmetric quadratic at an arbitrary parameter without changing its shape', () => {
        const t = 0.18;
        const [a, b] = splitQuad(curve, t);
        for (const u of [0, 0.25, 0.8, 1]) {
            const s = sampleQuad(a, u), e = sampleQuad(b, u);
            const start = sampleQuad(curve, t * u), end = sampleQuad(curve, t + (1 - t) * u);
            assertClose(s.x, start.x);
            assertClose(s.y, start.y);
            assertClose(e.x, end.x);
            assertClose(e.y, end.y);
        }
    });
});

describe('Contour topology and correspondence compiler', () => {
    it('splitContours separates built-in A and O into 2 closed contours each', () => {
        const aContours = splitContours(makeBuiltinSourceGeometry());
        assert.equal(aContours.length, 2);
        assert.equal(aContours[0].length, 7);
        assert.equal(aContours[1].length, 3);

        const oContours = splitContours(makeBuiltinTargetGeometry());
        assert.equal(oContours.length, 2);
        assert.equal(oContours[0].length, 8);
        assert.equal(oContours[1].length, 6);
    });

    it('contourSignedArea and contourCentroid reflect winding and symmetry', () => {
        const oContours = splitContours(makeBuiltinTargetGeometry());
        // Outer shell is clockwise (negative area), inner counter is CCW (positive area)
        const outerArea = contourSignedArea(oContours[0]);
        const innerArea = contourSignedArea(oContours[1]);
        assert.ok(outerArea < 0, `expected negative CW area, got ${outerArea}`);
        assert.ok(innerArea > 0, `expected positive CCW area, got ${innerArea}`);
        assert.ok(Math.abs(outerArea) > Math.abs(innerArea));

        const outerCenter = contourCentroid(oContours[0]);
        assertClose(outerCenter.x, 0, 1e-6);
        assertClose(outerCenter.y, 0, 1e-6);
    });

    it('reverseContour negates signed area while preserving ring closure', () => {
        const [outer] = splitContours(makeBuiltinSourceGeometry());
        const rev = reverseContour(outer);
        assert.equal(rev.length, outer.length);
        assertClose(contourSignedArea(rev), -contourSignedArea(outer), 1e-6);
        for (let i = 0; i < rev.length; i++) {
            const next = rev[(i + 1) % rev.length];
            assertClose(rev[i].p2.x, next.p0.x, 1e-9);
            assertClose(rev[i].p2.y, next.p0.y, 1e-9);
        }
    });

    it('subdivideToCount equalizes curve counts while preserving area', () => {
        const [outer] = splitContours(makeBuiltinSourceGeometry());
        const origArea = contourSignedArea(outer);
        const subdivided = subdivideToCount(outer, 14);
        assert.equal(subdivided.length, 14);
        assertClose(contourSignedArea(subdivided), origArea, 1e-2);
    });

    it('contourCentroid and subdivideToCount safely handle empty contours', () => {
        assert.deepEqual(contourCentroid([]), { x: 0, y: 0 });
        assert.deepEqual(subdivideToCount([], 4), []);
    });

    it('bestRingRotation aligns cyclically shifted contours back to zero phase error', () => {
        const [ring] = splitContours(makeBuiltinTargetGeometry());
        const shifted = ring.slice(3).concat(ring.slice(0, 3));
        const aligned = bestRingRotation(ring, shifted);
        for (let i = 0; i < ring.length; i++) {
            assertClose(aligned[i].p0.x, ring[i].p0.x, 1e-9);
            assertClose(aligned[i].p0.y, ring[i].p0.y, 1e-9);
        }
    });

    it('degenerateContour collapses all N curves to the given centroid', () => {
        const center = { x: 0.25, y: -0.5 };
        const deg = degenerateContour(center, 5);
        assert.equal(deg.length, 5);
        for (const c of deg) {
            assert.deepEqual(c.p0, center);
            assert.deepEqual(c.p1, center);
            assert.deepEqual(c.p2, center);
        }
    });

    it('compileMorphPair aligns built-in A and O with shared topology and closed rings', () => {
        const compiled = compileMorphPair(makeBuiltinSourceGeometry(), makeBuiltinTargetGeometry(), MAX_CURVES);
        assert.equal(compiled.ok, true);
        assert.equal(compiled.totalCurves, 14); // max(7,8) + max(3,6)
        assert.equal(compiled.curves.length, 14);
        assert.equal(compiled.points.length, compiled.targetPoints.length);

        for (const p of [...compiled.points, ...compiled.targetPoints]) {
            assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
        }

        // Verify indices stay in range and both contours close cleanly back onto their start index
        for (const [i0, i1, i2] of compiled.curves) {
            assert.ok(i0 >= 0 && i0 < compiled.points.length);
            assert.ok(i1 >= 0 && i1 < compiled.points.length);
            assert.ok(i2 >= 0 && i2 < compiled.points.length);
        }
        assert.equal(compiled.curves[7][2], compiled.curves[0][0]);
        assert.equal(compiled.curves[13][2], compiled.curves[8][0]);
    });

    it('pairContourSets normalizes flipped target orientation globally and pads extra holes', () => {
        const aContours = splitContours(makeBuiltinSourceGeometry()); // 2 contours (outer + hole)
        const bOuterOnly = [reverseContour(splitContours(makeBuiltinTargetGeometry())[0])]; // 1 reversed contour

        const paired = pairContourSets(aContours, bOuterOnly);
        assert.equal(paired.src.length, 2);
        assert.equal(paired.dst.length, 2);
        assert.equal(paired.src[0].length, paired.dst[0].length);
        assert.equal(paired.src[1].length, paired.dst[1].length);

        // Dominant contours now share orientation sign
        assert.ok(contourSignedArea(paired.src[0]) * contourSignedArea(paired.dst[0]) > 0);

        // Second dst contour is degenerate at the source counter's centroid
        const holeCenter = contourCentroid(aContours[1]);
        for (const c of paired.dst[1]) {
            assertClose(c.p0.x, holeCenter.x, 1e-6);
            assertClose(c.p0.y, holeCenter.y, 1e-6);
        }
    });

    it('keeps letters and their counters in place when area rankings change between styles', () => {
        const box = (x, r) => polygon([[x - r, -r], [x - r, r], [x + r, r], [x + r, -r]]);
        const first = [box(-0.5, 0.4), reverseContour(box(-0.5, 0.3)), box(0.5, 0.2)];
        const second = [box(0.5, 0.4), box(-0.5, 0.2), reverseContour(box(-0.5, 0.1))];
        const { src, dst } = pairContourSets(first, second);
        assert.equal(src.length, 3);
        for (let i = 0; i < src.length; i++) {
            assertClose(contourCentroid(src[i]).x, contourCentroid(dst[i]).x);
            assert.ok(contourSignedArea(src[i]) * contourSignedArea(dst[i]) > 0);
        }
    });

    it('never pairs a counter with a detached dot in the other master', () => {
        const [body, hole] = splitContours(makeBuiltinTargetGeometry());
        const dot = polygon([[0, 1], [0, 1.2], [0.2, 1.2], [0.2, 1]]);
        const { src, dst } = pairContourSets([body, hole], [body, dot]);
        assert.equal(src.length, 3);
        assert.ok(dst[1].every(c => curvePolyLength(c) === 0));
        assert.ok(src[2].every(c => curvePolyLength(c) === 0));
        assert.equal(splitContours(flattenContours(src)).length, 2);
        assert.equal(splitContours(flattenContours(dst)).length, 2);
    });

    it('keeps identical stems stationary when one font adds unevenly spaced anchors', () => {
        const stem = polygon([[0, 0], [0, 2], [2, 2], [2, 0]]);
        const extra = polygon([[0, 0], [0, 2], [0.25, 2], [1.5, 2], [2, 2], [2, 0]]);
        const { src, dst } = pairContourSets([stem], [extra]);
        assert.deepEqual(src, dst);
    });

    it('uses fewer splits to stay within the curve budget when necessary', () => {
        const a = polygon([[0, 0], [0, 1], [0, 2], [0, 3], [1, 3], [1, 0]]);
        const b = polygon([[0, 0], [0, 3], [1, 3], [1, 2], [1, 1], [1, 0]]);
        const source = flattenContours([a]), target = flattenContours([b]);
        const full = compileMorphPair(source, target);
        assert.ok(full.totalCurves > a.length);
        const limited = compileMorphPair(source, target, a.length);
        assert.equal(limited.ok, true);
        assert.equal(limited.totalCurves, a.length);
        assert.deepEqual(limited.points, source.points);
    });

    it('compileMorphPair enforces maxCurves limit and supports single-master compilation', () => {
        const exceeded = compileMorphPair(makeBuiltinSourceGeometry(), makeBuiltinTargetGeometry(), 10);
        assert.equal(exceeded.ok, false);
        assert.equal(exceeded.reason, 'MAX_CURVES_EXCEEDED');
        assert.equal(exceeded.totalCurves, 14);
        assert.equal(exceeded.maxCurves, 10);

        const single = compileMorphPair(makeBuiltinSourceGeometry(), null, MAX_CURVES);
        assert.equal(single.ok, true);
        assert.equal(single.targetPoints, null);
        assert.equal(single.totalCurves, 10);
        assert.equal(flattenContours(splitContours(makeBuiltinSourceGeometry())).curves.length, 10);
    });
});
