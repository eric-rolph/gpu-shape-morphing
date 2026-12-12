import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { makeBuiltinSourceGeometry, makeBuiltinTargetGeometry, MAX_CURVES } from '../src/shapes.js';
import { compileMorphPair } from '../src/bezier.js';
import { applyMorphFrame, detectKinks, createNormalsBuffer } from '../src/morph.js';
import { FLOATS_PER_CURVE, createCurveTextureBuffer, packCurveTextureData } from '../src/packing.js';

function assertClose(actual, expected, eps = 1e-6, message = '') {
    assert.ok(
        Math.abs(actual - expected) <= eps,
        `${message ? message + ': ' : ''}expected ${actual} to be within ${eps} of ${expected}`
    );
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

    it('applies slant shear, breathing scale, tension, and independent weight extrusion', () => {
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

        // Tension pulls down index 2 when point count > 19
        const tensed = applyMorphFrame({
            basePoints: compiled.points,
            curves: compiled.curves,
            params: { tension: 0.5 }
        });
        assertClose(tensed[2].y, compiled.points[2].y - 0.45, 1e-12);

        // Tension safely skips shapes with <= 19 points
        const tinyPts = [
            { x: 0, y: 0 }, { x: 0.5, y: 0.5 }, { x: 1, y: 0 }
        ];
        const tinyOut = applyMorphFrame({
            basePoints: tinyPts,
            curves: [[0, 1, 2]],
            params: { tension: 1.0 }
        });
        assertClose(tinyOut[2].y, 0, 1e-12);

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
