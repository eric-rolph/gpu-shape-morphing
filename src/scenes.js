import { orbit } from './orbit.js';
import { chrome, contours, halftone } from './surfaces.js';
import { lens, wave, clock, clockAtlas } from './displays.js';
import { particles } from './particles.js';
import { geometry } from './specimens.js';
import { MAX_CURVES } from './shapes.js';

function scene(effect, file, hint, what, how) {
    return { ...effect, file, hint, what, how };
}

export const scenes = [
    scene(orbit, 'orbit', 'Drag to rotate',
        'Set a word on three rotating bands. Drag sideways to spin them or vertically to look through the open ends.',
        'The shader intersects each viewing ray with two cylindrical walls. Both sides read from the same distance field, so editing one word redraws the entire sculpture.'),
    scene(chrome, 'surfaces', 'Drag to tilt the light',
        'Move a light across the letter. Adjust the bevel to see a sharp edge inflate into a rounded surface.',
        'The slope of the distance field gives each pixel a surface normal. That direction determines the bands of reflected light, even in the counters.'),
    scene(wave, 'displays', 'Drag to shift the wave',
        'Run type across a moving poster. Try a single row, then bring back the outlined lines to compare their rhythm.',
        'The shader bends the sampling coordinates before reading the glyphs. Alternate rows use a thin band on either side of zero distance to trace the edge.'),
    scene(particles, 'particles', 'Drag to scatter',
        'Brush through the type to throw the dots out of place. Release and watch them return to their starting positions.',
        'A mask of the original curves seeds the dots. WebGL transform feedback updates their positions and velocities in GPU buffers, then draws them as points.'),
    scene(contours, 'surfaces', 'Drag to shift the rings',
        'Turn an outline into an animated set of contours. Try an S, a 5 and a zero with the same settings.',
        'Pixels at equal distances from the edges share a color. Repeating that measurement draws concentric lines around the strokes and inside the counters.'),
    scene(clock, 'displays', 'Drag to change the time',
        'Watch the local time roll across the screen. Drag to scrub across hours. Reset to return to the current time.',
        'Ten digits fit into one texture. Each column samples its own tile and only the digits that change need to roll. The outlines stay in GPU memory between ticks.'),
    scene(halftone, 'surfaces', 'Drag to offset the plates',
        'Separate two printing plates, then change the screen density. Look at the third color where the dots overlap.',
        'Two rotated dot grids sample the same letter. The shader offsets each plate and combines the inks over the paper.'),
    scene(lens, 'displays', 'Move to inspect',
        'Pause and move the lens over a curved edge. Compare the orange outline with the coverage of each square.',
        'The lens magnifies a low-resolution raster of the distance field. A sample near the outline covers only part of a pixel. Sample size sets the number of pixels across the height of the type.')
];

export function outlineFor(scene, face, text) {
    const shape = scene.id === 'clock' ? clockAtlas(face) : geometry({ face, text });
    if (shape.curves.length > MAX_CURVES) throw new Error('Too many curves. Try fewer letters or another typeface.');
    return shape;
}

export function rgb(hex) {
    return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
}
