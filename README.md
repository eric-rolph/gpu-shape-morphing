# GPU Font Engine

[![Deploy to Pages](https://github.com/eric-rolph/gpu-shape-morphing/actions/workflows/pages.yml/badge.svg)](https://github.com/eric-rolph/gpu-shape-morphing/actions/workflows/pages.yml)
[![GitHub Pages](https://img.shields.io/badge/Open-GitHub%20Pages-BCADFF)](https://eric-rolph.github.io/gpu-shape-morphing/)
[![License: MIT](https://img.shields.io/badge/Code-MIT-34d399)](LICENSE)

Explore **64 moving prints** across 16 WebGL 2 experiments. Carve two words into one sculpture, play a letter as music or weave it into cloth. Inspect the outlines, compare 128 pairs in TypeMorph or build a distance-field atlas from your own font. Fonts and photos stay on your device. There is no build step.

![One sculpture carved from an A and a B in Unbounded ExtraBold](demo.png)

## Playground

Run `python -m http.server 10101 --bind 127.0.0.1` in the repository and [open the playground](http://127.0.0.1:10101/). Open [All 64 prints](http://127.0.0.1:10101/?view=prints) to browse by experiment or typeface.

Try turning [NO into YES](http://127.0.0.1:10101/?demo=janus&plate=verdict), playing [a row of minims](http://127.0.0.1:10101/?demo=score&plate=metre) or growing [a garden in a lowercase g](http://127.0.0.1:10101/?demo=reef&plate=lower-loop). Click the typeface name for the designer credit, original shapes and a note about the drawing. **Show points** exposes the quadratic segments sent to the renderer. The Overprint link opens a related TypeMorph proof.

| Experiment | Try it | How it works |
| --- | --- | --- |
| [Janus](http://127.0.0.1:10101/?demo=janus) | Turn the block a quarter turn. Set two words in Customize. | [Two perpendicular cuts](src/janus.js) leave one volume with two different silhouettes. |
| [Type harp](http://127.0.0.1:10101/?demo=score) | Enable sound. Pause the sweep to play solo, then drag up to transpose. | [Horizontal slices](src/score.js) turn the outlines into a score. Each new stroke plucks a synthesized string. |
| [Living ink](http://127.0.0.1:10101/?demo=reef) | Draw a line through the ink and watch it branch. | [Reaction and diffusion](src/reef.js) inside the letter produce an evolving relief. |
| [Gravity](http://127.0.0.1:10101/?demo=gravity) | Steer marbles into the valleys of a W. | [GPU collision detection](src/gravity.js) uses the distance to the nearest stroke and neighboring marbles. |
| [Jacquard](http://127.0.0.1:10101/?demo=jacquard) | Pull the fabric and change the thread count. | [Warp and weft](src/jacquard.js) trade places where each crossing samples the ink. |
| [Type screen](http://127.0.0.1:10101/?demo=mosaic) | Hold to magnify the rings. In Customize, choose a local photo and up to eight characters. | [Glyphs ordered by ink area](src/screen.js) form the tones of a picture. |
| [Kinegram](http://127.0.0.1:10101/?demo=kinegram) | Slide a striped mask across two interlaced words. | [Alternating slits](src/kinegram.js) reveal one word or the other. |
| [Rose engine](http://127.0.0.1:10101/?demo=lathe) | Drag up to widen the loops, then sideways to turn the wheels. | [Two rotating pens](src/lathe.js) travel at constant speed along the contours. |
| [Type orbit](http://127.0.0.1:10101/?demo=orbit) | Spin the lettering sideways or drag down to look into the rings. | [Two cylinder intersections](src/orbit.js) project the same text onto front and back faces. |
| [Liquid chrome](http://127.0.0.1:10101/?demo=chrome) | Tilt the light and change the bevel. | [Distance gradients](src/surfaces.js) give the surface its reflective highlights. |
| [Wave press](http://127.0.0.1:10101/?demo=wave) | Change the number of lines in a moving poster. | [Warped texture coordinates](src/displays.js) bend the baseline and invert alternating rows as their contours fill in. |
| [Particle field](http://127.0.0.1:10101/?demo=particles) | Brush across the type, release and watch it reassemble. | [Transform feedback](src/particles.js) stores particle positions and velocities on the GPU. |
| [Contour map](http://127.0.0.1:10101/?demo=contours) | Pull the rings around a letter or a number. | [Bands of equal distance](src/surfaces.js) trace the edges inside and outside the glyph. |
| [Rolling clock](http://127.0.0.1:10101/?demo=clock) | Compare the same time in different cuts. Drag across the clock to change the time. | [Ten cached digits](src/displays.js) supply six independently animated positions. |
| [Halftone print](http://127.0.0.1:10101/?demo=halftone) | Pull apart the plates and change the dot pitch. | [Rotated screens](src/surfaces.js) simulate the overlap of two inks. |
| [Glyph lens](http://127.0.0.1:10101/?demo=lens) | Inspect an edge at a low sample resolution. | [The orange contour](src/displays.js) shows the zero crossing over a magnified pixel grid. |

Open **Customize** to change the text, cut, colors or effect parameters. The clock uses the digits of the selected font. **Import font** accepts TTF, OTF and WOFF files. Each of the four variations keeps its edits until you reload. The URL links to the original setting and excludes custom edits and imported fonts. **Reset** restores just the current variation.

Use **← →** to switch experiments, **↑ ↓** to change variations, **Space** to pause and **H** to expand the preview. The information button explains the current shader and reports its curve count. **Save frame** exports the artwork as a PNG. Where browser recording is available, the video button records the canvas for up to 12 seconds. Click it again to finish early. To record Type harp with audio, turn sound on before starting the recording. Supported browsers capture the synthesizer directly.

The playground starts paused when reduced motion is requested. Without WebGL 2 it shows still previews and links to the Canvas 2D editor.

### Make a moving card or a pen drawing

- In **Kinegram → Customize**, set both texts, choose a dark ink and a light paper, then download **Card SVG** and **Mask SVG**. Print both at actual size (160 × 100 mm), the card on paper and the mask on transparent film. Lay the film over the card with the stripes running in the same direction on both layers. Move across the stripes by half a pitch to switch words. At 25 stripe pairs per 10 cm, the shift is 2 mm. Mask opacity affects only the preview.
- In **Rose engine → Customize**, pause at the desired phase and select **Save plotter SVG**. The two pen groups each contain a closed polyline for every contour. The paper color is omitted. Reduce turns or pen throw for more white space on paper.

## Build a font atlas

Open **Atlas builder**, choose a cut, enter up to 96 distinct characters and choose a 64, 96 or 128 pixel cell. Download the PNG and JSON together. An imported font from Customize is also available in the builder.

- Treat the PNG as linear data. For a sampled red channel in [0, 1], `(red - 0.5) * pixelRange` is signed distance in texture pixels, positive inside.
- `atlasBounds` gives padded pixel edges measured from the top left. `planeBounds` places that rectangle relative to the pen on the baseline in em units, with positive y up.
- Move the pen by `advance`, even for a space with null plane bounds. The builder exports individual glyphs and their advances. Apply kerning or shaping separately. Thin strokes can lose detail in a single-channel 8-bit texture. Try larger cells for display faces.

## Use the renderer on your own canvas

The [engine](src/engine.js) bakes signed distances into two channels of a WebGL texture from the original quadratic curves. A new word needs a new field. Animation and color changes reuse the existing texture. This internal field uses negative distances inside, while the exported atlas uses white inside.

Save the following as an HTML file beside `index.html` and open it through the local server. It draws one frame with the same shader as the playground.

```html
<canvas id="preview" width="960" height="540"></canvas>
<script src="./src/vendor/opentype.min.js"></script>
<script type="module">
    import { createEngine } from './src/engine.js';
    import { typefaces, loadFont } from './src/specimens.js';
    import { scenes, outlineFor, rgb } from './src/scenes.js';

    const canvas = document.getElementById('preview');
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
    if (!gl) throw new Error('WebGL 2 is required.');
    const engine = createEngine(gl);
    const scene = scenes.find(s => s.id === 'orbit');
    const cut = typefaces.find(f => f.id === scene.font);
    const response = await fetch(`./src/fonts/${cut.id}.woff`);
    const face = loadFont(cut, await response.arrayBuffer());
    engine.setScene(scene, outlineFor(scene, face, scene.text));
    engine.render({
        width: canvas.width, height: canvas.height, time: 0,
        pointer: [0, 0], drag: [0, 0], down: false,
        ink: rgb(scene.ink), paper: rgb(scene.paper),
        params: scene.controls.map(c => c.value)
    });
</script>
```

For motion, call `render` from `requestAnimationFrame` with elapsed seconds in `time`. Coordinates for `pointer` and `drag` are relative to the center in canvas-height units, positive y up. Set `clock` to local seconds since midnight for the clock. Call `engine.dispose()` when the renderer is no longer needed.

For Janus and Kinegram, `outlineFor(scene, face, text, otherText)` supplies a second outline in `shape.other`. The shader reads the two fields independently with `sdf` and `sdfB`. Type screen accepts an optional local canvas as `frame.image`. Simulations such as Living ink and Gravity retain their own GPU state between frames and release it on a scene change.

## TypeMorph

[Open TypeMorph](http://127.0.0.1:10101/?view=type) or [browse the library](http://127.0.0.1:10101/?view=type#library). The editor includes 128 studies across 20 cuts from 15 families.

1. Click a specimen. The opening **R** moves from Kalnia's curved leg and high contrast to the blunt strokes of Unbounded.
2. Type up to six characters in either glyph box. Click a family name to pick another typeface for that end of the morph. Editing a glyph brings its endpoint into view.
3. Drag **Morph** or press play. Try the same letter in both families first, then experiment with different letters. **Swap** reverses the pair.
4. Adjust horizontal and vertical weight independently. **Slant** shears the outline. **Tension** rounds joins on the left and straightens curves on the right. Double-click a slider to reset it.
5. Open **Echo** to set the copy count, spread and angle. Try **Solid** to study the silhouette or **Outline** to see the contours. Use the two color wells to set ink and paper.

The canvas supports pointer dragging and wheel zoom. Click the zoom percentage to fit the artwork. **H** expands or restores the preview, **Esc** exits it and **Space** toggles playback when the canvas or page has focus. On narrow screens the preview stays in view while you scroll through the controls.

## Specimen library

**Browse all 128** opens the collection. Search by glyph, Unicode value (for example `U+0026`), designer, typeface or feature. Single characters are case-sensitive. Drag **Morph** to move every visible comparison at once. Click a card to load that position in the editor. Bookmark a study to keep it in **Saved** on this browser.

Switch to **Pair** to set the original runs at the same type size, side by side or on consecutive lines. **Overprint** aligns their origins and baselines. Red belongs to the first run, blue to the second and dark violet to both. Try [Kalnia’s AV with kerning off and on](http://127.0.0.1:10101/?view=type&proof=overprint#two-diagonals).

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

## Bring your own type

**Import font** accepts TTF, OTF, WOFF and individual UFO GLIF files. Choose the source, target or both. Dropping a file on the canvas replaces the source. Imported files are parsed in the browser and remain available in the typeface pickers until the page reloads.

The 20 bundled cuts are static Latin subsets. Coverage varies by family. GLIF imports need closed, decomposed contours. Quadratic contours support implied on-curve points. Cubic segments are approximated with two quadratics. A pair can contain up to 1,024 curves after alignment. If a pair exceeds the limit, try shorter text.

## Export

| Format | Contents |
| --- | --- |
| SVG | Scalable artwork with the current framing, ink, outline or echo settings |
| PNG | The rendered canvas at its backing resolution, including the selected GPU effect |
| GLIF | A single UFO glyph with the current interpolated outline and adjustments, independent of camera and echo copies |

Uncheck **Include background** for a transparent canvas around the SVG or PNG artwork. Echo copies retain their paper fill. For a raw grayscale distance field, select **Rendering → SDF** and export a PNG. The contour has value 0.5, with higher values inside. Node handles stay out of exports.

## Rendering and tests

In TypeMorph, a Canvas 2D fallback keeps editing, playback and export available without WebGL 2. Newsprint, subpixel rendering, SDF and kink highlighting require the GPU renderer.

Run the test suite with Node 22 or newer.

```sh
npm test
```

## How the engine works

- The [print settings](src/plates.js) tie each scene to a cut, text, color pair, effect settings and a related library study. Each [still](src/previews) is a frame from the corresponding live effect.
- The [collection](src/collection.js) defines the two masters, settings and notes for each study. [Latin layout](src/typesetting.js) applies pair positioning and selected OpenType substitutions. Imported fonts with complex shaping requirements may need additional layout support.
- [Outline loading](src/glyph-io.js) converts paths into centered quadratic Bézier contours. [Master preparation](src/specimens.js) keeps a common em scale and baseline for the same text in related cuts. For spacing changes, intact glyphs move without resizing.
- [Ligature alignment](src/ligatures.js) can split a joined form into corresponding letter bodies for the transition, then restore the original contour at the endpoint. Unsupported joins use the general matcher. A small notch may be visible partway through a join.
- [Contour alignment](src/bezier.js) matches rings by winding, position and size. Unmatched rings collapse to their centroids. Dynamic time warping aligns local anchors, and de Casteljau subdivision splits curves without changing their endpoints or shape. Near the texture limit, count equalization and cyclic alignment use fewer segments. Very different masters can still cross or fold during interpolation.
- [Deformation](src/morph.js) interpolates the shared topology, applies tension and optional breathing, offsets strokes along their normals and shears the result. Weight offsets fade with appearing and disappearing counters.
- [Rendering](src/renderer.js) packs curves into a two-row RGBA32F texture. Inspired by Eric Lengyel's Slug algorithm, the [fragment shader](src/shaders.js) uses a nonzero winding test and analytic distance to the curves. Bounding boxes skip unnecessary work. Edge filtering uses the projected size of a pixel. Canvas 2D draws the echo layers and optional node overlay. Static specimens stop requesting frames until a control, camera or viewport changes.

## Credits and licensing

The application code is [MIT licensed](LICENSE). The [typeface directory](src/fonts/README.md) lists font projects, axis settings and SIL Open Font License notices. The bundled [opentype.js](https://github.com/opentypejs/opentype.js) browser build is version 1.3.4, distributed under its [MIT license](src/vendor/opentype.LICENSE.txt).
