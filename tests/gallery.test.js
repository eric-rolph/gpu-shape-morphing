import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { scenes, outlineFor, rgb } from '../src/scenes.js';
import { typefaces, specimens } from '../src/specimens.js';
import { platesFor } from '../src/plates.js';
import { MAX_CURVES } from '../src/shapes.js';
import { fieldLayout } from '../src/engine.js';
import { proofGeometry } from '../src/proof.js';
import { plotSVG, tracks } from '../src/lathe.js';
import { cardSVG } from '../src/kinegram.js';

globalThis.self = globalThis;
await import('../src/vendor/opentype.min.js');
const faces = typefaces.map(entry => {
    const bytes = readFileSync(new URL(`../src/fonts/${entry.id}.woff`, import.meta.url));
    return { ...entry, font: globalThis.opentype.parse(new Uint8Array(bytes).buffer) };
});

describe('GPU playground', () => {
    it('provides a working preset, shader or point renderer and still frame per scene', () => {
        assert.equal(new Set(scenes.map(s => s.id)).size, 16);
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

    it('links 64 distinct prints to the library and represents every cut', () => {
        const prints = scenes.flatMap(platesFor);
        assert.equal(prints.length, 64);
        assert.deepEqual(new Set(prints.map(p => p.font)), new Set(faces.map(f => f.id)));
        for (const key of ['id', 'note', 'poster']) {
            assert.equal(new Set(prints.map(p => p[key])).size, prints.length, key);
        }
        for (const p of prints) {
            assert.match(p.id, /^[a-z-]+$/);
            assert.ok(specimens.some(s => s.id === p.study), p.study);
            const webp = readFileSync(new URL('../' + p.poster, import.meta.url));
            assert.equal(webp.toString('ascii', 8, 12), 'WEBP', p.id);
        }
    });

    it('renders each print with supported text and repeatable control settings', () => {
        for (const scene of scenes) {
            const prints = platesFor(scene);
            assert.equal(prints.length, 4);
            assert.equal(prints[0].font, scene.font);
            assert.equal(prints[0].text, scene.text);
            assert.deepEqual(prints[0].params, scene.controls.map(c => c.value));
            for (const p of prints) {
                for (const hex of [p.ink, p.paper]) assert.match(hex, /^#[0-9a-f]{6}$/i);
                assert.equal(p.params.length, scene.controls.length);
                for (const [i, value] of p.params.entries()) {
                    const { min, max, step } = scene.controls[i];
                    assert.ok(value >= min && value <= max && Number.isInteger((value - min) / step), p.id);
                }
                const face = faces.find(f => f.id === p.font);
                const shape = outlineFor(scene, face, p.text, p.other);
                if (scene.dual) {
                    assert.ok(p.other && p.other !== p.text);
                    assert.ok(shape.other.curves.length && shape.other.curves.length <= MAX_CURVES, p.id);
                }
                assert.ok(shape.curves.length && shape.curves.length <= MAX_CURVES, p.id);
                if (p.text === 'ffi') assert.equal(shape.metrics.glyphs, 1);
                if (p.text === 'Tide') assert.equal(shape.metrics.glyphs, 3);
            }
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

    it('keeps the two views of a sculpture separate and at the same height in its proof', () => {
        const scene = scenes.find(s => s.id === 'janus');
        const face = faces.find(f => f.id === scene.font);
        const shape = outlineFor(scene, face, 'A', 'YES');
        const { points, curves } = proofGeometry(shape);
        const split = shape.points.length;
        const left = points.slice(0, split), right = points.slice(split);
        assert.ok(Math.max(...left.map(p => p.x)) < Math.min(...right.map(p => p.x)));
        for (const part of [left, right]) {
            assert.ok(Math.abs(Math.max(...part.map(p => Math.abs(p.y))) - .5) < 1e-7);
        }
        assert.equal(curves.length, shape.curves.length + shape.other.curves.length);
        for (const curve of curves) {
            assert.ok(curve.every(i => i < split) || curve.every(i => i >= split && i < points.length));
        }
        assert.throws(() => outlineFor(scene, face, 'A', ' '), /character/);
    });

    it('matches the physical mask to the second set of stripes on every card', () => {
        const scene = scenes.find(s => s.id === 'kinegram');
        for (const p of platesFor(scene)) {
            const shape = outlineFor(scene, faces.find(f => f.id === p.font), p.text, p.other);
            const card = cardSVG(shape, p), mask = cardSVG(shape, p, true);
            for (const svg of [card, mask]) {
                assert.match(svg, /width="160mm" height="100mm"/);
                assert.ok(svg.includes('rotate(' + -p.params[1] + ')'));
                assert.doesNotMatch(svg, /NaN|Infinity|<text/);
            }
            assert.ok(card.includes('<clipPath id="b">' + mask.match(/<path[^>]+\/>/)[0] + '</clipPath>'));
            assert.doesNotMatch(mask, /<rect/);
            assert.equal((card.match(/clip-path=/g) || []).length, 2);
            assert.equal(cardSVG(shape, { ...p, params: [...p.params.slice(0, 2), 0] }), card);
        }
    });

    it('writes two closed plotter paths per contour and respects the chosen frame', () => {
        const scene = scenes.find(s => s.id === 'lathe');
        const [plate] = platesFor(scene);
        const shape = outlineFor(scene, faces.find(f => f.id === plate.font), plate.text);
        const drawing = tracks(shape);
        assert.equal(drawing.paths.length, 3);
        const frame = { ...plate, drag: [0, 0], time: 0 };
        const svg = plotSVG(shape, frame);
        assert.equal((svg.match(/<path d="M[^"]+Z"/g) || []).length, 6);
        assert.equal((svg.match(/<g id="pen-/g) || []).length, 2);
        assert.doesNotMatch(svg, /NaN|Infinity|<image|<rect/);
        assert.ok(svg !== plotSVG(shape, { ...frame, time: 1 }));
    });
});
