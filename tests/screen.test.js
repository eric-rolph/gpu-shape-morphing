import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { geometry } from '../src/specimens.js';
import { inkAtlas } from '../src/screen.js';

globalThis.self = globalThis;
await import('../src/vendor/opentype.min.js');
const bytes = readFileSync(new URL('../src/fonts/spacemono.woff', import.meta.url));
const face = { name: 'Space Mono', font: globalThis.opentype.parse(new Uint8Array(bytes).buffer) };

describe('Type screen', () => {
    it('orders glyphs by ink area and keeps each curve in one cell', () => {
        const atlas = inkAtlas(face, 'Mi8ALITX');
        assert.deepEqual(atlas.fieldBox, { width: 4, height: 2 });
        const groups = Array.from({ length: 8 }, () => []);
        const indices = atlas.points.map(({ x, y }) => {
            const col = Math.floor(x + 2), row = Math.floor(y + 1);
            assert.ok(col >= 0 && col < 4 && row >= 0 && row < 2);
            assert.ok(Math.abs(x - col + 1.5) < .47 && Math.abs(y - row + .5) < .47);
            return row * 4 + col;
        });
        for (const [a, b, c] of atlas.curves) {
            assert.ok(indices[a] === indices[b] && indices[b] === indices[c]);
            groups[indices[a]].push([a, b, c]);
        }
        const expected = Array.from('LTiIXA8M', text => geometry({ face, text }).curves.length);
        assert.deepEqual(groups.map(group => group.length), expected);
    });

    it('fills all eight brightness steps with even a single glyph', () => {
        const source = geometry({ face, text: 'A' });
        const atlas = inkAtlas(face, ' A ');
        assert.equal(atlas.curves.length, source.curves.length * 8);
        assert.throws(() => inkAtlas(face, ' '), /one to eight/);
        assert.throws(() => inkAtlas(face, '123456789'), /one to eight/);
    });
});
