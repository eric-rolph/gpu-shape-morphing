# GPU Font Engine

Letters you can turn, play as music and weave into cloth in your browser. There are 16 type experiments with four variations each, a tool for morphing one typeface into another, and a builder that turns a font into a texture for your own graphics project.

[![Deploy to Pages](https://github.com/eric-rolph/gpu-shape-morphing/actions/workflows/pages.yml/badge.svg)](https://github.com/eric-rolph/gpu-shape-morphing/actions/workflows/pages.yml)
[![GitHub Pages](https://img.shields.io/badge/Open-GitHub%20Pages-BCADFF)](https://eric-rolph.github.io/gpu-shape-morphing/)
[![License: MIT](https://img.shields.io/badge/Code-MIT-34d399)](LICENSE)

[![The playground showing Janus: one sculpture carved from an A and a B in Unbounded ExtraBold, with more experiments in a row below](demo.png)](https://eric-rolph.github.io/gpu-shape-morphing/)

**[Open the playground](https://eric-rolph.github.io/gpu-shape-morphing/)** · [All 64 prints](https://eric-rolph.github.io/gpu-shape-morphing/?view=prints) · [TypeMorph](https://eric-rolph.github.io/gpu-shape-morphing/?view=type) · [128 type studies](https://eric-rolph.github.io/gpu-shape-morphing/?view=type#library)

There is nothing to install. The effects need a browser with WebGL 2. Fonts and photos stay on your device. The public site loads Cloudflare Web Analytics; a [local copy](#run-it-locally) does not.

## Try these first

1. Turn [NO into YES](https://eric-rolph.github.io/gpu-shape-morphing/?demo=janus&plate=verdict) by dragging the block.
2. Play [a row of minims](https://eric-rolph.github.io/gpu-shape-morphing/?demo=score&plate=metre). Turn the sound on first.
3. Grow [a garden in a lowercase g](https://eric-rolph.github.io/gpu-shape-morphing/?demo=reef&plate=lower-loop) by drawing through the ink.

The playground starts paused when your system asks for reduced motion. Without WebGL 2 it shows still previews and links to the Canvas 2D editor.

## The 16 experiments

| Experiment | Try it |
| --- | --- |
| <a href="https://eric-rolph.github.io/gpu-shape-morphing/?demo=janus"><img src="src/previews/janus.webp" width="180" alt="A block that reads A from one side and B from the other"></a><br>**[Janus](https://eric-rolph.github.io/gpu-shape-morphing/?demo=janus)** | Turn the block a quarter turn. Set two words in Customize. |
| <a href="https://eric-rolph.github.io/gpu-shape-morphing/?demo=score"><img src="src/previews/score.webp" width="180" alt="The letter S sliced into glowing horizontal strings"></a><br>**[Type harp](https://eric-rolph.github.io/gpu-shape-morphing/?demo=score)** | Enable sound. Pause the sweep to play solo, then drag up to transpose. |
| <a href="https://eric-rolph.github.io/gpu-shape-morphing/?demo=reef"><img src="src/previews/reef.webp" width="180" alt="An ampersand filled with branching gold and purple ink"></a><br>**[Living ink](https://eric-rolph.github.io/gpu-shape-morphing/?demo=reef)** | Draw a line through the ink and watch it branch. |
| <a href="https://eric-rolph.github.io/gpu-shape-morphing/?demo=gravity"><img src="src/previews/gravity.webp" width="180" alt="Marbles falling around a yellow W"></a><br>**[Gravity](https://eric-rolph.github.io/gpu-shape-morphing/?demo=gravity)** | Steer marbles into the valleys of a W. |
| <a href="https://eric-rolph.github.io/gpu-shape-morphing/?demo=jacquard"><img src="src/previews/jacquard.webp" width="180" alt="A letter R woven into red and gold cloth"></a><br>**[Jacquard](https://eric-rolph.github.io/gpu-shape-morphing/?demo=jacquard)** | Pull the fabric and change the thread count. |
| <a href="https://eric-rolph.github.io/gpu-shape-morphing/?demo=mosaic"><img src="src/previews/mosaic.webp" width="180" alt="A ringed planet drawn with small letters"></a><br>**[Type screen](https://eric-rolph.github.io/gpu-shape-morphing/?demo=mosaic)** | Hold to magnify the rings. In Customize, choose a local photo and up to eight characters. |
| <a href="https://eric-rolph.github.io/gpu-shape-morphing/?demo=kinegram"><img src="src/previews/kinegram.webp" width="180" alt="The word OPEN seen through diagonal stripes"></a><br>**[Kinegram](https://eric-rolph.github.io/gpu-shape-morphing/?demo=kinegram)** | Slide a striped mask across two interlaced words. |
| <a href="https://eric-rolph.github.io/gpu-shape-morphing/?demo=lathe"><img src="src/previews/lathe.webp" width="180" alt="A figure 8 drawn with fine looping lines"></a><br>**[Rose engine](https://eric-rolph.github.io/gpu-shape-morphing/?demo=lathe)** | Drag up to widen the loops, then sideways to turn the wheels. |
| <a href="https://eric-rolph.github.io/gpu-shape-morphing/?demo=orbit"><img src="src/previews/orbit.webp" width="180" alt="The word Rondo wrapped around spinning rings"></a><br>**[Type orbit](https://eric-rolph.github.io/gpu-shape-morphing/?demo=orbit)** | Spin the lettering sideways or drag down to look into the rings. |
| <a href="https://eric-rolph.github.io/gpu-shape-morphing/?demo=chrome"><img src="src/previews/chrome.webp" width="180" alt="A lowercase a in liquid chrome on pink"></a><br>**[Liquid chrome](https://eric-rolph.github.io/gpu-shape-morphing/?demo=chrome)** | Tilt the light and change the bevel. |
| <a href="https://eric-rolph.github.io/gpu-shape-morphing/?demo=wave"><img src="src/previews/wave.webp" width="180" alt="Rows of the word Onda bent into a wave"></a><br>**[Wave press](https://eric-rolph.github.io/gpu-shape-morphing/?demo=wave)** | Change the number of lines in a moving poster. |
| <a href="https://eric-rolph.github.io/gpu-shape-morphing/?demo=particles"><img src="src/previews/particles.webp" width="180" alt="The word Nuit made of blue and pink particles"></a><br>**[Particle field](https://eric-rolph.github.io/gpu-shape-morphing/?demo=particles)** | Brush across the type, release and watch it reassemble. |
| <a href="https://eric-rolph.github.io/gpu-shape-morphing/?demo=contours"><img src="src/previews/contours.webp" width="180" alt="A figure 5 surrounded by nested colored outlines"></a><br>**[Contour map](https://eric-rolph.github.io/gpu-shape-morphing/?demo=contours)** | Pull the rings around a letter or a number. |
| <a href="https://eric-rolph.github.io/gpu-shape-morphing/?demo=clock"><img src="src/previews/clock.webp" width="180" alt="A clock with rolling digits"></a><br>**[Rolling clock](https://eric-rolph.github.io/gpu-shape-morphing/?demo=clock)** | Compare the same time in different cuts. Drag across the clock to change the time. |
| <a href="https://eric-rolph.github.io/gpu-shape-morphing/?demo=halftone"><img src="src/previews/halftone.webp" width="180" alt="An ampersand printed in offset red and blue dots"></a><br>**[Halftone print](https://eric-rolph.github.io/gpu-shape-morphing/?demo=halftone)** | Pull apart the plates and change the dot pitch. |
| <a href="https://eric-rolph.github.io/gpu-shape-morphing/?demo=lens"><img src="src/previews/lens.webp" width="180" alt="A lowercase g with its edge magnified over a pixel grid"></a><br>**[Glyph lens](https://eric-rolph.github.io/gpu-shape-morphing/?demo=lens)** | Inspect an edge at a low sample resolution. |

[How each one works](docs/engine.md#how-each-experiment-works), with its source file.

## Use the playground

| Key | Action |
| --- | --- |
| `←` `→` | Switch experiments |
| `↑` `↓` | Change variations |
| `Space` | Pause |
| `H` | Expand the preview |

- **Customize** changes the text, cut, colors or effect parameters. The clock uses the digits of the selected font.
- **Import font** accepts TTF, OTF and WOFF files.
- **Your edits last until you reload.** Each of the four variations keeps its own. The URL links to the original setting and excludes custom edits and imported fonts. **Reset** restores just the current variation.
- **The typeface name** opens the designer credit, original shapes and a note about the drawing. **Show points** exposes the quadratic segments sent to the renderer. The Overprint link opens a related TypeMorph proof.
- **The information button** explains the current shader and reports its curve count.

## Make something to keep

- **A picture:** **Save frame** exports the artwork as a PNG.
- **A video:** where browser recording is available, the video button records the canvas for up to 12 seconds. Click it again to finish early. To record Type harp with audio, turn sound on before starting the recording. Supported browsers capture the synthesizer directly.
- **A moving card:** in **Kinegram → Customize**, set both texts, choose a dark ink and a light paper, then download **Card SVG** and **Mask SVG**. Print both at actual size (160 × 100 mm), the card on paper and the mask on transparent film. Lay the film over the card with the stripes running in the same direction on both layers. Move across the stripes by half a pitch to switch words. At 25 stripe pairs per 10 cm, the shift is 2 mm. Mask opacity affects only the preview.
- **A pen drawing:** in **Rose engine → Customize**, pause at the desired phase and select **Save plotter SVG**. The two pen groups each contain a closed polyline for every contour. The paper color is omitted. Reduce turns or pen throw for more white space on paper.
- **A font atlas** (one image holding many characters, for drawing text on a GPU): open **Atlas builder**, choose a cut, enter up to 96 distinct characters and choose a 64, 96 or 128 pixel cell. Download the PNG and JSON together. An imported font from Customize is also available in the builder. See [how to read the files](docs/engine.md#read-a-font-atlas).

## TypeMorph

TypeMorph blends a letter from one typeface into another. [Open TypeMorph](https://eric-rolph.github.io/gpu-shape-morphing/?view=type) or [browse the library](https://eric-rolph.github.io/gpu-shape-morphing/?view=type#library). It includes 128 studies across 20 cuts from 15 families.

1. Click a specimen. The opening **R** moves from Kalnia's curved leg and high contrast to the blunt strokes of Unbounded.
2. Type up to six characters in either glyph box. Click a family name to pick another typeface for that end of the morph. Editing a glyph brings its endpoint into view.
3. Drag **Morph** or press play. Try the same letter in both families first, then experiment with different letters. **Swap** reverses the pair.
4. Adjust horizontal and vertical weight independently. **Slant** shears the outline. **Tension** rounds joins on the left and straightens curves on the right. Double-click a slider to reset it.
5. Open **Echo** to set the copy count, spread and angle. Try **Solid** to study the silhouette or **Outline** to see the contours. Use the two color wells to set ink and paper.

The canvas supports pointer dragging and wheel zoom. Click the zoom percentage to fit the artwork. **H** expands or restores the preview, **Esc** exits it and **Space** toggles playback when the canvas or page has focus. On narrow screens the preview stays in view while you scroll through the controls.

### Specimen library

**Browse all 128** opens the collection. Search by glyph, Unicode value (for example `U+0026`), designer, typeface or feature. Single characters are case-sensitive. Drag **Morph** to move every visible comparison at once. Click a card to load that position in the editor. Bookmark a study to keep it in **Saved** on this browser.

Switch to **Pair** to set the original runs at the same type size, side by side or on consecutive lines. **Overprint** aligns their origins and baselines. Red belongs to the first run, blue to the second and dark violet to both. Try [Kalnia’s AV with kerning off and on](https://eric-rolph.github.io/gpu-shape-morphing/?view=type&proof=overprint#two-diagonals).

The book icon above the letter opens the observation and designer credits. In **Morph**, select one of the five steps to inspect the result on the canvas. In **Pair** or **Overprint**, compare advances in em. Download the current view as **Proof SVG** or copy its address to share that proof. Custom edits are local to the current session.

[Download the 36-page specimen book](src/TypeMorph-128.pdf) for all 640 outlines, a linked visual index and designer credits.

| Collection | Try this |
| --- | --- |
| Kerning | Measure Kalnia’s **AV** with the kern off and on. The advance drops from 1911 to 1729 thousandths of an em. |
| Ligatures | Look for the moment three crossbars meet in Syne’s **ffi**. Then compare Playfair’s **Ti**. |
| Figure styles | Compare the lining and oldstyle forms of **1973**, or watch a dot appear inside BioRhyme’s zero. |
| Optical size | Inspect the crossbar of **H** in Bodoni Moda at optical sizes 6 and 96, both at weight 750. |
| Lookalikes | Tighten Literata’s **rn** until it begins to read as an **m**. |

In **Type settings**, adjust kerning, ligatures, tracking and numeral forms independently at each end. **Advance** reports the total width of the shaped run, including sidebearings, in thousandths of an em. **Show type guides** draws the baseline, x-height and cap height. When a font omits the height metrics, the guides use the top of **x** and **H** if present. Guides stay out of artwork exports.

### Bring your own type

**Import font** accepts TTF, OTF, WOFF and individual UFO GLIF files. Choose the source, target or both. Dropping a file on the canvas replaces the source. Imported files are parsed in the browser and remain available in the typeface pickers until the page reloads.

The 20 bundled cuts are static Latin subsets. Coverage varies by family. GLIF imports need closed, decomposed contours. Quadratic contours support implied on-curve points. Cubic segments are approximated with two quadratics. A pair can contain up to 1,024 curves after alignment. If a pair exceeds the limit, try shorter text.

### Export

| Format | Contents |
| --- | --- |
| SVG | Scalable artwork with the current framing, ink, outline or echo settings |
| PNG | The rendered canvas at its backing resolution, including the selected GPU effect |
| GLIF | A single UFO glyph with the current interpolated outline and adjustments, independent of camera and echo copies |

Uncheck **Include background** for a transparent canvas around the SVG or PNG artwork. Echo copies retain their paper fill. For a raw grayscale distance field, select **Rendering → SDF** and export a PNG. The contour has value 0.5, with higher values inside. Node handles stay out of exports.

In TypeMorph, a Canvas 2D fallback keeps editing, playback and export available without WebGL 2. Newsprint, subpixel rendering, SDF and kink highlighting require the GPU renderer.

## Run it locally

You need Python 3 for the local server. There is no build step.

```sh
git clone https://github.com/eric-rolph/gpu-shape-morphing.git
cd gpu-shape-morphing
python -m http.server 10101 --bind 127.0.0.1
```

Then open http://127.0.0.1:10101/.

Run the test suite with Node 22 or newer:

```sh
npm test
```

To draw with the engine on your own canvas, or to learn how it turns outlines into pixels, read the [engine guide](docs/engine.md). To send a change, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits and licensing

The application code is [MIT licensed](LICENSE). The [typeface directory](src/fonts/README.md) lists font projects, axis settings and SIL Open Font License notices. The bundled [opentype.js](https://github.com/opentypejs/opentype.js) browser build is version 1.3.4, distributed under its [MIT license](src/vendor/opentype.LICENSE.txt).
