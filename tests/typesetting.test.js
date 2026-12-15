import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

import { extractFontGeometry } from '../src/glyph-io.js';
import { layoutGlyphs } from '../src/typesetting.js';

// Run the same UMD parser as the browser, without a global or an npm install.
const opentype = {};
runInNewContext(readFileSync(new URL('../src/vendor/opentype.min.js', import.meta.url), 'utf8'),
    { module: {}, exports: opentype });
function font(name) {
    const file = readFileSync(new URL('../src/fonts/' + name + '.woff', import.meta.url));
    return opentype.parse(new Uint8Array(file).buffer);
}

describe('Latin spacing', () => {
    it('uses Latin GPOS pairs even when the default script omits them', () => {
        for (const [name, text, delta] of [
            ['kalnia', 'AV', -182],
            ['bagelfatone', 'To', -166],
            ['bodonimoda', 'WA', -193],
            ['unbounded', 'Yo', -183],
            ['bigshoulders', '.f', -20] // a second lookup contributes after a zero adjustment
        ]) {
            const face = font(name);
            const spaced = extractFontGeometry(face, text);
            const plain = extractFontGeometry(face, text, { kerning: false });
            assert.equal(spaced.bounds.width - plain.bounds.width, delta, name);
            assert.equal(spaced.bounds.height, plain.bounds.height);
            assert.deepEqual(spaced.curves, plain.curves);
            assert.notDeepEqual(spaced.points, plain.points);
        }
    });

    it('falls back to DFLT, then legacy kern when no GPOS pair lookups remain', () => {
        const face = font('unbounded');
        const latin = face.tables.gpos.scripts.findIndex(s => s.tag === 'latn');
        face.tables.gpos.scripts.splice(latin, 1);
        const origin = settings => layoutGlyphs(face, 'AV', settings)[1].x;
        const plain = origin({ kerning: false });
        assert.equal(origin() - plain, -131);
        face.tables.gpos.scripts = [];
        const key = ['A', 'V'].map(ch => face.charToGlyphIndex(ch)).join(',');
        face.kerningPairs = { [key]: -42 };
        assert.equal(origin() - plain, -42);
        assert.equal(origin({ kerning: false }), plain);
    });

    it('tracks between shaped glyphs in thousandths of an em at any font resolution', () => {
        for (const name of ['unbounded', 'playfair-i', 'bodoni-display']) {
            const face = font(name);
            const normal = layoutGlyphs(face, 'AffiV');
            const loose = layoutGlyphs(face, 'AffiV', { tracking: 40 });
            assert.equal(normal.length, 3);
            assert.equal(loose[0].x, 0);
            assert.equal(loose[1].x, normal[1].x + 40);
            assert.equal(loose[2].x, normal[2].x + 80);
            const tight = extractFontGeometry(face, 'ffi', { tracking: -50 });
            assert.deepEqual(tight, extractFontGeometry(face, 'ffi'));
        }
    });
});

describe('Latin substitutions', () => {
    it('honors fi, ffi, fl and alternate joins without changing the font defaults', () => {
        for (const [name, text] of [
            ['kalnia', 'fi'], ['syne', 'ffi'], ['bagelfatone', 'fl'],
            ['playfair-i', 'Ti'], ['playfair-i', 'Tü'], ['unbounded', 'tt']
        ]) {
            const face = font(name);
            const separate = layoutGlyphs(face, text, { ligatures: false });
            assert.equal(separate.length, text.length);
            assert.equal(layoutGlyphs(face, text).length, 1);
            assert.notDeepEqual(extractFontGeometry(face, text),
                extractFontGeometry(face, text, { ligatures: false }));
        }
    });

    it('applies clig only in the specified context and skips it when ligatures are off', () => {
        const face = font('syne');
        const gsub = face.tables.gsub;
        // Reference the real fi lookup only after A. The bundled cuts do
        // not include a contextual lookup, but imported fonts may do so.
        gsub.features[0].tag = 'clig';
        gsub.features[0].feature.lookupListIndexes = [1];
        const coverage = ch => ({ format: 1, glyphs: [face.charToGlyphIndex(ch)] });
        gsub.lookups.push({ lookupType: 6, subtables: [{
            substFormat: 3, inputCoverage: [coverage('f'), coverage('i')],
            backtrackCoverage: [coverage('A')], lookaheadCoverage: [],
            lookupRecords: [{ sequenceIndex: 0, lookupListIndex: 0 }]
        }] });
        assert.equal(layoutGlyphs(face, 'Afi').length, 2);
        assert.equal(layoutGlyphs(face, 'Bfi').length, 3);
        assert.equal(layoutGlyphs(face, 'Afi', { ligatures: false }).length, 3);
    });

    it('uses the selected numeral forms, including tabular advances and alternate zero', () => {
        const bodoni = font('bodoni-display');
        const lining = extractFontGeometry(bodoni, '2025', { feature: 'lnum' });
        const oldstyle = extractFontGeometry(bodoni, '2025', { feature: 'onum', ligatures: false });
        assert.notDeepEqual(oldstyle.points, lining.points);
        assert.ok(oldstyle.bounds.height < lining.bounds.height);

        const literata = font('literata');
        const run = feature => layoutGlyphs(literata, '171', { feature });
        const widths = feature => new Set(run(feature).map(v => v.glyph.advanceWidth));
        assert.equal(widths('pnum').size, 2);
        assert.equal(widths('tnum').size, 1);

        const bio = font('biorhyme');
        assert.notDeepEqual(extractFontGeometry(bio, '0', { feature: 'zero' }).points,
            extractFontGeometry(bio, '0').points);
        assert.deepEqual(extractFontGeometry(bio, '0', { feature: 'onum' }),
            extractFontGeometry(bio, '0'));
    });
});
