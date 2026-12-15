import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractPathCommandsGeometry } from '../src/glyph-io.js';
import { readStrings, struck } from '../src/score.js';

function contour(coords) {
    return [
        ...coords.map(([x, y], i) => ({ type: i ? 'L' : 'M', x, y })),
        { type: 'Z' }
    ];
}

describe('Type harp', () => {
    it('preserves counters and ignores internal edges of overlapping strokes', () => {
        const outer = contour([[0, 0], [8, 0], [8, 8], [0, 8]]);
        const counter = contour([[2, 2], [2, 6], [6, 6], [6, 2]]);
        const shape = extractPathCommandsGeometry([...outer, ...counter]);
        const { aspect, strings } = readStrings(shape, 5);
        assert.equal(aspect, 1);
        const closeTo = row => row.map(pair => pair.map(x => Math.round(x * 100) / 100));
        assert.deepEqual(closeTo(strings[0]), [[-.5, .5]]);
        assert.deepEqual(closeTo(strings[2]), [[-.5, -.25], [.25, .5]]);
        const doubled = extractPathCommandsGeometry([...outer, ...outer]);
        assert.deepEqual(closeTo(readStrings(doubled, 5).strings[2]), [[-.5, .5]]);
    });

    it('finds both intersections of a curve with its endpoints on the same side', () => {
        const shape = extractPathCommandsGeometry([
            { type: 'M', x: 0, y: 0 },
            { type: 'Q', x1: 1, y1: 2, x: 2, y: 0 },
            { type: 'Z' }
        ]);
        const { strings } = readStrings(shape, 2);
        assert.deepEqual(strings[0], []);
        assert.ok(Math.abs(strings[1][0][0] + Math.sqrt(.125)) < 1e-8);
        assert.ok(Math.abs(strings[1][0][1] - Math.sqrt(.125)) < 1e-8);
    });

    it('plucks on entry in either direction, even over a skipped hairline', () => {
        const hairline = [[.25, .251]];
        assert.ok(struck(hairline, 0, 1));
        assert.ok(struck(hairline, 1, 0));
        assert.ok(struck(hairline, null, .25));
        assert.ok(!struck(hairline, null, .5));
        assert.ok(!struck(hairline, .25, .2501));
        assert.ok(!struck(hairline, .25, .5));
    });
});
