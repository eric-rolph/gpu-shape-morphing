// Horizontal Latin layout on top of the parsed tables from OpenType.js 1.3.4.
// This runs when a master changes, never in the animation loop.

function pairAdjustment(font, left, right) {
    const { position } = font;
    // The parser prefers DFLT, which omits the Latin pairs in some fonts.
    let lookups = position.getKerningTables('latn');
    if (!lookups?.length) lookups = position.getKerningTables('DFLT');
    if (!lookups?.length) return font.kerningPairs?.[left + ',' + right] ?? 0;

    // getKerningValue stops at the first matching subtable. This is correct
    // within a single lookup, but separate lookups contribute cumulatively.
    return lookups.reduce((total, lookup) =>
        total + position.getKerningValue([lookup], left, right), 0);
}

// Resolve a contextual ligature rule (GSUB 5 or 6) against the current run.
// The backtrack sequence is stored nearest first.
function contextRecords(layout, table, ids, at) {
    const matches = (sequence, start, step, test) => !sequence || sequence.every((item, i) => {
        const id = ids[start + i * step];
        return id !== undefined && test(item, id);
    });
    const covered = (coverage, id) => layout.getCoverageIndex(coverage, id) >= 0;
    if (table.substFormat === 3) {
        const input = table.inputCoverage || table.coverages;
        if (matches(input, at, 1, covered) &&
            matches(table.backtrackCoverage, at - 1, -1, covered) &&
            matches(table.lookaheadCoverage, at + input.length, 1, covered)) return table.lookupRecords;
        return;
    }

    const index = layout.getCoverageIndex(table.coverage, ids[at]);
    if (index < 0) return;
    const byClass = table.substFormat === 2;
    const by = def => (value, id) => value === (byClass ? layout.getGlyphClass(def, id) : id);
    const inputDef = table.inputClassDef || table.classDef;
    const sets = table.ruleSets || table.chainRuleSets || table.classSets || table.chainClassSet;
    const rules = sets[byClass ? layout.getGlyphClass(inputDef, ids[at]) : index];
    for (const rule of rules || []) {
        const rest = rule.input || rule.classes;
        if (matches(rest, at + 1, 1, by(inputDef)) &&
            matches(rule.backtrack, at - 1, -1, by(table.backtrackClassDef)) &&
            matches(rule.lookahead, at + 1 + rest.length, 1, by(table.lookaheadClassDef))) return rule.lookupRecords;
    }
}

function applySubstitutions(font, ids, tags) {
    const { substitution: layout } = font;
    const { lookups } = font.tables.gsub;
    const selected = new Set();
    for (const tag of tags) {
        const feature = layout.getFeatureTable('latn', undefined, tag)
            || layout.getFeatureTable('DFLT', undefined, tag);
        for (const index of feature?.lookupListIndexes || []) selected.add(index);
    }

    function substitute(index, at, nested = false) {
        const lookup = lookups[index];
        if (!lookup || ids[at] === undefined) return;
        for (const subtable of lookup.subtables) {
            const type = subtable.lookupType ?? lookup.lookupType;
            const table = subtable.extension || subtable;
            if ((type === 5 || type === 6) && !nested) {
                const records = contextRecords(layout, table, ids, at);
                if (!records) continue;
                for (const record of records) substitute(record.lookupListIndex, at + record.sequenceIndex, true);
                return;
            }
            if (type !== 1 && type !== 4) continue;
            const coverage = layout.getCoverageIndex(table.coverage, ids[at]);
            if (coverage < 0) continue;
            if (type === 1) {
                ids[at] = table.substitute?.[coverage] ?? ((ids[at] + table.deltaGlyphId) & 0xffff);
                return;
            }
            // Ligature sets are ordered by the designer (e.g. ffi before ff).
            const match = table.ligatureSets[coverage].find(rule =>
                rule.components.every((id, i) => ids[at + i + 1] === id));
            if (!match) continue;
            ids.splice(at, match.components.length + 1, match.ligGlyph);
            return;
        }
    }

    for (const index of [...selected].sort((a, b) => a - b)) {
        for (let i = 0; i < ids.length; i++) substitute(index, i);
    }
}

// All origins use a 1000-unit em. Tracking is added once per glyph boundary,
// after substitutions, so the components of a ligature never drift apart.
export function layoutGlyphs(font, text, { kerning = true, ligatures = true, tracking = 0, feature = '' } = {}) {
    // Preserve the parser's required shaping. Its Latin pass only supports
    // ASCII liga, so handle optional liga and clig together on the glyph IDs.
    const features = { liga: false, clig: false, rlig: true };
    const ids = font.stringToGlyphs(text, { features }).map(glyph => glyph.index);
    const tags = ligatures ? ['liga', 'clig'] : [];
    if (['lnum', 'onum', 'pnum', 'tnum', 'zero'].includes(feature)) tags.push(feature);
    if (tags.length && font.tables.gsub) applySubstitutions(font, ids, tags);
    const scale = 1000 / font.unitsPerEm;
    let x = 0;
    return ids.map((id, i) => {
        const glyph = font.glyphs.get(id);
        const placed = { glyph, x };
        if (i + 1 < ids.length) {
            const adjustment = kerning ? pairAdjustment(font, id, ids[i + 1]) : 0;
            x += ((glyph.advanceWidth || 0) + adjustment) * scale + Number(tracking);
        }
        return placed;
    });
}
