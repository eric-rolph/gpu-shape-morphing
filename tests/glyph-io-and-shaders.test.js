import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    extractPathCommandsGeometry,
    extractFontGeometry,
    glifContourToQuads,
    normalizeGlifContours,
    buildGlifXML,
    buildSVG
} from '../src/glyph-io.js';
import { makeBuiltinSourceGeometry } from '../src/shapes.js';
import { splitContours } from '../src/bezier.js';
import { vertexShaderSource, fragmentShaderSource } from '../src/shaders.js';

function assertClose(actual, expected, eps = 1e-6, message = '') {
    assert.ok(
        Math.abs(actual - expected) <= eps,
        `${message ? message + ': ' : ''}expected ${actual} to be within ${eps} of ${expected}`
    );
}

describe('OpenType path extraction and normalization', () => {
    it('normalizes M/L/Q/C/Z commands into centered [-0.8, 0.8] bounds with Y flipped', () => {
        const commands = [
            { type: 'M', x: 0, y: 0 },
            { type: 'L', x: 100, y: 0 },
            { type: 'Q', x1: 100, y1: 50, x: 100, y: 100 },
            { type: 'C', x1: 70, y1: 100, x2: 30, y2: 100, x: 0, y: 100 },
            { type: 'Z' } // closes (0, 100) -> (0, 0)
        ];

        const geom = extractPathCommandsGeometry(commands);
        assert.ok(geom);
        // L (1) + Q (1) + C split into 2 quads (2) + closing Z (1) = 5 curves
        assert.equal(geom.curves.length, 5);

        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of geom.points) {
            assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
            minX = Math.min(minX, p.x);
            maxX = Math.max(maxX, p.x);
            minY = Math.min(minY, p.y);
            maxY = Math.max(maxY, p.y);
        }
        assertClose(minX, -0.8, 1e-6);
        assertClose(maxX, 0.8, 1e-6);
        assertClose(minY, -0.8, 1e-6);
        assertClose(maxY, 0.8, 1e-6);

        // First point (0, 0) in font coords flips Y to +0.8 in WebGL space
        assertClose(geom.points[0].x, -0.8, 1e-6);
        assertClose(geom.points[0].y, 0.8, 1e-6);
    });

    it('returns null for empty or whitespace paths and delegates from extractFontGeometry', () => {
        assert.equal(extractPathCommandsGeometry([]), null);
        assert.equal(extractPathCommandsGeometry([{ type: 'Z' }]), null);
        assert.equal(extractFontGeometry(null, 'A'), null);

        const mockFont = {
            getPath(text) {
                if (text === ' ') return { commands: [] };
                return {
                    commands: [
                        { type: 'M', x: 0, y: 0 },
                        { type: 'L', x: 50, y: 0 },
                        { type: 'L', x: 25, y: 50 },
                        { type: 'Z' }
                    ]
                };
            }
        };
        assert.equal(extractFontGeometry(mockFont, ' '), null);
        const tri = extractFontGeometry(mockFont, 'A');
        assert.ok(tri);
        assert.equal(tri.curves.length, 3);
    });
});

describe('UFO .glif decoding, normalization, and XML/SVG export', () => {
    it('glifContourToQuads inserts TrueType implied on-curve midpoints between consecutive off-curves', () => {
        // Pure off-curve diamond: 4 off-curve points produce 4 implied on-curve midpoints => 4 quads
        const pts = [
            { x: 0, y: 1, on: false },
            { x: 1, y: 0, on: false },
            { x: 0, y: -1, on: false },
            { x: -1, y: 0, on: false }
        ];
        const quads = glifContourToQuads(pts);
        assert.equal(quads.length, 4);
        // First implied on-curve is midpoint of (0,1) and (1,0) => (0.5, 0.5)
        assertClose(quads[0].p0.x, 0.5);
        assertClose(quads[0].p0.y, 0.5);
        assertClose(quads[0].p1.x, 1.0);
        assertClose(quads[0].p1.y, 0.0);
        assertClose(quads[0].p2.x, 0.5);
        assertClose(quads[0].p2.y, -0.5);

        // Straight polygon (all on-curve) converts each edge to a degenerate quad
        const square = [
            { x: 0, y: 0, on: true },
            { x: 1, y: 0, on: true },
            { x: 1, y: 1, on: true },
            { x: 0, y: 1, on: true }
        ];
        assert.equal(glifContourToQuads(square).length, 4);
        assert.deepEqual(glifContourToQuads([{ x: 0, y: 0, on: true }]), []);
    });

    it('normalizeGlifContours normalizes whole-glyph bounds without blowing up inner counters', () => {
        const outer = [
            { x: 0, y: 0, on: true },
            { x: 1000, y: 0, on: true },
            { x: 1000, y: 1000, on: true },
            { x: 0, y: 1000, on: true }
        ];
        const hole = [
            { x: 400, y: 400, on: true },
            { x: 400, y: 600, on: true },
            { x: 600, y: 600, on: true },
            { x: 600, y: 400, on: true }
        ];
        const norm = normalizeGlifContours([outer, hole]);
        assert.equal(norm.ok, true);
        assert.equal(norm.curves.length, 8);

        // Hole curves (indices 4..7) must stay strictly inside [-0.2, 0.2]
        for (let i = 4; i < 8; i++) {
            const p0 = norm.points[norm.curves[i][0]];
            assert.ok(Math.abs(p0.x) <= 0.2001 && Math.abs(p0.y) <= 0.2001);
        }

        assert.deepEqual(normalizeGlifContours([[]]), { ok: false, reason: 'NO_POINTS' });
        assert.deepEqual(normalizeGlifContours([[{ x: 10, y: 20, on: true }]]), { ok: false, reason: 'NO_CONTOURS' });
    });

    it('round-trips built-in glyph through buildGlifXML and normalizeGlifContours', () => {
        const geom = makeBuiltinSourceGeometry();
        const xml = buildGlifXML(geom.points, geom.curves);

        assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
        assert.ok(xml.includes('<glyph name="morphed_export" format="2">'));

        // Lightweight XML attribute extraction for Node test without DOMParser
        const contourBlocks = [...xml.matchAll(/<contour>([\s\S]*?)<\/contour>/g)];
        assert.equal(contourBlocks.length, 2);

        const parsedContours = contourBlocks.map(m =>
            [...m[1].matchAll(/<point\s+x="(-?\d+)"\s+y="(-?\d+)"(?:\s+type="([^"]+)")?\/>/g)].map(pt => ({
                x: Number(pt[1]),
                y: Number(pt[2]),
                on: pt[3] !== undefined && pt[3] !== 'offcurve'
            }))
        );

        const reimported = normalizeGlifContours(parsedContours);
        assert.equal(reimported.ok, true);
        assert.equal(reimported.curves.length, geom.curves.length);
        assert.equal(splitContours(reimported).length, 2);
    });

    it('buildSVG generates valid nonzero-fill SVG path for multi-contour glyphs', () => {
        const geom = makeBuiltinSourceGeometry();
        const svg = buildSVG(geom.points, geom.curves);

        assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
        assert.ok(svg.includes('transform="scale(1, -1)"'));
        assert.ok(svg.includes('fill-rule="nonzero"'));
        // Two subpaths => two 'M ' commands and ten 'Q ' commands
        assert.equal((svg.match(/\bM /g) || []).length, 2);
        assert.equal((svg.match(/\bQ /g) || []).length, 10);
        assert.ok(svg.endsWith('</svg>'));
    });

    it('buildSVG omits trailing Z for empty geometry and buildGlifXML escapes glyphName attributes', () => {
        const emptySvg = buildSVG([], []);
        assert.ok(emptySvg.includes('d=""'));
        assert.ok(!emptySvg.includes('d="Z"'));

        const xml = buildGlifXML([], [], 'A&<>"\'');
        assert.ok(xml.includes('<glyph name="A&amp;&lt;&gt;&quot;&apos;" format="2">'));
    });
});

describe('GLSL shader source sanity', () => {
    function countChars(str, ch) {
        return [...str].filter(c => c === ch).length;
    }

    it('vertex shader is valid WebGL 2.0 ES 300 with expected inputs and outputs', () => {
        assert.ok(vertexShaderSource.startsWith('#version 300 es'));
        assert.ok(vertexShaderSource.includes('in vec2 a_position;'));
        assert.ok(vertexShaderSource.includes('out vec2 v_uv;'));
        assert.ok(vertexShaderSource.includes('gl_Position'));
        assert.equal(countChars(vertexShaderSource, '{'), countChars(vertexShaderSource, '}'));
    });

    it('fragment shader is valid WebGL 2.0 ES 300 with expected uniforms and math routines', () => {
        assert.ok(fragmentShaderSource.startsWith('#version 300 es'));
        assert.ok(fragmentShaderSource.includes('precision highp float;'));
        for (const uniform of [
            'uniform highp sampler2D u_curves;',
            'uniform int u_num_curves;',
            'uniform vec2 u_resolution;',
            'uniform float u_time;',
            'uniform int u_render_mode;',
            'uniform bool u_show_flaws;',
            'uniform vec2 u_offset;',
            'uniform float u_zoom;',
            'uniform vec3 u_ink;',
            'uniform vec3 u_paper;',
            'uniform float u_stroke;'
        ]) {
            assert.ok(fragmentShaderSource.includes(uniform), `missing uniform: ${uniform}`);
        }
        assert.ok(fragmentShaderSource.includes('float sdBezier('));
        assert.ok(fragmentShaderSource.includes('int calcWinding('));
        assert.ok(fragmentShaderSource.includes('texelFetch(u_curves,'));
        assert.ok(fragmentShaderSource.includes('out vec4 fragColor;'));
        assert.equal(countChars(fragmentShaderSource, '{'), countChars(fragmentShaderSource, '}'));
    });
});
