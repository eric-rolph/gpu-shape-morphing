import { readFileSync } from 'node:fs';
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { planAtlas } from '../src/atlas.js';

globalThis.self = globalThis;
await import('../src/vendor/opentype.min.js');
const bytes = readFileSync(new URL('../src/fonts/fraunces-i.woff', import.meta.url));
const font = globalThis.opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
const face = { font, name: 'Fraunces', style: 'Soft Black Italic' };

it('packs unique Unicode characters in order, preserving spaces and skipping missing glyphs', () => {
    const { metadata, tiles } = planAtlas(face, ' Fg𠮷Fg.z', 64);
    const { glyphs, missing, atlas } = JSON.parse(JSON.stringify(metadata));
    assert.deepEqual(missing, ['𠮷']);
    assert.deepEqual(glyphs.map(g => g.unicode), [32, 70, 103, 46, 122]);
    assert.equal(tiles[0], null);
    assert.equal(glyphs[0].planeBounds, null);
    assert.equal(glyphs[0].advance, font.charToGlyph(' ').advanceWidth / font.unitsPerEm);
    assert.deepEqual(atlas, { width: 192, height: 128, cellSize: 64 });
    assert.deepEqual(glyphs[4].atlasBounds, { left: 64, top: 64, right: 128, bottom: 128 });
});

it('maps the padded tile back to the font pen and baseline at every resolution', () => {
    for (const size of [64, 96, 128]) {
        const { metadata, tiles, scale } = planAtlas(face, 'Fg.j', size);
        assert.equal(metadata.pixelRange, scale / 8);
        for (const [i, { char, planeBounds: b }] of metadata.glyphs.entries()) {
            const pixel = (b.right - b.left) / size;
            const center = (size + 1) / 2;
            const commands = font.charToGlyph(char).getPath(0, 0, 1).commands;
            const first = tiles[i].points[0];
            const x = b.left + (center + scale * first.x) * pixel;
            const y = b.top - (center - scale * first.y) * pixel;
            assert.ok(Math.abs(x - commands[0].x) < 1e-9, char);
            assert.ok(Math.abs(y + commands[0].y) < 1e-9, char);
            for (const p of tiles[i].points) {
                const edge = center + Math.max(Math.abs(p.x), Math.abs(p.y)) * scale;
                assert.ok(edge + metadata.pixelRange / 2 < size - 1, char);
            }
        }
    }
});

it('rejects empty, unsupported or oversized requests before allocating a canvas', () => {
    assert.throws(() => planAtlas(face, '', 64), /available/);
    assert.throws(() => planAtlas(face, '𠮷', 64), /available/);
    assert.throws(() => planAtlas(face, 'A', 63), /64, 96 or 128/);
    const chars = Array.from({ length: 97 }, (_, i) => String.fromCodePoint(i + 32)).join('');
    assert.throws(() => planAtlas(face, chars, 96), /up to 96/);
});
