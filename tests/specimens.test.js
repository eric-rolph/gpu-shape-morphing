import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { specimens, typefaces, preparePair, geometry } from '../src/specimens.js';
import { applyMorphFrame } from '../src/morph.js';
import { buildSVG } from '../src/glyph-io.js';
import { MAX_CURVES } from '../src/shapes.js';

// Exercise the same UMD build and the same WOFFs the page loads.
globalThis.self = globalThis;
await import('../src/vendor/opentype.min.js');
const faces = new Map(typefaces.map(entry => {
    const bytes = readFileSync(new URL(`../src/fonts/${entry.id}.woff`, import.meta.url));
    const font = globalThis.opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
    return [entry.id, { ...entry, font }];
}));

describe('Specimen library', () => {
    it('can compile, interpolate and print every preset including shuffle letters', () => {
        assert.equal(faces.size, typefaces.length);
        for (const { from, to, letters, paper } of specimens) {
            for (const text of letters) {
                const pair = preparePair([from, to].map(id => ({ face: faces.get(id), text })));
                assert.ok(pair.totalCurves > 0 && pair.totalCurves <= MAX_CURVES);
                assert.equal(pair.points.length, pair.targetPoints.length);
                for (const glyphBlend of [0, .25, .5, .75, 1]) {
                    const frame = applyMorphFrame({
                        basePoints: pair.points, targetPoints: pair.targetPoints,
                        curves: pair.curves, params: { glyphBlend }
                    });
                    const svg = buildSVG(frame, pair.curves, { paper });
                    assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
                    assert.ok(svg.includes(`fill="${paper}"`));
                }
            }
        }
    });

    it('handles text, missing characters, empty outlines and the curve budget', () => {
        const source = { face: faces.get('kalnia'), text: 'Aa' };
        const target = { face: faces.get('unbounded'), text: 'Bb' };
        assert.ok(preparePair([source, target]).ok);
        assert.throws(() => geometry({ ...source, text: ' ' }), /Type a character/);
        assert.throws(() => geometry({ ...source, text: '🥐' }), /no glyph/);
        const points = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }];
        const withCurves = curves => ({ face: { geometry: { points, curves } } });
        assert.throws(() => preparePair([source, withCurves([[0, 0, 0]])]), /drawable/);
        const many = Array(MAX_CURVES + 1).fill([0, 1, 2]);
        assert.throws(() => preparePair([source, withCurves(many)]), /exceeds/);
    });

    it('exports scaled and displaced layers over optional paper using one vector definition', () => {
        const { points, curves } = geometry({ face: faces.get('playfair-i'), text: '&' });
        const svg = buildSVG(points, curves, {
            ink: '#441233', paper: '#ffeedd', scale: 400, x: 400, y: 320,
            echoes: [{ dx: .6, dy: -.2 }, { dx: .3, dy: -.1 }], background: false
        });
        assert.equal(svg.match(/<path /g).length, 1);
        assert.equal(svg.match(/<use /g).length, 3);
        assert.match(svg, /translate\(400 320\) scale\(400\)/);
        assert.match(svg, /x="0.6" y="-0.2" fill="#ffeedd" stroke="#441233"/);
        assert.doesNotMatch(svg, /<rect/);
        assert.match(buildSVG(points, curves, { outline: true }), /fill="none" stroke="#111111"/);
    });
});
