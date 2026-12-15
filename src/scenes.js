import { orbit } from './orbit.js';
import { janus } from './janus.js';
import { score } from './score.js';
import { reef } from './reef.js';
import { jacquard } from './jacquard.js';
import { kinegram } from './kinegram.js';
import { lathe } from './lathe.js';
import { gravity } from './gravity.js';
import { mosaic } from './screen.js';
import { chrome, contours, halftone } from './surfaces.js';
import { lens, wave, clock } from './displays.js';
import { particles } from './particles.js';
import { geometry } from './specimens.js';
import { MAX_CURVES } from './shapes.js';

function scene(effect, file, hint, what, how) {
    return { ...effect, file, hint, what, how };
}

export const scenes = [
    scene(janus, 'janus', 'Drag to turn the block',
        'Turn the block a quarter turn. Read one letter from the front and another from the side. Try cutting two short words into the same block in Customize.',
        'Two outlines cut through the block at right angles. The shader traces each viewing ray to the first point inside both cuts. Each face takes its color from the cut that made it.'),
    scene(score, 'score', 'Drag to play',
        'Turn sound on and drag across the strings to play them. Drag up and down to change key. Pause the sweep for a solo.',
        'The shader lights each string as the playhead touches ink. A synthesizer reads the same outline at each string height. Every new stroke plucks a note on a pentatonic scale.'),
    scene(reef, 'reef', 'Drag to seed a bloom',
        'Draw a trail through the ink. Watch the new growth split, meet its neighbors and turn back at the edge of a stroke.',
        'Two chemicals diffuse at different rates in a pair of alternating textures. The outline limits their reaction, and the concentration of one chemical sets the height of the rippling surface.'),
    scene(gravity, 'gravity', 'Drag to steer gravity',
        'Steer a shower of marbles into the gaps between letters. Hold near an edge to pull the balls toward it. Release to let the board rock on its own.',
        'Two small textures trade positions and velocities every step. Each marble tests for contact with its neighbors and bounces off the nearest edge of the letter.'),
    scene(jacquard, 'jacquard', 'Drag to pull the cloth',
        'Pull on the cloth to change the folds. Reduce the thread count until you can see the individual steps of a curve.',
        'The loom samples the letter at every crossing of warp and weft. Where the thread would float over a long run, a diagonal binding pattern catches it.'),
    scene(mosaic, 'screen', 'Hold to magnify',
        'Hold the glass over the rings to read the type. Choose a photo in Customize to print your own image, or change the letters to make a new palette.',
        'The engine measures the ink area of each glyph, subtracting its counters, then sorts the letters from light to heavy. Each cell picks a letter from that scale to match its brightness.'),
    scene(kinegram, 'kinegram', 'Drag to slide the mask',
        'Pause the motion and slide the mask across the card. Open Customize to separate the layers and download matching SVGs.',
        'Alternate stripes come from two different outlines. A mask hides one set of stripes at a time. Slide it by half a pitch to switch words.'),
    scene(lathe, 'lathe', 'Drag to move the pens',
        'Two pens turn in opposite directions as they travel around a letter. Drag across to turn the wheels, or upward to widen the loops. Save their paths for a pen plotter in Customize.',
        'Each contour is measured and divided into equal intervals. The GPU rotates the pens at each interval and connects their tips. Each pen makes a whole number of turns so the paths close.'),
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

export function outlineFor(scene, face, text, other = scene.other) {
    const shape = scene.outline ? scene.outline(face, text) : geometry({ face, text });
    if (shape.curves.length > MAX_CURVES) throw new Error('Too many curves. Try fewer letters or another typeface.');
    if (scene.dual) return { ...shape, other: geometry({ face, text: other }) };
    return shape;
}

export function rgb(hex) {
    return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
}
