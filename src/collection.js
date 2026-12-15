// Each row is a complete experiment. Related specimens share a shelf in the
// editor. Titles double as readable fragment links, so keep them unique.
const papers = [
    '#bfadff', '#ff976b', '#f5e681', '#aad3ff', '#f7b0cc', '#c8e989', '#ffc299', '#b6d9cf',
    '#3035bd', '#e8dfcf', '#f8afa7', '#262d28', '#d4c6fd', '#c3e8f4', '#fee071', '#934022'
];
const lightInk = { '#3035bd': '#faf1d7', '#262d28': '#e0f797', '#934022': '#ffeabd' };
export const specimens = [];
export const featureNames = {
    onum: 'Oldstyle', lnum: 'Lining', pnum: 'Proportional', tnum: 'Tabular', zero: 'Alternate zero'
};

function shelf(category, rows) {
    const start = specimens.length / 8;
    rows.forEach(([text, from, to, title, note, settings, target = text], i) => {
        const paper = papers[(i * (start ? 5 : 1) + start * 3) % papers.length];
        const id = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
        specimens.push({
            id, category, title, note, paper, ink: lightInk[paper] || '#111111',
            effect: start === 0 ? 'echo' : 'solid',
            source: { id: from, text, settings: settings?.[0] ?? {} },
            target: { id: to, text: target, settings: settings?.[1] ?? {} }
        });
    });
}

export function specimenMasters(item, faces) {
    return [item.source, item.target].map(({ id, text, settings }) =>
        ({ face: faces.get(id), text, settings: { ...settings } }));
}

shelf('Spotlight', [
    ['R', 'kalnia', 'unbounded', 'The leg of R', 'Watch where the leg leaves the bowl. Kalnia lets it sweep along the baseline. Unbounded sends it down a straight diagonal to a flat foot.'],
    ['a', 'fraunces-i', 'unbounded', 'A tilted bowl', 'Follow the white space inside the a as the italic stands upright. At what point does the foot lose its curl?'],
    ['&', 'playfair-i', 'fraunces-i', 'A long exit', 'Watch the long right arm draw inward as the upper loop takes shape.'],
    ['G', 'climatecrisis', 'syne', 'The gap in G', 'Look for the sliver of paper between the upper terminal and the bar. Try opening it with a little negative vertical weight.'],
    ['M', 'grenzegotisch', 'bigshoulders', 'Broken strokes', 'Follow the pen angles in the blackletter M as they straighten into the narrow strokes of Big Shoulders.'],
    ['8', 'bagelfatone', 'unbounded', 'Two counters', 'Compare the two openings of the eight. Which one changes proportion faster?'],
    ['g', 'bodonimoda', 'fraunces-soft', 'The ear of g', 'Keep your eye on the small projection at the top right. Then trace the link between the two bowls.'],
    ['S', 'syne', 'unbounded', 'The spine of S', 'Find the narrowest part of the white channel on each side of the spine. Try adding a little slant.']
]);

shelf('Capitals', [
    ['Q', 'kalnia', 'climatecrisis', 'A tail below', 'The thin curl under Kalnia’s Q becomes a flat wedge. Watch how far the tail reaches beyond the bowl.'],
    ['K', 'bodonimoda', 'unbounded', 'The junction', 'Trace the diagonals back to the stem. Do they meet at the same height?'],
    ['B', 'fraunces-sharp', 'biorhyme', 'Unequal bowls', 'Compare the area of the top and bottom counters. Which bowl extends farther to the right?'],
    ['W', 'bigshoulders', 'syne', 'Four diagonals', 'Count the wedges of white between the strokes as the letter spreads sideways.'],
    ['J', 'literata', 'ojuju', 'The hook', 'Compare the width of the top bar with the reach of the hook below.'],
    ['A', 'bodoni-text', 'grenzegotisch', 'The apex', 'Switch to Outline. Compare Bodoni’s triangular counter with the two narrow openings inside the blackletter A.'],
    ['R', 'playfair-i', 'bigshoulders', 'From curl to cut', 'Ignore the bowl for a moment. Follow the curled right foot until it flattens against the baseline.'],
    ['E', 'biorhyme', 'anybody-wide', 'Three arms', 'Compare the length and thickness of the middle arm with its neighbours.']
]);

shelf('Lowercase', [
    ['g', 'fraunces-i', 'climatecrisis', 'A single storey', 'Follow the white channel below the bowl as the descender curls back underneath it.'],
    ['a', 'kalnia', 'grenzegotisch', 'A second storey', 'Compare the round terminal above the bowl with the angled stroke that takes its place.'],
    ['e', 'literata', 'ojuju', 'The eye of e', 'How much of the letter can the eye occupy before the aperture starts to look pinched?'],
    ['z', 'fraunces-i', 'grenzegotisch', 'A bent diagonal', 'Watch the loose ends of the z settle into corners. Try rounding the corners again with negative tension.'],
    ['ß', 'kalnia', 'fraunces-i', 'Sharp s', 'Follow the left stem below the baseline and watch the small inward curl on the right.'],
    ['s', 'fraunces-sharp', 'fraunces-soft', 'Soft terminals', 'Compare two cuts of Fraunces at the same weight. Look closely at the ends of the s.'],
    ['n', 'fraunces-soft', 'spacemono', 'The shoulder', 'Look inside the arch where it joins the upright. Which cut leaves more daylight in the corner?'],
    ['f', 'playfair-i', 'literata', 'Overhang', 'Trace the crossbar and the hook above it. Which reaches farther past the stem?']
]);

shelf('Ampersands', [
    ['&', 'kalnia', 'bagelfatone', 'A soft knot', 'The small terminal at the right is almost circular in Kalnia. Follow it as the surrounding strokes swell.'],
    ['&', 'literata', 'bodoni-display', 'Hairline crossing', 'Look for the thinnest crossing stroke. Magnify the place where it passes the bowl.'],
    ['&', 'fraunces-sharp', 'fraunces-soft', 'The wonky cut', 'Both shapes come from Fraunces at the same weight and optical size. Watch the joints soften and the top curl change.'],
    ['&', 'anybody-condensed', 'anybody-wide', 'A wider weave', 'What happens to the lower loop when the ampersand gets more horizontal space?'],
    ['&', 'syne', 'unbounded', 'A broad knot', 'Compare how the right arm fits against the expansive lower bowl in these two wide faces.'],
    ['&', 'biorhyme', 'spacemono', 'A fixed measure', 'Compare the space the right arm takes in a slab serif with its place in a monospaced design.'],
    ['&', 'fraunces-i', 'bodonimoda', 'Italic flourish', 'Follow the drop at the lower left of the italic ampersand. Where does the lower loop close as the knot turns upright?'],
    ['&', 'grenzegotisch', 'bigshoulders', 'Blackletter knot', 'Follow one edge of the blackletter form. Notice which changes in pen angle survive in the condensed sans.']
]);

shelf('Numerals', [
    ['4', 'fraunces-i', 'climatecrisis', 'A triangular window', 'Follow the open gap between the diagonal and the upright as it narrows to a slit.'],
    ['8', 'unbounded', 'bodonimoda', 'The waist of eight', 'At the centre, compare the white spaces on either side with the two counters above and below.'],
    ['2', 'kalnia', 'biorhyme', 'The foot of two', 'Look where the curved diagonal becomes a horizontal foot. Try changing horizontal weight alone.'],
    ['3', 'ojuju', 'fraunces-sharp', 'An inward turn', 'Compare the terminals and the small point where the upper and lower curves come together.'],
    ['5', 'literata', 'syne', 'A flat flag', 'Watch the top bar lengthen as the bowl flattens. At what point does the top half become heavier?'],
    ['7', 'bigshoulders', 'unbounded', 'The long descent', 'Watch how the angle of the downstroke changes as the top bar widens.'],
    ['1', 'biorhyme', 'spacemono', 'A foot for one', 'Compare the top flag and the base. Which part helps distinguish this figure from a capital I?'],
    ['69', 'bodoni-text', 'fraunces-soft', 'Rotational cousins', 'Compare the two bowls and their terminals. Would a rotated six make a convincing nine?']
]);

shelf('Punctuation', [
    ['*', 'kalnia', 'grenzegotisch', 'Six petals', 'Watch the six rounded drops take on flat ends. At the midpoint, inspect the gaps around the centre.'],
    ['¿', 'syne', 'bagelfatone', 'Question from below', 'Watch Syne’s rectangular dot and flat hook turn into a pair of rounded ends.'],
    ['¶', 'fraunces-i', 'fraunces-sharp', 'The pilcrow', 'Compare the negative space between the two stems with the width of the filled bowl.'],
    ['\u00a7', 'bodonimoda', 'unbounded', 'A double bend', 'Follow the middle loop and watch how the two open ends balance it.'],
    ['“”', 'fraunces-i', 'spacemono', 'Opening and closing', 'Follow the tails of the quotation marks as the curves straighten. How much space separates the opening pair from the closing pair?'],
    ['?!', 'bigshoulders', 'anybody-wide', 'Shared dots', 'Do the two dots have the same shape? Follow the interval between each dot and the mark above it.'],
    ['{}', 'spacemono', 'literata', 'Opposing braces', 'Follow the pinched centres and inspect how the strokes return to the top and bottom.'],
    ['…', 'bagelfatone', 'syne', 'Three beats', 'Watch the spaces between the three dots as circles turn into blocks.']
]);

shelf('Signs & currency', [
    ['@', 'fraunces-i', 'syne', 'The enclosing stroke', 'Compare the a with the shape of its enclosure as the entire sign stretches sideways.'],
    ['£', 'fraunces-i', 'syne', 'The pound stroke', 'The curling base turns into a shelf. Watch the crossbar as the upper loop settles.'],
    ['$', 'syne', 'grenzegotisch', 'A bar through S', 'Inspect the short projecting strokes above and below. How far do they reach beyond the S?'],
    ['€', 'literata', 'biorhyme', 'Parallel bars', 'Follow the space between the two bars and compare their reach through the curve.'],
    ['¥', 'anybody-condensed', 'anybody-wide', 'A fork and two bars', 'Compare the width of the fork with the length of each horizontal stroke.'],
    ['%', 'unbounded', 'kalnia', 'A diagonal divide', 'Do the two counters share the same tilt as the slash? Try a little extra slant.'],
    ['#', 'spacemono', 'ojuju', 'A small grid', 'Inspect the central opening. How does the balance of horizontal and vertical strokes change it?'],
    ['©', 'bigshoulders', 'bodoni-text', 'Inside the circle', 'Compare the thickness of the enclosure with the C inside it. Watch the gap between them.']
]);

shelf('Accents & letters', [
    ['ñ', 'fraunces-i', 'syne', 'The wave above', 'Watch the tilde stretch with the n. Compare the clearance above the shoulder at both ends.'],
    ['Ø', 'playfair-i', 'bagelfatone', 'The diagonal slash', 'The fine line crossing the oval becomes a rounded bar. Follow the two ends outside the bowl.'],
    ['Å', 'biorhyme', 'literata', 'The ring above', 'Compare the size and weight of the ring with the triangular counter below.'],
    ['ç', 'bodonimoda', 'unbounded', 'A low hook', 'Follow the cedilla under the bowl. How closely does it sit against the lower curve?'],
    ['ö', 'fraunces-sharp', 'fraunces-soft', 'Two dots above', 'Look at the spacing and shape of the dots as the edges of the o soften.'],
    ['Ł', 'literata', 'bigshoulders', 'A crossing stroke', 'Watch the angle and reach of the stroke through the upright. Where does it meet the stem?'],
    ['Œ', 'kalnia', 'bodoni-text', 'A shared stem', 'Inspect how the bowl and the three arms share space in the centre of the letter.'],
    ['é', 'playfair-i', 'anybody-wide', 'An acute angle', 'Follow the accent as the italic stands upright. Is it centred over the ink or the counter?']
]);

// Keep each setting explicit so the same masters drive previews, proofs,
// the editor and exports. Feature comparisons use a single measured scale.
function compare(text, face, title, note, settings) {
    return [text, face, face, title, note, settings];
}
const kern = (text, face, title, note) => compare(text, face, title, note,
    [{ kerning: false }, { kerning: true }]);
const liga = (text, face, title, note) => compare(text, face, title, note,
    [{ ligatures: false }, { ligatures: true }]);
const figures = (text, face, title, note, before, after) => compare(text, face, title, note,
    [{ feature: before }, { feature: after }]);

shelf('Kerning', [
    kern('AV', 'kalnia', 'Two diagonals', 'Kalnia closes this gap by 182 thousandths of an em. Compare the space between the letters with the white triangle inside the A.'),
    kern('To', 'bagelfatone', 'Under the canopy', 'The o tucks under the T. How close can the letters get before the rounded ends seem to touch?'),
    kern('WA', 'bodoni-display', 'A white wedge', 'Bodoni Moda Display takes 196 thousandths of an em out of this pair. Inspect the hairlines near the baseline.'),
    kern('Yo', 'unbounded', 'The fork of Y', 'Look at the triangular patch above the o. Compare its area with the counter in the o.'),
    kern('LY', 'climatecrisis', 'Interlocking capitals', 'The foot of the L and the arm of the Y fit into opposite corners. Watch the open space between them shrink.'),
    kern('LT', 'anybody-wide', 'Extended arms', 'The top of the T reaches over the L. Compare their separation at the cap line and at the baseline.'),
    kern('VA', 'literata', 'A pair in text', 'Look between the facing diagonals, then step back. Where does the pair start to read as a unit?'),
    kern('ry', 'grenzegotisch', 'Making room', 'This kern adds space. Watch the end of the r pull away from the first stroke of the y.')
]);

shelf('Ligatures', [
    liga('ffi', 'syne', 'One crossbar', 'Follow the white gaps along the crossbar as three separate letters become a single glyph.'),
    liga('Ti', 'playfair-i', 'A borrowed dot', 'Look at the dot of the i beside the sweeping arm of the T. The ligature gives them a shared ending.'),
    liga('tt', 'unbounded', 'Twin ascenders', 'Follow the inside ends of both crossbars as they join across the gap.'),
    liga('ffi', 'fraunces-i', 'Two hooks and a dot', 'The heads of the two italic f forms compete with the dot. Look for the small changes that give each one room.'),
    liga('ffi', 'bodoni-display', 'Three hairlines', 'Magnify the tops of the three uprights. Look at how the f terminals and the dot are reassigned in the ligature.'),
    liga('Th', 'literata', 'A sheltered stem', 'Follow the top bar of the T as it joins the taller stem of the h. Compare the interval between the stems.'),
    liga('ffl', 'literata', 'The last ascender', 'Look above the crossbar. Follow the two hooks towards the tall stroke at the right.'),
    liga('fi', 'kalnia', 'A missing dot', 'Track the dot as it gives way to the end of the f. Compare the width of the pair before and after.')
]);

shelf('Figure styles', [
    figures('1973', 'literata', 'A date in text', 'Compare the tops and bottoms of the lining figures with the varied heights of the oldstyle set.', 'lnum', 'onum'),
    figures('2025', 'bodoni-display', 'A descending five', 'Follow the foot of the 5 below the row of shorter oldstyle figures. Check how much space the date occupies.', 'lnum', 'onum'),
    figures('3459', 'bodoni-text', 'Below the line', 'Use the lining figures as a reference. Which oldstyle digits drop below the baseline?', 'lnum', 'onum'),
    figures('171', 'literata', 'A column of ones', 'Tabular figures reserve equal widths. Look at the extra room on either side of the narrow ones.', 'pnum', 'tnum'),
    figures('171', 'anybody-condensed', 'Narrow columns', 'Watch the distance between the two ones. How much does the seven change when the advances become equal?', 'pnum', 'tnum'),
    figures('0', 'biorhyme', 'The dotted zero', 'A black dot grows in the counter. Compare the dot with the thickness of the outer stroke.', '', 'zero'),
    figures('0', 'anybody-wide', 'A bar across zero', 'The wide zero gains a horizontal bar. Watch the white space divide into two openings.', '', 'zero'),
    figures('0', 'anybody-condensed', 'A narrow zero', 'Look at how the alternate mark fits inside the much narrower counter of the condensed cut.', '', 'zero')
]);

const optical = (text, title, note) => [text, 'bodoni-text', 'bodoni-display', title, note];
shelf('Optical size', [
    optical('H', 'Across the H', 'Both cuts have weight 750. Watch the crossbar and serifs change between the 6 and 96 optical sizes.'),
    optical('O', 'The thinnest stroke', 'Magnify the very top of the O. Compare the hairline there with the heavy strokes at either side.'),
    optical('e', 'A text aperture', 'Follow the horizontal bar across the eye. Check the gap at the right as the display cut takes over.'),
    optical('a', 'The ball terminal', 'Compare the ball with the counter below it. Do both change size at the same rate?'),
    optical('nn', 'Two arches', 'Compare the white inside the arches with the space between them as the optical size grows.'),
    optical('B', 'Joining the bowls', 'Zoom in on the middle joint of the B. Look at how much ink connects the two bowls.'),
    optical('12', 'Fine figures', 'Follow the serifs at the base of the one and the thin diagonal in the two.'),
    optical('Ag', 'Two scales of type', 'Compare the height of the lowercase bowl with the capital. Look for changes in the gap between A and g.')
]);

const width = (text, title, note) => [text, 'anybody-condensed', 'anybody-wide', title, note];
shelf('Width & spacing', [
    width('OH', 'Round and square', 'These cuts share a weight of 650. Compare the curve of the O with the straight sides of the H as width changes.'),
    width('nn', 'Even rhythm', 'Compare the two interior arches with the gap between them. Where do the three spaces feel most even?'),
    width('M', 'A wider vertex', 'Watch the depth of the central V as the outside stems move apart.'),
    width('oo', 'Touching curves', 'Examine the narrow channel between two curved sides. Compare it with the white spaces inside.'),
    width('B8', 'Stacked counters', 'Compare the upper and lower counters of a capital and a figure across the same two widths.'),
    compare('HHOH', 'literata', 'A spacing control', 'Tracking adds the same amount between every pair. Compare two straight sides with the round side of the O.', [{ tracking: -30 }, { tracking: 110 }]),
    compare('noon', 'fraunces-sharp', 'Three intervals', 'Follow the rhythm of the stems and curves. Stop when the outer gaps feel as open as the middle gap.', [{ tracking: -25 }, { tracking: 125 }]),
    compare('TYPE', 'spacemono', 'Spaced capitals', 'In a monospaced face every glyph occupies the same advance. Compare the visual gaps around the T and the P as tracking increases.', [{ tracking: 0 }, { tracking: 200 }])
]);

shelf('Stroke contrast', [
    ['O', 'bodoni-display', 'ojuju', 'Reversing the stress', 'Follow the heavy sides of the O as the weight moves to the top and bottom. Stop when the strokes look equally thick.'],
    ['H', 'ojuju', 'bodoni-text', 'Bar versus stem', 'Look at the crossbar first. When does it stop looking heavier than the uprights?'],
    ['C', 'bodonimoda', 'ojuju', 'The open curve', 'Compare the thickest part of the outside curve with the two terminals on the right.'],
    ['h', 'fraunces-sharp', 'fraunces-soft', 'A leaning stem', 'Fraunces changes both softness and its WONK setting here. Follow the long ascender as the shoulder rounds.'],
    ['m', 'fraunces-sharp', 'fraunces-soft', 'Two shoulders', 'Follow the dark joins at the tops of the three stems. Compare the angles of the two arches.'],
    ['E', 'bodoni-display', 'ojuju', 'Horizontal emphasis', 'Watch the arms gain weight as the stem thins. Which arm carries the most ink at the end?'],
    ['U', 'biorhyme', 'ojuju', 'The bottom turn', 'Follow the outside of the U around the bottom. Compare the weight of the curve with the straight sides.'],
    ['o', 'literata', 'ojuju', 'The inner oval', 'Concentrate on the counter alone. How does its shape reveal the direction of the thick strokes?']
]);

shelf('Lookalikes', [
    ['q', 'fraunces-i', 'kalnia', 'Letter or number', 'The descender of the q turns into the tail of a nine. At what point do you start to read a digit?', null, '9'],
    ['A', 'bagelfatone', 'playfair-i', 'A change of case', 'The triangular opening in the capital rounds into the counter of an italic lowercase a. Watch the right stem.', null, 'a'],
    ['I', 'spacemono', 'biorhyme', 'Capital I or ell', 'Compare the short horizontal strokes at the top and bottom. Which ones identify the lowercase form?', null, 'l'],
    ['0', 'bigshoulders', 'literata', 'Zero or O', 'Without a dot or slash, can width and contrast alone distinguish these shapes?', null, 'O'],
    ['B', 'unbounded', 'bodonimoda', 'From B to eight', 'Watch the shallow notch on the left deepen into the waist of an eight. Use the two counters to judge the moment of change.', null, '8'],
    ['b', 'fraunces-soft', 'literata', 'A curling ascender', 'Trace the tall stroke as it bends over the bowl and the b starts to read as a six.', null, '6'],
    compare('rn', 'literata', 'A false m', 'Close the space between the r and n until you start to see an m. Try it again with the artwork zoomed out.', [{ tracking: 90 }, { tracking: -105 }]),
    ['5', 'anybody-condensed', 'unbounded', 'From five to S', 'Follow the square turn under the top stroke until the corner softens into a curve.', null, 'S']
]);

shelf('Proof words', [
    ['Hand', 'bodoni-text', 'literata', 'Cap and ascender', 'Compare the top of the d with the H. Then compare the white inside the a and d.'],
    ['minim', 'fraunces-sharp', 'fraunces-soft', 'A row of minims', 'Let the word blur a little. Look for a clump of dark strokes or a sudden gap in the repeated arches.'],
    ['HOOH', 'anybody-condensed', 'anybody-wide', 'A balanced line', 'Use the two straight outer stems as reference points. Watch the spacing on either side of the pair of O forms.'],
    ['AVAL', 'literata', 'bodoni-text', 'Nested diagonals', 'Compare the white spaces on either side of the V. Look for changes where the final L breaks the pattern.'],
    ['Jazz', 'fraunces-soft', 'fraunces-sharp', 'Repeated endings', 'Compare the negative space between the two diagonals with the white space after the a.'],
    ['TYPE', 'bigshoulders', 'anybody-condensed', 'Poster capitals', 'Compare the narrow vertical gaps around the Y with the straight interval between the P and E.'],
    ['0123', 'literata', 'spacemono', 'Figures in a row', 'Use the zero as a reference. Compare the white space around the one as the figures settle into equal advances.'],
    ['proof', 'bodoni-text', 'literata', 'Twice round', 'Compare the opening inside the p with the two o forms. Look at the interval where the last o meets the f.']
]);
