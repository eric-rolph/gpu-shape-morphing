// Built-in vector glyph definitions and shared geometry limits.

// Hard cap on curve count — bounded by the data texture width (min guaranteed
// texture size in WebGL2 is 2048) and by per-pixel loop cost in the shader.
export const MAX_CURVES = 1024;

// Stylized letter "A" created with 10 quadratic Bezier curves:
// 7 curves forming the clockwise outer shell and 3 forming the counter-clockwise inner hole.
export function makeBuiltinSourceGeometry() {
    const points = [
        // Outer Shell (Clockwise Winding)
        { id: 0, x: -0.6, y: -0.8 },  // Bottom Left
        { id: 1, x: -0.2, y: 0.0 },   // Left Control
        { id: 2, x: 0.0, y: 0.8 },    // Peak
        { id: 3, x: 0.2, y: 0.0 },    // Right Control
        { id: 4, x: 0.6, y: -0.8 },   // Bottom Right
        { id: 5, x: 0.4, y: -0.8 },   // Flat Bottom Right Control
        { id: 6, x: 0.3, y: -0.8 },   // Inner Right Base
        { id: 7, x: 0.2, y: -0.4 },   // Inner Right Control
        { id: 8, x: 0.15, y: -0.2 },  // Crossbar Right Extents
        { id: 9, x: 0.0, y: -0.25 },  // Crossbar Center Dip
        { id: 10, x: -0.15, y: -0.2 },// Crossbar Left Extents
        { id: 11, x: -0.2, y: -0.4 }, // Inner Left Control
        { id: 12, x: -0.3, y: -0.8 }, // Inner Left Base
        { id: 13, x: -0.4, y: -0.8 }, // Flat Bottom Left Control

        // Inner Shell "Hole" (Counter-Clockwise Winding)
        { id: 14, x: 0.1, y: 0.0 },   // Start Right
        { id: 15, x: 0.05, y: 0.2 },  // Travel Up-Left
        { id: 16, x: 0.0, y: 0.4 },   // Inner Peak
        { id: 17, x: -0.05, y: 0.2 }, // Travel Down-Left
        { id: 18, x: -0.1, y: 0.0 },  // End Left
        { id: 19, x: 0.0, y: -0.05 }  // Bottom Dip
    ];

    // Connectivity definition: which point indices form each quadratic Bezier [P0, P1, P2]
    const curves = [
        [0, 1, 2], [2, 3, 4], [4, 5, 6], [6, 7, 8],
        [8, 9, 10], [10, 11, 12], [12, 13, 0],
        [14, 15, 16], [16, 17, 18], [18, 19, 14]
    ];

    return { points, curves };
}

// Built-in morph target: a stylized "O" (outer ring clockwise, counter ring
// counter-clockwise — matching the built-in A's winding) from quadratic arcs.
export function makeBuiltinTargetGeometry() {
    const points = [];
    const curves = [];
    const ring = (r, n, clockwise) => {
        const start = points.length;
        const ctrlR = r / Math.cos(Math.PI / n);
        const dir = clockwise ? -1 : 1;
        for (let i = 0; i < n; i++) {
            const a0 = Math.PI / 2 + dir * (i / n) * Math.PI * 2;
            const ac = Math.PI / 2 + dir * ((i + 0.5) / n) * Math.PI * 2;
            points.push({ id: points.length, x: Math.cos(a0) * r, y: Math.sin(a0) * r });
            points.push({ id: points.length, x: Math.cos(ac) * ctrlR, y: Math.sin(ac) * ctrlR });
        }
        for (let i = 0; i < n; i++) {
            curves.push([start + i * 2, start + i * 2 + 1, start + ((i + 1) % n) * 2]);
        }
    };
    ring(0.8, 8, true);    // outer shell
    ring(0.45, 6, false);  // inner counter
    return { points, curves };
}
