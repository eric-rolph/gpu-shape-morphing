import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { scenes, outlineFor, rgb } from '../src/scenes.js';
import { typefaces } from '../src/specimens.js';
import { MAX_CURVES } from '../src/shapes.js';
import { fieldLayout } from '../src/engine.js';

globalThis.self = globalThis;
await import('../src/vendor/opentype.min.js');
const faces = typefaces.map(entry => {
    const bytes = readFileSync(new URL(`../src/fonts/${entry.id}.woff`, import.meta.url));
    return { ...entry, font: globalThis.opentype.parse(new Uint8Array(bytes).buffer) };
});

describe('GPU playground', () => {
    it('provides a working preset, shader or point renderer and still frame per scene', () => {
        assert.equal(new Set(scenes.map(s => s.id)).size, 8);
        assert.deepEqual(rgb('#00ff33'), [0, 1, .2]);
        for (const item of scenes) {
            assert.ok(faces.some(face => face.id === item.font));
            assert.ok(item.create || item.body.includes('vec3 artwork(vec2 p)'));
            assert.equal(item.controls.length, 3);
            for (const { min, max, step, value } of item.controls) {
                assert.ok(min < max && step > 0 && min <= value && value <= max, item.id);
            }
            for (const hex of [item.ink, item.paper]) assert.match(hex, /^#[0-9a-f]{6}$/i);
            const poster = readFileSync(new URL(`../src/previews/${item.id}.webp`, import.meta.url));
            assert.equal(poster.toString('ascii', 8, 12), 'WEBP');
        }
    });

    it('fits every preset in each bundled cut, preserving aspect and distance padding', () => {
        for (const item of scenes) {
            for (const face of faces) {
                const shape = outlineFor(item, face, item.text);
                const note = item.id + ' / ' + face.id;
                assert.ok(shape.curves.length > 0 && shape.curves.length <= MAX_CURVES, note);
                const { span, width, height, range, scale, aspect } = fieldLayout(shape);
                assert.ok(width <= 1536 && height <= 1536, note);
                assert.ok(span[0] >= aspect + .8 - 1e-9 && span[1] >= 1.8 - 1e-9, note);
                assert.ok(Math.abs(width / span[0] - height / span[1]) < 1e-8, note);
                for (const { x, y } of shape.points) {
                    assert.ok(scale * (Math.abs(x) + range) <= .5 * width + 1e-6, note);
                    assert.ok(scale * (Math.abs(y) + range) <= .5 * height + 1e-6, note);
                }
            }
        }
    });

    it('isolates all ten numeral cells in the clock texture even in very wide cuts', () => {
        const clock = scenes.find(item => item.id === 'clock');
        for (const face of faces) {
            const { points, curves } = outlineFor(clock, face, clock.text);
            const cells = points.map(({ x, y }) => {
                const col = Math.round(x) + 2;
                const row = Math.floor(y) + 1;
                assert.ok(col >= 0 && col < 5 && row >= 0 && row < 2);
                assert.ok(Math.abs(x - col + 2) < .31 && Math.abs(y - row + .5) < .43);
                return 5 * row + col;
            });
            assert.equal(new Set(cells).size, 10);
            for (const [a, b, c] of curves) assert.ok(cells[a] === cells[b] && cells[b] === cells[c]);
        }
    });
});
