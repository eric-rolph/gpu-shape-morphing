import { compileLigaturePair } from './ligatures.js';
import { MAX_CURVES } from './shapes.js';
import { extractFontGeometry, normalizeGlifContours } from './glyph-io.js';
import { compileMorphPair } from './bezier.js';

// Designer credits follow the source projects' METADATA.pb in Google Fonts.
const credits = {
    'Anybody': 'Tyler Finck',
    'Bagel Fat One': 'Kyungwon Kim, JAMO',
    'Big Shoulders': 'Patric King',
    'BioRhyme': 'Aoife Mooney',
    'Bodoni Moda': 'Owen Earl',
    'Climate Crisis': 'Daniel Coull, Eino Korkala',
    'Fraunces': 'Undercase Type, Phaedra Charles, Flavia Zimbardi',
    'Grenze Gotisch': 'Omnibus-Type',
    'Kalnia': 'Frida Medrano',
    'Literata': 'TypeTogether',
    'Ojuju': 'Ụdị Foundry, Chisaokwu Joboson, Mirko Velimirović',
    'Playfair': 'Claus Eggers Sørensen',
    'Space Mono': 'Colophon Foundry',
    'Syne': 'Bonjour Monde, Lucas Descroix, George Triantafyllakos',
    'Unbounded': 'NaN Type Foundry'
};

// These are static instances with their overlaps removed before interpolation.
// Source projects, axes and OFL notices are in fonts/.
export const typefaces = [
    ['kalnia', 'Kalnia', 'Expanded Bold'],
    ['unbounded', 'Unbounded', 'ExtraBold'],
    ['fraunces-i', 'Fraunces', 'Soft Black Italic'],
    ['playfair-i', 'Playfair', 'Black Italic'],
    ['syne', 'Syne', 'ExtraBold'],
    ['bodonimoda', 'Bodoni Moda', 'Bold'],
    ['bagelfatone', 'Bagel Fat One', 'Regular'],
    ['climatecrisis', 'Climate Crisis', '1979'],
    ['grenzegotisch', 'Grenze Gotisch', 'ExtraBold'],
    ['bigshoulders', 'Big Shoulders', 'Black'],
    ['anybody-condensed', 'Anybody', 'Condensed 60'],
    ['anybody-wide', 'Anybody', 'Extended 140'],
    ['biorhyme', 'BioRhyme', 'ExtraBold'],
    ['bodoni-text', 'Bodoni Moda', 'Text 6'],
    ['bodoni-display', 'Bodoni Moda', 'Display 96'],
    ['fraunces-sharp', 'Fraunces', 'Sharp Roman'],
    ['fraunces-soft', 'Fraunces', 'Soft Roman'],
    ['literata', 'Literata', 'Medium'],
    ['ojuju', 'Ojuju', 'ExtraBold'],
    ['spacemono', 'Space Mono', 'Bold']
].map(([id, name, style]) => ({ id, name, style, designer: credits[name] }));

export { specimens } from './collection.js';

export function measure(points) {
    let l = Infinity, r = -Infinity, t = -Infinity, b = Infinity;
    for (const p of points) {
        l = Math.min(l, p.x);
        r = Math.max(r, p.x);
        b = Math.min(b, p.y);
        t = Math.max(t, p.y);
    }
    return { width: Math.max(.001, r - l), height: Math.max(.001, 2 * t, -2 * b) };
}

export function geometry({ face, text, settings }) {
    if (face.geometry) return face.geometry;
    if (!text.trim()) throw new Error('Type a character in each box.');
    for (const letter of text) {
        if (!face.font.charToGlyphIndex(letter)) throw new Error(`${face.name} has no glyph for “${letter}”.`);
    }
    const geom = extractFontGeometry(face.font, text, settings);
    if (!geom) throw new Error('No outlines found for this text.');
    if (geom.curves.length > MAX_CURVES) throw new Error('Too many curves. Try fewer characters.');
    return geom;
}

export function preparePair(masters) {
    const [a, b] = masters.map(geometry);
    const drawable = geom => geom.curves.some(([i, j, k]) => {
        const p = geom.points[i], q = geom.points[j], r = geom.points[k];
        return p.x !== q.x || p.y !== q.y || p.x !== r.x || p.y !== r.y;
    });
    if (!drawable(a) || !drawable(b)) throw new Error('Both glyphs need drawable contours.');
    const [first, second] = masters;
    const sameRun = first.face.font && first.face === second.face && first.text === second.text;
    // Related optical sizes and widths also share a baseline and em square.
    const related = first.text === second.text && first.face.designer &&
        first.face.name === second.face.name && first.face.designer === second.face.designer;
    const shared = (sameRun || related) && a.bounds && b.bounds;
    const size = g => Math.max(g.bounds.width, g.bounds.height, .000001);
    const guides = (g, em, center) => {
        if (!g.metrics) return null;
        const scale = 1.6 / em;
        const y = height => height == null ? null : (height - center) * scale;
        return { ...g.metrics, baseline: y(0), cap: y(g.metrics.cap), xHeight: y(g.metrics.xHeight) };
    };
    let metrics;
    if (shared) {
        // Independent auto-fit would make the letters change size when a
        // kern moves them closer together. Use one em scale for both ends.
        const top = Math.max(a.bounds.top, b.bounds.top);
        const bottom = Math.min(a.bounds.bottom, b.bounds.bottom);
        const em = Math.max(a.bounds.width, b.bounds.width, top - bottom, .000001);
        metrics = [a, b].map(g => guides(g, em, (top + bottom) / 2));
        for (const g of [a, b]) {
            const ratio = size(g) / em;
            for (const p of g.points) {
                p.x *= ratio;
                p.y = p.y * ratio + .8 * (g.bounds.top + g.bounds.bottom - top - bottom) / em;
            }
        }
    } else {
        metrics = [a, b].map(g => g.metrics ? guides(g, size(g), (g.bounds.top + g.bounds.bottom) / 2) : null);
    }
    let compiled;
    if (sameRun && (first.settings?.ligatures === false) !== (second.settings?.ligatures === false)) {
        compiled = compileLigaturePair(a, b);
    }
    if (sameRun && first.settings?.feature === second.settings?.feature &&
        first.settings?.ligatures === second.settings?.ligatures) {
        // Tracking and kerning translate intact glyphs. Preserve the glyph
        // order, even for repeated letters with identical contours.
        const left = compileMorphPair(a);
        const right = compileMorphPair(b);
        if (left.ok && right.ok && left.points.length === right.points.length) {
            compiled = { ...left, targetPoints: right.points };
        }
    }
    compiled ??= compileMorphPair(a, b);
    if (!compiled?.ok) throw new Error(`This pair exceeds ${MAX_CURVES} curves. Try a simpler pair.`);
    compiled.fixedScale = !!shared;
    compiled.metrics = metrics;
    return compiled;
}

// Use the unpartitioned contour at a fused endpoint to avoid a false seam.
export function framePair(pair, blend) {
    if (blend === 0 && pair.startPair) return pair.startPair;
    if (blend === 1 && pair.endPair) return pair.endPair;
    return pair;
}

export function loadFont(entry, buffer) {
    const font = window.opentype.parse(buffer);
    const family = 'studio-' + entry.id;
    const face = new FontFace(family, buffer);
    // The native face is used only in the small type controls. Imported
    // outlines can still render when the browser rejects a font for UI use.
    face.load().then(loaded => document.fonts.add(loaded)).catch(() => {});
    return { ...entry, font, family };
}

export async function readFile(file, id) {
    const name = file.name.replace(/\.[^.]+$/, '');
    const ext = file.name.toLowerCase().split('.').pop();
    if (['woff', 'otf', 'ttf'].includes(ext)) {
        try {
            return loadFont({ id, name, style: 'Imported font' }, await file.arrayBuffer());
        } catch {
            throw new Error('Could not read this font. Try another TTF, OTF or WOFF.');
        }
    }
    if (ext !== 'glif') throw new Error('Choose a TTF, OTF, WOFF or GLIF file.');
    const xml = new DOMParser().parseFromString(await file.text(), 'application/xml');
    if (xml.querySelector('parsererror')) throw new Error('Invalid GLIF file. Check the XML.');
    if (xml.querySelector('component')) throw new Error('Decompose components into contours before importing.');
    if (xml.querySelector('point[type="move"]')) throw new Error('Close open contours before importing.');
    const raw = Array.from(xml.querySelectorAll('contour'), contour =>
        Array.from(contour.querySelectorAll('point'), pt => ({
            x: parseFloat(pt.getAttribute('x')),
            y: parseFloat(pt.getAttribute('y')),
            type: pt.getAttribute('type'),
            on: pt.hasAttribute('type') && pt.getAttribute('type') !== 'offcurve'
        }))
    );
    const shape = normalizeGlifContours(raw);
    if (!shape.ok) throw new Error('No drawable contours in this glyph.');
    if (shape.curves.length > MAX_CURVES) throw new Error(`Choose a glyph with at most ${MAX_CURVES} curves.`);
    return { id, name, style: 'UFO glyph', geometry: shape };
}
