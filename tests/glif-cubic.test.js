import { it } from 'node:test';
import assert from 'node:assert/strict';
import { extractPathCommandsGeometry, glifContourToQuads, normalizeGlifContours } from '../src/glyph-io.js';

const arch = [
    { x: 0, y: 0, on: true, type: 'line' },
    { x: 0, y: 8, on: false },
    { x: 8, y: 8, on: false },
    { x: 8, y: 0, on: true, type: 'curve' }
];

it('uses the cubic midpoint for curve and implied midpoints for qcurve in one GLIF', () => {
    const quads = glifContourToQuads([
        { ...arch[0], type: 'qcurve' }, ...arch.slice(1),
        { x: 8, y: -8, on: false }, { x: 0, y: -8, on: false }
    ]);
    assert.equal(quads.length, 4);
    assert.deepEqual(quads[0].p1, { x: 0.5, y: 6 });
    assert.deepEqual(quads[0].p2, { x: 4, y: 6 });
    assert.deepEqual(quads[1].p1, { x: 7.5, y: 6 });
    assert.deepEqual(quads[2].p2, { x: 4, y: -8 });
    quads.forEach((q, i) => assert.deepEqual(q.p2, quads[(i + 1) % quads.length].p0));
});

it('keeps a cubic intact across the GLIF ring seam, even between its handles', () => {
    const quads = glifContourToQuads([...arch.slice(2), ...arch.slice(0, 2)]);
    assert.equal(quads.length, 3);
    assert.deepEqual(quads[1].p2, { x: 4, y: 6 });
    assert.deepEqual(quads[2].p2, quads[0].p0);
});

it('normalizes a cubic GLIF like its equivalent OpenType path', () => {
    const glif = normalizeGlifContours([arch]);
    const font = extractPathCommandsGeometry([
        { type: 'M', x: 0, y: 0 },
        { type: 'C', x1: 0, y1: -8, x2: 8, y2: -8, x: 8, y: 0 },
        { type: 'Z' }
    ]);
    assert.ok(glif.ok);
    assert.deepEqual(glif.curves, font.curves);
    glif.points.forEach((p, i) => {
        assert.ok(Math.abs(p.x - font.points[i].x) < 1e-12);
        assert.ok(Math.abs(p.y - font.points[i].y) < 1e-12);
    });
});
