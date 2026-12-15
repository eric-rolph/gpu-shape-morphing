import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { makeBuiltinSourceGeometry, makeBuiltinTargetGeometry, MAX_CURVES } from '../src/shapes.js';
import { compileMorphPair, flattenContours } from '../src/bezier.js';
import { applyMorphFrame, detectKinks, createNormalsBuffer } from '../src/morph.js';
import { FLOATS_PER_CURVE, createCurveTextureBuffer, packCurveTextureData } from '../src/packing.js';

function assertClose(actual, expected, eps = 1e-6, message = '') {
    assert.ok(
        Math.abs(actual - expected) <= eps,
        `${message ? message + ': ' : ''}expected ${actual} to be within ${eps} of ${expected}`
    );
}

function polygon(vertices) {
    return vertices.map(([x, y], i) => {
        const [u, v] = vertices[(i + 1) % vertices.length];
        return { p0: { x, y }, p1: { x: (x + u) / 2, y: (y + v) / 2 }, p2: { x: u, y: v } };
    });
}

describe('Morph frame pipeline', () => {
    const compiled = compileMorphPair(makeBuiltinSourceGeometry(), makeBuiltinTargetGeometry());

    it('interpolates accurately at glyphBlend = 0, 0.5, and 1.0', () => {
        const at0 = applyMorphFrame({
            basePoints: compiled.points,
            targetPoints: compiled.targetPoints,
            curves: compiled.curves,
            params: { glyphBlend: 0.0 }
        });
        const atHalf = applyMorphFrame({
            basePoints: compiled.points,
            targetPoints: compiled.targetPoints,
            curves: compiled.curves,
            params: { glyphBlend: 0.5 }
        });
        const at1 = applyMorphFrame({
            basePoints: compiled.points,
            targetPoints: compiled.targetPoints,
            curves: compiled.curves,
            params: { glyphBlend: 1.0 }
        });

        for (let i = 0; i < compiled.points.length; i++) {
            assertClose(at0[i].x, compiled.points[i].x, 1e-12, `t=0 x[${i}]`);
            assertClose(at0[i].y, compiled.points[i].y, 1e-12, `t=0 y[${i}]`);

            assertClose(at1[i].x, compiled.targetPoints[i].x, 1e-12, `t=1 x[${i}]`);
            assertClose(at1[i].y, compiled.targetPoints[i].y, 1e-12, `t=1 y[${i}]`);

            assertClose(
                atHalf[i].x,
                (compiled.points[i].x + compiled.targetPoints[i].x) / 2,
                1e-12,
                `t=0.5 x[${i}]`
            );
            assertClose(
                atHalf[i].y,
                (compiled.points[i].y + compiled.targetPoints[i].y) / 2,
                1e-12,
                `t=0.5 y[${i}]`
            );
        }
    });

    it('applies slant shear, breathing scale and independent weight extrusion', () => {
        // Slant shear: x' = x + y * slant
        const slanted = applyMorphFrame({
            basePoints: compiled.points,
            curves: compiled.curves,
            params: { slant: 0.5 }
        });
        for (let i = 0; i < compiled.points.length; i++) {
            assertClose(slanted[i].x, compiled.points[i].x + compiled.points[i].y * 0.5, 1e-12);
            assertClose(slanted[i].y, compiled.points[i].y, 1e-12);
        }

        // Breathing scale at time where sin(6*t) = 1 => scale = 1.05
        const tPeak = Math.PI / 12;
        const breathed = applyMorphFrame({
            basePoints: compiled.points,
            curves: compiled.curves,
            params: { isBreathing: true, time: tPeak }
        });
        for (let i = 0; i < compiled.points.length; i++) {
            assertClose(breathed[i].x, compiled.points[i].x * 1.05, 1e-9);
            assertClose(breathed[i].y, compiled.points[i].y * 1.05, 1e-9);
        }

        // Independent weightX leaves Y unchanged and offsets X along normals
        const normals = createNormalsBuffer(compiled.points.length);
        const weightedX = applyMorphFrame({
            basePoints: compiled.points,
            curves: compiled.curves,
            normals,
            params: { weightX: 0.1, weightY: 0.0 }
        });
        let movedX = 0;
        for (let i = 0; i < compiled.points.length; i++) {
            assertClose(weightedX[i].y, compiled.points[i].y, 1e-12);
            if (Math.abs(weightedX[i].x - compiled.points[i].x) > 1e-6) movedX++;
        }
        assert.ok(movedX > 0, 'expected weightX to move points horizontally');
    });

    it('facets every blended quadratic without moving the anchors', () => {
        const params = { glyphBlend: 0.35, tension: 1 };
        const options = { basePoints: compiled.points, targetPoints: compiled.targetPoints, curves: compiled.curves };
        const original = applyMorphFrame({ ...options, params: { glyphBlend: params.glyphBlend } });
        const facets = applyMorphFrame({ ...options, params });
        for (const [i, j, k] of compiled.curves) {
            assert.deepEqual(facets[i], original[i]);
            assertClose(facets[j].x, (original[i].x + original[k].x) / 2);
            assertClose(facets[j].y, (original[i].y + original[k].y) / 2);
        }
    });

    it('rounds corners in small contours and preserves unequal smooth handles', () => {
        const { points, curves } = flattenContours([polygon([[0, 0], [0, 2], [0.25, 2], [1, 2], [1, 0]])]);
        const rounded = applyMorphFrame({ basePoints: points, curves, params: { tension: -1 } });
        // Closing corner between (0.5, 0) and (0, 1), in the original 1:2 ratio.
        assertClose(rounded[0].x, 1 / 3);
        assertClose(rounded[0].y, 1 / 3);
        assertClose(rounded[4].x, 0.25);
        assertClose(rounded[4].y, 2);
        const half = applyMorphFrame({ basePoints: points, curves, params: { tension: -0.5 } });
        assertClose(half[0].x, 1 / 6);
        assertClose(half[0].y, 1 / 6);
    });

    it('thickens square stems and shrinks counters for either font winding', () => {
        const outer = [[-1, -1], [-1, 1], [1, 1], [1, -1]];
        const inner = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
        for (const reverse of [false, true]) {
            const rings = [outer, inner].map(ring => polygon(reverse ? [...ring].reverse() : ring));
            const { points, curves } = flattenContours(rings);
            const out = applyMorphFrame({ basePoints: points, curves, params: { weightX: 0.1, weightY: 0.05 } });
            for (let i = 0; i < points.length; i++) {
                assertClose(out[i].x, points[i].x * (i < 8 ? 1.1 : 0.8));
                assertClose(out[i].y, points[i].y * (i < 8 ? 1.05 : 0.9));
            }
        }
    });

    it('limits sharp miters and keeps diagonals straight with unequal weights', () => {
        const { points, curves } = flattenContours([polygon([[0, 0], [0.01, 1], [0.02, 0]])]);
        const out = applyMorphFrame({ basePoints: points, curves, params: { weightX: 0.01, weightY: 0.02 } });
        assert.ok(out[2].y > 1 && out[2].y <= 1.05);
        for (const [i, j, k] of curves) {
            assertClose(out[j].x, (out[i].x + out[k].x) / 2);
            assertClose(out[j].y, (out[i].y + out[k].y) / 2);
        }
    });

    it('keeps collapsed curves welded across a ring seam and a missing contour fixed', () => {
        const { points, curves } = flattenContours([
            polygon([[0, 0], [0, 0], [0, 1], [1, 1], [1, 0], [0, 0]]),
            polygon([[0.5, 0.5], [0.5, 0.5]])
        ]);
        const normals = createNormalsBuffer(points.length);
        for (const tension of [-1, 0, 1]) {
            const params = { weightX: 0.05, weightY: 0.05, tension };
            const out = applyMorphFrame({ basePoints: points, curves, normals, params });
            for (const i of [1, 2, 10, 11]) assert.deepEqual(out[i], out[0]);
            if (tension === 0) {
                assertClose(out[0].x, -0.05);
                assertClose(out[0].y, -0.05);
            }
            for (const p of out.slice(12)) assert.deepEqual(p, { x: 0.5, y: 0.5 });
        }
    });

    it('fades the weight of an appearing or disappearing counter with its size', () => {
        const outer = polygon([[-1, -1], [-1, 1], [1, 1], [1, -1]]);
        const inner = polygon([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]);
        const full = flattenContours([outer, inner]);
        const solid = flattenContours([outer, polygon([[0, 0], [0, 0], [0, 0], [0, 0]])]);
        for (const growing of [true, false]) {
            const out = applyMorphFrame({
                basePoints: growing ? solid.points : full.points,
                targetPoints: growing ? full.points : solid.points,
                curves: full.curves,
                params: { glyphBlend: growing ? 0.01 : 0.99, weightX: 0.1, weightY: 0.05 }
            });
            assertClose(out[0].x, -1.1);
            assertClose(out[8].x, -0.004);
            assertClose(out[8].y, -0.0045);
        }
    });

    it('detectKinks flags collapsed control handles only when showFlaws is enabled', () => {
        const pts = [
            { x: 0, y: 0 }, { x: 0.005, y: 0.005 }, { x: 1, y: 0 }, // kink (< 0.02)
            { x: 1, y: 0 }, { x: 1.5, y: 0.5 }, { x: 2, y: 0 }      // smooth (>= 0.02)
        ];
        const curves = [[0, 1, 2], [3, 4, 5]];

        const off = detectKinks(pts, curves, false);
        assert.deepEqual(Array.from(off), [0, 0]);

        const on = detectKinks(pts, curves, true);
        assert.deepEqual(Array.from(on), [1, 0]);
    });
});

describe('GPU RGBA32F curve texture packing', () => {
    it('packs row 0 [p0, p1] and row 1 [p2, kink, 0] back-to-back in exact shader layout', () => {
        const pts = [
            { x: -1.0, y: -2.0 }, { x: 0.5, y: 1.5 }, { x: 2.0, y: -0.5 },
            { x: 3.0, y: 4.0 }, { x: 5.0, y: 6.0 }, { x: 7.0, y: 8.0 }
        ];
        const curves = [[0, 1, 2], [3, 4, 5]];
        const kinks = new Float32Array([1.0, 0.0]);
        const buffer = createCurveTextureBuffer(MAX_CURVES);
        assert.equal(buffer.length, MAX_CURVES * FLOATS_PER_CURVE);

        const view = packCurveTextureData(pts, curves, kinks, buffer);
        assert.equal(view.length, curves.length * FLOATS_PER_CURVE);

        // Row 0: texel 0 = curve 0 (p0, p1), texel 1 = curve 1 (p0, p1)
        assert.deepEqual(Array.from(view.subarray(0, 8)), [
            -1.0, -2.0, 0.5, 1.5,
            3.0, 4.0, 5.0, 6.0
        ]);
        // Row 1: texel 0 = curve 0 (p2, kink, 0), texel 1 = curve 1 (p2, kink, 0)
        assert.deepEqual(Array.from(view.subarray(8, 16)), [
            2.0, -0.5, 1.0, 0.0,
            7.0, 8.0, 0.0, 0.0
        ]);
    });

    it('produces finite, bounded values across a full morph sweep and validates buffer bounds', () => {
        const compiled = compileMorphPair(makeBuiltinSourceGeometry(), makeBuiltinTargetGeometry());
        const buffer = createCurveTextureBuffer(MAX_CURVES);
        const kinks = new Float32Array(compiled.curves.length);

        for (const blend of [0, 0.25, 0.5, 0.75, 1.0]) {
            const pts = applyMorphFrame({
                basePoints: compiled.points,
                targetPoints: compiled.targetPoints,
                curves: compiled.curves,
                params: { glyphBlend: blend, weightX: 0.05, weightY: 0.05, slant: 0.1 }
            });
            detectKinks(pts, compiled.curves, true, kinks);
            const packed = packCurveTextureData(pts, compiled.curves, kinks, buffer);
            assert.equal(packed.length, compiled.curves.length * 8);
            for (let i = 0; i < packed.length; i++) {
                assert.ok(Number.isFinite(packed[i]), `non-finite value at index ${i}`);
                assert.ok(Math.abs(packed[i]) < 5.0, `unexpectedly huge packed value ${packed[i]}`);
            }
        }

        // Empty curves produce empty view
        const emptyView = packCurveTextureData([], [], null, buffer);
        assert.equal(emptyView.length, 0);

        // Undersized buffer throws RangeError
        assert.throws(
            () => packCurveTextureData(compiled.points, compiled.curves, kinks, new Float32Array(4)),
            RangeError
        );
    });
});
