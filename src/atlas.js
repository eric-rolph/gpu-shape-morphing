import { extractPathCommandsGeometry } from './glyph-io.js';
import { createPainter } from './renderer.js';
import { MAX_CURVES } from './shapes.js';

// Each glyph fills the same fraction of its tile. Undo that independent
// fit in plane coordinates so a client can reconstruct the original type.
function planeBounds(glyph, em, cellSize, content) {
    // OpenType.js getMetrics uses the same control hull as our normalizer.
    const { xMin, xMax, yMin, yMax } = glyph.getMetrics();
    const pixel = Math.max(xMax - xMin, yMax - yMin) / (em * content);
    const x = (xMax + xMin) / (2 * em) - pixel / 2;
    const y = (yMax + yMin) / (2 * em) + pixel / 2;
    const half = pixel * cellSize / 2;
    return { left: x - half, bottom: y - half, right: x + half, top: y + half };
}

export function planAtlas({ font, name, style }, text, cellSize) {
    if (![64, 96, 128].includes(cellSize)) throw new Error('Choose 64, 96 or 128 px per glyph.');
    const chars = new Set(text);
    if (chars.size > 96) throw new Error('Choose up to 96 different characters.');
    const em = font.unitsPerEm;
    // Center on a texel to catch subpixel strokes like Bodoni's vertical bar.
    // Reserve an odd interior with two guard pixels, then room for the field.
    const content = .9 * (cellSize - 5);
    const glyphs = [], missing = [], tiles = [];
    for (const char of chars) {
        const index = font.charToGlyphIndex(char);
        const glyph = index && font.glyphs.get(index);
        const shape = glyph && extractPathCommandsGeometry(glyph.getPath(0, 0, em).commands);
        if (!glyph || shape?.curves.length > MAX_CURVES) {
            missing.push(char);
            continue;
        }
        glyphs.push({
            char, unicode: char.codePointAt(0), advance: glyph.advanceWidth / em,
            planeBounds: shape ? planeBounds(glyph, em, cellSize, content) : null
        });
        tiles.push(shape);
    }
    if (!glyphs.length) throw new Error(`Choose characters available in ${name}.`);

    const columns = Math.ceil(Math.sqrt(glyphs.length));
    const rows = Math.ceil(glyphs.length / columns);
    glyphs.forEach((glyph, index) => {
        const left = index % columns * cellSize;
        const top = Math.floor(index / columns) * cellSize;
        glyph.atlasBounds = { left, top, right: left + cellSize, bottom: top + cellSize };
    });

    // The long side of normalized geometry is 1.6 units. Mode 3 maps
    // 1/8 of a unit to the full black-to-white distance interval.
    const scale = content / 1.6;
    const metadata = {
        font: { name, style, unitsPerEm: em, ascender: font.ascender / em, descender: font.descender / em },
        atlas: { width: columns * cellSize, height: rows * cellSize, cellSize },
        pixelRange: scale / 8,
        units: {
            distance: 'Sample as linear data. (red - 0.5) * pixelRange gives pixels, positive inside.',
            atlasBounds: 'Pixel edges from the top left, x right and y down. Includes padding.',
            planeBounds: 'Em units from the pen on the baseline, x right and y up. Null means advance only.',
            metrics: 'Advance, ascender and descender are in em units. Advances exclude kerning.'
        },
        glyphs, missing
    };
    return { metadata, tiles, scale };
}

export async function buildAtlas(face, text, cellSize) {
    const { metadata, tiles, scale } = planAtlas(face, text, cellSize);
    const canvas = document.createElement('canvas');
    canvas.width = metadata.atlas.width;
    canvas.height = metadata.atlas.height;
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const tile = document.createElement('canvas');
    tile.width = tile.height = cellSize;
    const gl = tile.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL 2 is required to generate a distance atlas.');
    const view = {
        width: cellSize, height: cellSize, x: (cellSize + 1) / 2, y: (cellSize + 1) / 2,
        scale, stroke: 0, ink: '#ffffff', paper: '#000000'
    };
    let paint;
    try {
        paint = createPainter(gl);
        if (!paint) throw new Error('Could not start the distance field shader.');
        for (const [i, shape] of tiles.entries()) {
            if (!shape) continue;
            if (i && i % 12 === 0) await new Promise(resolve => setTimeout(resolve, 0));
            const { left, top } = metadata.glyphs[i].atlasBounds;
            paint(shape.points, shape.curves, view, 3, false);
            ctx.drawImage(tile, left, top);
        }
        if (gl.isContextLost()) throw new Error('WebGL context lost. Please regenerate the atlas.');
    } finally {
        paint?.dispose();
        gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    return { canvas, metadata };
}
