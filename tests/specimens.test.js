import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { specimens, typefaces, preparePair, geometry, measure, framePair } from '../src/specimens.js';
import { featureNames, specimenMasters } from '../src/collection.js';
import { applyMorphFrame } from '../src/morph.js';
import { buildGlifXML, buildSVG } from '../src/glyph-io.js';
import { layoutGlyphs } from '../src/typesetting.js';
import { MAX_CURVES } from '../src/shapes.js';

// Exercise the same UMD build and the same WOFFs the page loads.
globalThis.self = globalThis;
await import('../src/vendor/opentype.min.js');
const faces = new Map(typefaces.map(entry => {
    const bytes = readFileSync(new URL(`../src/fonts/${entry.id}.woff`, import.meta.url));
    const font = globalThis.opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
    return [entry.id, { ...entry, font }];
}));

function checkExports(pair, { id, ink, paper }, glyphBlend) {
    assert.ok(pair.totalCurves > 0 && pair.totalCurves <= MAX_CURVES, id);
    assert.equal(pair.points.length, pair.targetPoints.length, id);
    pair = framePair(pair, glyphBlend);
    const frame = applyMorphFrame({
        basePoints: pair.points, targetPoints: pair.targetPoints,
        curves: pair.curves, params: { glyphBlend }
    });
    const svg = buildSVG(frame, pair.curves, { ink, paper });
    const glif = buildGlifXML(frame, pair.curves, id);
    assert.match(svg, /<path .* d="M /, id);
    assert.ok(svg.includes(`fill="${paper}"`) && svg.includes(`fill="${ink}"`), id);
    assert.match(glif, /<contour>\s*<point /, id);
    assert.doesNotMatch(svg + glif, /NaN|Infinity|undefined/, id);
}

describe('Specimen library', () => {
    it('groups 128 linkable studies into shelves of eight using supported text and settings', () => {
        assert.equal(faces.size, typefaces.length);
        assert.equal(specimens.length, 128);
        assert.equal(new Set(specimens.map(s => s.id)).size, specimens.length);
        const shelves = Map.groupBy(specimens, item => item.category);
        assert.equal(shelves.size, 16);
        for (const [category, shelf] of shelves) {
            assert.ok(category.trim());
            assert.equal(shelf.length, 8, category);
        }
        for (const { id, source, target } of specimens) {
            assert.match(id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
            for (const { id: face, text, settings } of [source, target]) {
                assert.ok(faces.has(face), id);
                assert.ok(text.trim() && text.length <= 6, id);
                for (const [key, value] of Object.entries(settings)) {
                    if (key === 'feature') assert.ok(value === '' || Object.hasOwn(featureNames, value), id);
                    else if (key === 'tracking') assert.ok(Number.isFinite(value), id);
                    else if (key === 'kerning' || key === 'ligatures') assert.equal(typeof value, 'boolean', id);
                    else assert.fail(`${id} has an unsupported setting ${key}`);
                }
            }
        }
    });

    it('morphs every study between distinct outlines and exports both ends and intermediates', () => {
        for (const item of specimens) {
            const masters = specimenMasters(item, faces);
            const [a, b] = masters;
            const pair = preparePair(masters);
            assert.equal(pair.fixedScale, a.face.name === b.face.name && a.text === b.text, item.id);
            assert.ok(pair.points.some((p, i) => {
                const q = pair.targetPoints[i];
                return Math.hypot(p.x - q.x, p.y - q.y) > 1e-6;
            }), `${item.id} has identical endpoints`);
            for (const blend of [0, .25, .5, .75, 1]) checkExports(pair, item, blend);
        }
    });

    it('positions type guides on the same scale as each run and measures shaped advances', () => {
        for (const item of specimens) {
            const masters = specimenMasters(item, faces);
            const { metrics, fixedScale } = preparePair(masters);
            if (fixedScale) assert.equal(metrics[0].baseline, metrics[1].baseline, item.id);
            for (const m of metrics) {
                assert.ok(m.advance > 0 && m.glyphs > 0, item.id);
                assert.ok(m.cap > m.baseline && m.xHeight > m.baseline, item.id);
            }
            const [a, b] = metrics;
            if (item.id === 'two-diagonals') assert.equal(a.advance - b.advance, 182);
            if (item.id === 'a-white-wedge') assert.equal(a.advance - b.advance, 196);
            if (item.category === 'Ligatures') assert.equal(b.glyphs, 1, item.id);
        }
    });

    it('allows edits to either master without mutating the saved study', () => {
        for (const item of specimens) {
            const original = structuredClone(item);
            for (const side of [0, 1]) {
                const masters = specimenMasters(item, faces);
                masters[side].text = side ? 'Bb' : 'Aa';
                masters[side].settings.tracking = 55;
                const pair = preparePair(masters);
                checkExports(pair, item, .5);
            }
            assert.deepEqual(item, original, item.id);
        }
    });

    it('keeps type size and vertical coordinates fixed when only spacing changes', () => {
        for (const item of specimens) {
            const settings = item.source.settings;
            if (!('kerning' in settings || 'tracking' in settings)) continue;
            const masters = specimenMasters(item, faces);
            const [a, b] = masters.map(master => geometry(master).bounds);
            const pair = preparePair(masters);
            const scale = 1.6 / Math.max(a.width, a.height, b.width, b.height);
            const delta = measure(pair.targetPoints).width - measure(pair.points).width;
            assert.ok(Math.abs(delta - (b.width - a.width) * scale) < 1e-8, item.id);
            assert.ok(pair.points.every((p, i) => Math.abs(p.y - pair.targetPoints[i].y) < 1e-8), item.id);
        }
    });

    it('uses real one-glyph substitutions in every ligature study', () => {
        for (const item of specimens.filter(s => s.category === 'Ligatures')) {
            const counts = specimenMasters(item, faces).map(({ face, text, settings }) =>
                layoutGlyphs(face.font, text, settings).length);
            assert.deepEqual(counts, [item.source.text.length, 1], item.id);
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
