// A plate pairs a specific setting with an observation about its drawing.
// The first in each series takes its settings from the live shader defaults.
function plate(id, study, note, font, text, ink, paper, params) {
    return { id, study, note, font, text, ink, paper, params };
}

const series = {
    orbit: [
        plate('rondo', 'the-leg-of-r',
            'Follow the leg of the R around the bend. Its hairline joint nearly disappears while the broad foot is still in view.'),
        plate('type', 'poster-capitals',
            'The open space under the Y grows and shrinks with the turn. Compare it with the much smaller space inside the P.',
            'unbounded', 'TYPE', '#e1ff77', '#043835', [-16, 23, -44]),
        plate('minim', 'a-row-of-minims',
            'Count the downstrokes in minim. The two dots help you find your place when one word runs into the next.',
            'grenzegotisch', 'minim', '#ffc4ec', '#841333', [21, 10, 29]),
        plate('hooh', 'a-balanced-line',
            'Watch a round edge and a straight one go over the horizon together. Read the word on the back wall through the openings in front.',
            'anybody-wide', 'HOOH', '#2f208e', '#ffac62', [-6, 36, 24])
    ],
    chrome: [
        plate('bowl', 'under-the-canopy',
            'Move the light along the inside edge of the a. The small counter catches a complete ring of reflections, even at a shallow bevel.'),
        plate('pilcrow', 'the-pilcrow',
            'Slide the reflection from the swollen bowl of the paragraph mark to the narrow white slot between its stems.',
            'syne', '¶', '#ffbb62', '#452578', [41, 20, 63]),
        plate('oe', 'a-shared-stem',
            'Trace the joint in the middle of œ. One stroke closes the o and opens into the bar of the e.',
            'fraunces-soft', 'œ', '#8efff5', '#123235', [84, 43, 72]),
        plate('facets', 'broken-strokes',
            'The changing pen angles of this blackletter M break a continuous strip of light into a series of little mirrors.',
            'grenzegotisch', 'M', '#ffb5e2', '#ff491a', [29, 12, 48])
    ],
    wave: [
        plate('onda', 'a-tilted-bowl',
            'Keep an eye on the O. At the crest of the wave, compare the angle of its counter with the rising stroke of the d.'),
        plate('minimum', 'a-row-of-minims',
            'Run your eye along the row of arches in minimum. The dots mark off the two narrow i stems like beats in a piece of music.',
            'anybody-condensed', 'minimum', '#ffc1eb', '#5c1ec1', [5, 53, -4]),
        plate('eclat', 'an-acute-angle',
            'The acute accent on É reaches above the capitals. See how much space it needs between lines as the wave steepens.',
            'bodonimoda', 'ÉCLAT', '#8a1a0e', '#ffc344', [3, 65, 0]),
        plate('tide', 'a-borrowed-dot',
            'Follow the arm of the T to its tip. In this ligature, the terminal does double duty as the dot of the i.',
            'playfair-i', 'Tide', '#c6ffff', '#121076', [2, 92, 3])
    ],
    particles: [
        plate('nuit', 'broken-strokes',
            'Brush across the capital N. As the grains settle, trace the narrow strip of night sky that separates its two heavy strokes.'),
        plate('jazz', 'repeated-endings',
            'Look for the matching diagonals in the two z forms. The outlines repeat exactly, but each cloud of particles takes its own path.',
            'fraunces-soft', 'Jazz', '#ff916b', '#26081c', [74, 48, 51]),
        plate('eclipse', 'the-thinnest-stroke',
            'At the top and bottom of the O, a hairline is all that separates the counter from the space outside. Sweep across it with the smallest brush.',
            'bodoni-display', 'O', '#bfacff', '#0e1331', [70, 23, 13]),
        plate('flux', 'two-hooks-and-a-dot',
            'Brush through the foot of the l, then across the x. Which curve gives away the slant of this italic as the letters reassemble?',
            'fraunces-i', 'Flux', '#fff0a0', '#281544', [66, 40, 63])
    ],
    contours: [
        plate('five', 'a-flat-flag',
            'Start at the open right side of the 5. Find the first contour that bridges the gap between the flag and the bowl.'),
        plate('asterisk', 'six-petals',
            'Count the six tips of the asterisk. The deep notches between them become shallower with each new contour.',
            'kalnia', '*', '#f6ff9f', '#113469', [8, 32, 57]),
        plate('spine', 'the-spine-of-s',
            'Two narrow channels cut into the mass of this S from opposite sides. Watch the contours pinch together at their ends.',
            'climatecrisis', 'S', '#ffbcdd', '#620730', [5, 19, 70]),
        plate('enclosure', 'the-enclosing-stroke',
            'Start at the a inside the at sign and follow a contour out to the enclosing stroke. Where does the gap between them vanish?',
            'anybody-condensed', '@', '#fdffed', '#035044', [4, 17, 38])
    ],
    clock: [
        plate('poster', 'zero-or-o',
            'The straight sides of these narrow figures hold the columns together. Scrub the hours to compare the zero with the open curves of the three.'),
        plate('hairlines', 'fine-figures',
            'Pause on a two. Compare its hairline diagonal with the solid weight of the foot, then roll to the next figure.',
            'bodoni-display', '0123456789', '#fff0bb', '#891132', [940, 62, 0]),
        plate('terminal', 'figures-in-a-row',
            'Each digit has the same advance in Space Mono. Look at the gaps around the one as it rolls between the zero and the two.',
            'spacemono', '0123456789', '#99ff7e', '#131c27', [240, 26, 0]),
        plate('stress', 'reversing-the-stress',
            'In Ojuju, much of the weight sits across the tops and bottoms of the figures. Follow the dark bars as the digits change.',
            'ojuju', '0123456789', '#352484', '#ffadcd', [770, 82, 0])
    ],
    halftone: [
        plate('knot', 'the-wonky-cut',
            'Pull the two inks apart at the crossing of the ampersand. The narrowest strokes separate into two colors while the bowls still overlap.'),
        plate('ring', 'the-ring-above',
            'Drag the plates straight up. Compare the moment the small ring fills in with the change in the triangular counter below it.',
            'biorhyme', 'Å', '#155739', '#fff5b0', [35, 64, 52]),
        plate('slash', 'the-diagonal-slash',
            'Drag in the direction of the slash in Ø, then across it. Notice how far the bowls can drift before the hairline splits in two.',
            'playfair-i', 'Ø', '#5226b2', '#efc9f6', [66, 25, 74]),
        plate('crossbar', 'one-crossbar',
            'One continuous crossbar ties three letters into a single glyph. Follow the edges of the bar where the two screens cross.',
            'syne', 'ffi', '#092569', '#a4e9ff', [42, 37, 60])
    ],
    lens: [
        plate('ear', 'the-ear-of-g',
            'Move the lens from the pointed ear of the g to the link between its bowls. Look for the thinnest place the pixel grid can still hold.'),
        plate('hooks', 'the-last-ascender',
            'The second f curls over the i and lends it a dot. Move the lens down to the crossbar that joins all three letters.',
            'literata', 'ffi', '#fefdeb', '#034956', [3, 22, 51]),
        plate('tail', 'a-tail-below',
            'Trace the tail where it leaves the bowl of Q. Reduce the sample size until a single pixel has to carry the join.',
            'bodoni-text', 'Q', '#3f1115', '#ffbc68', [4, 35, 54]),
        plate('vertex', 'four-diagonals',
            'Pass the lens over a sharp change in pen angle. See how many different shades are needed to draw the corner of this W.',
            'grenzegotisch', 'W', '#c5ff95', '#292d19', [2.25, 18, 48])
    ]
};

export function platesFor(scene) {
    return series[scene.id].map((item, index) => ({
        ...item,
        font: item.font ?? scene.font,
        text: item.text ?? scene.text,
        ink: item.ink ?? scene.ink,
        paper: item.paper ?? scene.paper,
        params: item.params ?? scene.controls.map(control => control.value),
        poster: `./src/previews/${scene.id}${index ? '-' + item.id : ''}.webp`
    }));
}
