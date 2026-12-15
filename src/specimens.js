import { MAX_CURVES } from './shapes.js';
import { extractFontGeometry, normalizeGlifContours } from './glyph-io.js';
import { compileMorphPair } from './bezier.js';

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
    ['bigshoulders', 'Big Shoulders', 'Black']
].map(([id, name, style]) => ({ id, name, style }));

// A ready-to-edit pair, its paper color and alternate letters for shuffling.
export const specimens = [
    ['kalnia', 'unbounded', '#bfadff', 'RBQK'],
    ['fraunces-i', 'unbounded', '#ff976b', 'azSg'],
    ['playfair-i', 'fraunces-i', '#f5e681', '&Sfz'],
    ['climatecrisis', 'syne', '#aad3ff', 'GSAW'],
    ['grenzegotisch', 'bigshoulders', '#f7b0cc', 'M8gt'],
    ['bagelfatone', 'unbounded', '#c8e989', '8e3o'],
    ['bodonimoda', 'kalnia', '#ffc299', 'gQ&5'],
    ['syne', 'unbounded', '#b6d9cf', 'SZGa']
].map(([from, to, paper, letters]) => ({ from, to, paper, letters }));

export function measure(points) {
    let l = Infinity, r = -Infinity, t = -Infinity, b = Infinity;
    for (const p of points) {
        l = Math.min(l, p.x);
        r = Math.max(r, p.x);
        b = Math.min(b, p.y);
        t = Math.max(t, p.y);
    }
    return { width: Math.max(.001, r - l), height: Math.max(.001, t - b) };
}

export function geometry({ face, text }) {
    if (face.geometry) return face.geometry;
    if (!text.trim()) throw new Error('Type a character in each box.');
    for (const letter of text) {
        if (!face.font.charToGlyphIndex(letter)) throw new Error(`${face.name} has no glyph for “${letter}”.`);
    }
    const geom = extractFontGeometry(face.font, text);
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
    const compiled = compileMorphPair(a, b);
    if (!compiled?.ok) throw new Error(`This pair exceeds ${MAX_CURVES} curves. Try a simpler pair.`);
    return compiled;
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
