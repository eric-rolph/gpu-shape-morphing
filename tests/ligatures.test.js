import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { framePair, preparePair } from '../src/specimens.js';
import { applyMorphFrame } from '../src/morph.js';

const opentype = {};
runInNewContext(readFileSync(new URL('../src/vendor/opentype.min.js', import.meta.url), 'utf8'),
    { module: {}, exports: opentype });

function letters(id, text) {
    const bytes = readFileSync(new URL(`../src/fonts/${id}.woff`, import.meta.url));
    const face = { font: opentype.parse(new Uint8Array(bytes).buffer) };
    return [false, true].map(ligatures => ({ face, text, settings: { ligatures } }));
}

// Integrate each quadratic exactly. Subdivision and paired seams must
// preserve the signed ink area, including the counters inside ffi and ffl.
function area(points, curves) {
    const cross = (a, b) => a.x * b.y - a.y * b.x;
    let total = 0;
    for (const [i, j, k] of curves) {
        const a = points[i], b = points[j], c = points[k];
        total += 2 * (cross(a, b) + cross(b, c)) + cross(a, c);
    }
    return total / 6;
}

it('preserves the lower stems and ink through a ligature join in either direction', () => {
    for (const [name, text, stems] of [
        ['syne', 'ffi', 3], ['unbounded', 'tt', 2], ['bodoni-display', 'ffi', 3],
        ['literata', 'Th', 3], ['literata', 'ffl', 3], ['kalnia', 'fi', 2]
    ]) {
        const masters = letters(name, text);
        const pair = preparePair(masters);
        const { points, targetPoints, curves } = pair;
        const end = framePair(pair, 1);
        assert.ok(pair.endPair && end === pair.endPair, text);
        assert.equal(end.targetPoints, null);
        const from = area(points, curves), to = area(end.points, end.curves);
        assert.ok(Math.abs(area(targetPoints, curves) - to) < 1e-10, text);
        for (const glyphBlend of [0.25, 0.5, 0.75]) {
            const frame = applyMorphFrame({ basePoints: points, targetPoints, curves, params: { glyphBlend } });
            const edges = curves.filter(([i, , k]) => (frame[i].y < -0.18) !== (frame[k].y < -0.18));
            assert.equal(edges.length, 2 * stems, text);
            const expected = from + (to - from) * glyphBlend;
            assert.ok(Math.abs(area(frame, curves) / expected - 1) < 0.06, text);
        }
        const reverse = preparePair(masters.reverse());
        assert.deepEqual(framePair(reverse, 0), end);
        assert.deepEqual(reverse.curves, curves);
        assert.deepEqual(reverse.points, targetPoints);
        assert.deepEqual(reverse.targetPoints, points);
    }
});

it('leaves ligatures with separate letter bodies to the ordinary compiler', () => {
    for (const [name, text] of [['fraunces-i', 'ffi'], ['playfair-i', 'Ti']]) {
        const pair = preparePair(letters(name, text));
        assert.equal(framePair(pair, 1), pair);
    }
});
