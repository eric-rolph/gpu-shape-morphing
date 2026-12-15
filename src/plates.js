// A plate pairs a specific setting with an observation about its drawing.
// The first in each series takes its settings from the live shader defaults.
function plate(id, study, note, font, text, ink, paper, params, other) {
    return { id, study, note, font, text, ink, paper, params, other };
}

const series = {
    janus: [
        plate('alphabet', 'the-apex',
            'Find the triangular counter in A. Turn the block a quarter turn and trace the two tunnels that make the bowls of B.'),
        plate('eight-and', 'two-counters',
            'Look through the holes in the eight. Both cut across the loops of an ampersand running from front to back.',
            'bagelfatone', '8', '#fb8eff', '#240f52', [0, -29, 31], '&'),
        plate('verdict', 'poster-capitals',
            'Read NO head on, then turn it until it says YES. The diagonal of the N becomes a row of ramps through three narrow capitals.',
            'bigshoulders', 'NO', '#e3fd4d', '#073535', [0, 13, 48], 'YES'),
        plate('serpentine', 'the-leg-of-r',
            'Watch the foot of the R slip under the spine of the S. Where the two curves meet, the cut twists in two directions at once.',
            'biorhyme', 'R', '#fc8d87', '#ffdf77', [0, 20, 36], 'S')
    ],
    score: [
        plate('glissando', 'the-spine-of-s',
            'Sweep slowly around the first bend of the S. Each string catches the curve a fraction later than its neighbor.'),
        plate('arpeggio', 'italic-flourish',
            'Follow the long arm of the ampersand from left to right. It climbs the scale one string at a time.',
            'fraunces-i', '&', '#dfff3b', '#111531', [16, 5, 85]),
        plate('refrain', 'an-inward-turn',
            'The first 3 plays a short phrase. Its twin repeats it. Drag backwards to hear the answer in reverse.',
            'ojuju', '33', '#5710a3', '#fffbd5', [10, 7, 52]),
        plate('metre', 'a-row-of-minims',
            'Each upright in minim plays a chord. Listen for the high notes the two dots add to the rhythm.',
            'anybody-condensed', 'minim', '#50cfff', '#11042e', [8, 4, 35])
    ],
    reef: [
        plate('soft-knot', 'a-soft-knot',
            'Draw a loop inside the round terminal at the right. Compare the paths that form there with the ones that squeeze through the crossing.'),
        plate('lower-loop', 'a-single-storey',
            'Follow the long channel under the bowl of the g. Drag a line through the stroke below it and watch the pattern turn the corner.',
            'climatecrisis', 'g', '#d3ff2a', '#0a2d28', [50, 65, 48]),
        plate('cousins', 'rotational-cousins',
            'Try to send a bloom from the bowl to the terminal of the six. Watch where the connecting stroke narrows to a hairline.',
            'kalnia', '69', '#ffaaff', '#231060', [81, 96, 74]),
        plate('twins', 'reversing-the-stress',
            'Compare the two o forms. The broad tops and bottoms have room for branching, while the narrow sides funnel the growth into a single line.',
            'ojuju', 'oo', '#8e23a1', '#ffd5a0', [55, 65, 41])
    ],
    gravity: [
        plate('pinball', 'four-diagonals',
            'Roll a marble down each of the four diagonals. The two valleys of the W collect the balls that clear the outer tips.'),
        plate('looping', 'a-soft-knot',
            'A marble inside the upper loop stays there even when the board turns upside down. Try steering the others around the long tail.',
            'kalnia', '&', '#ff5931', '#4f1c36', [86, 65, 78]),
        plate('scoop', 'an-inward-turn',
            'Aim a marble into the open side of the three. The two terminals turn inward like the lips of a scoop.',
            'ojuju', '3', '#9bf9da', '#036457', [54, 71, 94]),
        plate('gridlock', 'a-small-grid',
            'Follow the four bars past the central opening. See how many marbles will fit between the parallel strokes.',
            'spacemono', '#', '#332567', '#ff9ac4', [108, 48, 73])
    ],
    mosaic: [
        plate('saturn', 'broken-strokes',
            'The M and the L take the same space in Space Mono. Find them at opposite ends of the tonal scale.'),
        plate('ephemeris', 'a-foot-for-one',
            'Look for the figure one in the shadows. Its foot gives it just enough weight to show up on the dark side.',
            'biorhyme', '12345678', '#fe75cd', '#120529', [45, 126, -18]),
        plate('crater', 'a-tail-below',
            'Find a patch of Q forms. Even at this size their tails give the surface a grain that runs down and to the right.',
            'bagelfatone', 'ABCDGQRT', '#802ead', '#ffd6d7', [36, 122, 7]),
        plate('asteroid', 'the-enclosing-stroke',
            'A tiny at sign carries more ink than any of its neighbors. Look for a cluster on the bright side of the planet.',
            'unbounded', '?!&*#%$@', '#6affcb', '#021d32', [67, 103, 33])
    ],
    jacquard: [
        plate('monogram', 'broken-strokes',
            'Start at the pointed foot of the R. Count how many steps the loom gives the diagonal, then halve the thread count.'),
        plate('swatch', 'a-broad-knot',
            'Trace the paths of the two threads where the ampersand crosses itself. Watch them trade places at the edge of the loop.',
            'kalnia', '&', '#ccfb6a', '#2638a1', [61, 84, 2]),
        plate('selvage', 'four-diagonals',
            'Follow the sharp vertices of the W from one fold to the next. At what point does the light make a fine diagonal disappear?',
            'playfair-i', 'W', '#fff4cb', '#0a5142', [105, 72, 1]),
        plate('damask', 'six-petals',
            'Look for the gaps between the petals. Reduce the number of threads until the tips start touching.',
            'fraunces-soft', '*', '#571648', '#ff9555', [46, 51, 3])
    ],
    kinegram: [
        plate('hours', 'narrow-columns',
            'Slide the mask just far enough to exchange OPEN for SHUT. At the midpoint you can see how little space the narrow capitals need.'),
        plate('question', 'question-from-below',
            'The dot holds its place beneath a hook or a stem. Lower the mask opacity to see how the two pieces interlock.',
            'unbounded', '?', '#4c0a74', '#ffc3d9', [20, 0, 100], '!'),
        plate('two-sided', 'from-b-to-eight',
            'Watch the straight stem dissolve into the side of the eight. Both counters stay open through the change.',
            'biorhyme', 'B', '#005a43', '#f0ff8a', [30, 60, 100], '8'),
        plate('direction', 'the-fork-of-y',
            'Catch the Y in DAY as it gives way to the T in NIGHT. The change in the number of letters alters the height of the line.',
            'anybody-wide', 'DAY', '#222222', '#fff9de', [45, 20, 100], 'NIGHT')
    ],
    lathe: [
        plate('banknote', 'the-waist-of-eight',
            'Follow the pen around the narrow waist of the eight. Count the places where the lines around the two bowls cross.'),
        plate('finial', 'the-ball-terminal',
            'Look at the rosette that gathers at the terminal of the f. Shorten the pen throw to separate the fine strokes.',
            'playfair-i', 'f', '#ffa08a', '#280c48', [55, 40, 7]),
        plate('seal', 'inside-the-circle',
            'The pen traces a letter and two concentric rings. Follow the gap around the C as the inner and outer loops turn against one another.',
            'unbounded', '©', '#a6ff57', '#051c1a', [37, 32, 12]),
        plate('waltz', 'a-double-bend',
            'The pen changes direction at every turn of the section sign. Look for the small diamond where two sets of loops meet.',
            'literata', '§', '#3700bc', '#ffaece', [22, 71, 3])
    ],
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
        other: item.other ?? scene.other,
        ink: item.ink ?? scene.ink,
        paper: item.paper ?? scene.paper,
        params: item.params ?? scene.controls.map(control => control.value),
        poster: `./src/previews/${scene.id}${index ? '-' + item.id : ''}.webp`
    }));
}
