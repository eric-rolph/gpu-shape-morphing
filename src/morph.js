// Pure per-frame glyph deformation pipeline and vector flaw (kink) detection.
// All functions accept optional caller-managed scratch buffers to avoid
// per-frame allocations inside the 60 FPS render loop.

import { getTangent } from './bezier.js';

export function createNormalsBuffer(pointCount) {
    return Array.from({ length: pointCount }, () => ({ x: 0, y: 0, count: 0 }));
}

// Accumulate outward normals for each point from adjacent quadratic curves.
export function accumulateVertexNormals(points, curves, normals = createNormalsBuffer(points.length)) {
    for (let i = 0; i < points.length; i++) {
        normals[i].x = 0;
        normals[i].y = 0;
        normals[i].count = 0;
    }

    for (const c of curves) {
        const p0 = points[c[0]];
        const p1 = points[c[1]];
        const p2 = points[c[2]];

        const t0 = getTangent(p0, p1, p2, 0.0);
        normals[c[0]].x -= t0.y;
        normals[c[0]].y += t0.x;
        normals[c[0]].count++;

        // For control points, estimate the center normal
        const t1 = getTangent(p0, p1, p2, 0.5);
        normals[c[1]].x -= t1.y;
        normals[c[1]].y += t1.x;
        normals[c[1]].count++;

        const t2 = getTangent(p0, p1, p2, 1.0);
        normals[c[2]].x -= t2.y;
        normals[c[2]].y += t2.x;
        normals[c[2]].count++;
    }

    return normals;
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

    // --- 0. GLYPH INTERPOLATION (master blend) ---
    // basePoints/targetPoints share topology (built by compileMorphPair), so
    // a straight control-point lerp interpolates the two exact outlines.
    if (glyphBlend > 0 && targetPoints && targetPoints.length === currentPoints.length) {
        for (let i = 0; i < currentPoints.length; i++) {
            currentPoints[i].x += (targetPoints[i].x - currentPoints[i].x) * glyphBlend;
            currentPoints[i].y += (targetPoints[i].y - currentPoints[i].y) * glyphBlend;
        }
    }

    // --- 1. TENSION MORPHING ---
    // Radically alter the structural shape based on slider. The indices target
    // the built-in "A" topology, so guard against smaller imported glyphs.
    if (tension !== 0.0 && currentPoints.length > 19) {
        // Pull down the main peaks
        currentPoints[2].y -= tension * 0.9;
        currentPoints[16].y -= tension * 0.45;

        // Push the side legs inward to make it rounder/shorter
        currentPoints[1].x -= tension * 0.5;
        currentPoints[3].x += tension * 0.5;

        // Collapse the crossbar
        currentPoints[9].y -= tension * 0.3;
        currentPoints[19].y -= tension * 0.15;
    }

    // --- 2. BREATHING / VIBRATION EFFECT ---
    if (isBreathing) {
        const scale = 1.0 + Math.sin(time * 6.0) * 0.05;
        for (let i = 0; i < currentPoints.length; i++) {
            currentPoints[i].x *= scale;
            currentPoints[i].y *= scale;
        }
    }

    // --- 3. WEIGHT EXTRUSION (MATHEMATICAL) ---
    // Offset every geometric point along its accumulated outward normal.
    if (weightX !== 0.0 || weightY !== 0.0) {
        accumulateVertexNormals(currentPoints, curves, normals);
        for (let i = 0; i < currentPoints.length; i++) {
            if (normals[i].count > 0) {
                const nx = normals[i].x / normals[i].count;
                const ny = normals[i].y / normals[i].count;
                const len = Math.sqrt(nx * nx + ny * ny);
                if (len > 0.0) {
                    currentPoints[i].x += (nx / len) * weightX;
                    currentPoints[i].y += (ny / len) * weightY;
                }
            }
        }
    }

    // --- 4. SLANT / ITALIC ---
    if (slant !== 0.0) {
        for (let i = 0; i < currentPoints.length; i++) {
            currentPoints[i].x += currentPoints[i].y * slant;
        }
    }

    return currentPoints;
}

// --- 5. DETECT MATH FLAWS (KINKS) ---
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
