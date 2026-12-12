// Pure RGBA32F curve texture packer for the WebGL 2.0 fragment shader.
// Layout for texSubImage2D(TEXTURE_2D, 0, 0, 0, numCurves, 2, RGBA, FLOAT, view):
//   row 0, texel i: [p0.x, p0.y, p1.x, p1.y]
//   row 1, texel i: [p2.x, p2.y, kinkFlag, 0.0]

import { MAX_CURVES } from './shapes.js';

export const FLOATS_PER_CURVE = 8;

export function createCurveTextureBuffer(maxCurves = MAX_CURVES) {
    return new Float32Array(maxCurves * FLOATS_PER_CURVE);
}

export function packCurveTextureData(
    points,
    curves,
    kinks = null,
    outBuffer = createCurveTextureBuffer(Math.max(curves.length, 1))
) {
    const numCurves = curves.length;
    const requiredFloats = numCurves * FLOATS_PER_CURVE;
    if (outBuffer.length < requiredFloats) {
        throw new RangeError(
            `Curve texture buffer too small: need ${requiredFloats} floats for ${numCurves} curves, got ${outBuffer.length}`
        );
    }

    // Pack the two texture rows back to back: texSubImage2D uploads a
    // numCurves-wide region, so row 1 starts at numCurves * 4 floats.
    for (let i = 0; i < numCurves; i++) {
        const p0 = points[curves[i][0]];
        const p1 = points[curves[i][1]];
        const p2 = points[curves[i][2]];

        const r0 = i * 4;
        const r1 = (numCurves + i) * 4;
        outBuffer[r0] = p0.x;
        outBuffer[r0 + 1] = p0.y;
        outBuffer[r0 + 2] = p1.x;
        outBuffer[r0 + 3] = p1.y;
        outBuffer[r1] = p2.x;
        outBuffer[r1 + 1] = p2.y;
        outBuffer[r1 + 2] = kinks ? kinks[i] : 0.0;
        outBuffer[r1 + 3] = 0.0;
    }

    return outBuffer.subarray(0, requiredFloats);
}
