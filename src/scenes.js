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
        'Drag the wave across a line of type. Try a single row, then add a second to see the paper and ink trade places.',
        'The shader bends the sampling coordinates before reading the glyphs. Alternate rows use a thin band on either side of zero distance to trace the edge.'),
    scene(particles, 'particles', 'Drag to scatter',
        'Brush through the type to throw the dots out of place. Release and watch them return to their starting positions.',
        'The curves place the first grains. The GPU tracks their speed and position between frames, shifting their color as they leave the edges.'),
    scene(contours, 'surfaces', 'Drag to shift the rings',
        'Turn an outline into an animated set of contours. Try an S, a 5 and a zero with the same settings.',
        'Each colored band follows a contour of the letter. Shifting the center of each successive contour gives the stack its depth.'),
    scene(clock, 'displays', 'Drag to change the time',
        'Watch the local time roll across the screen. Drag to scrub across hours. Reset to return to the current time.',
        'One texture holds all ten figures. Each wheel reads a different tile. The neighboring figures compress as they turn away from the viewer.'),
    scene(halftone, 'surfaces', 'Drag to offset the plates',
        'Separate two printing plates, then change the screen density. Look at the third color where the dots overlap.',
        'One screen sits at 15° and the other at 75°. Drag to move their registration marks apart and see where the inks overlap.'),
    scene(lens, 'displays', 'Move to inspect',
        'Move over the letter to guide the lens. Each dot marks a sample. The orange line follows the original outline.',
        'The distance from the sample to the edge determines the shade of each square. Sample size sets the number of pixels across the height of the type.')
];

export function outlineFor(scene, face, text) {
    const shape = scene.id === 'clock' ? clockAtlas(face) : geometry({ face, text });
    if (shape.curves.length > MAX_CURVES) throw new Error('Too many curves. Try fewer letters or another typeface.');
    return shape;
}

export function rgb(hex) {
    return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
}
