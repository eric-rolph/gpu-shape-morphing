# TypeMorph · GPU Font Engine

[![Deploy to Pages](https://github.com/eric-rolph/gpu-shape-morphing/actions/workflows/pages.yml/badge.svg)](https://github.com/eric-rolph/gpu-shape-morphing/actions/workflows/pages.yml)
[![GitHub Pages](https://img.shields.io/badge/Open-GitHub%20Pages-BCADFF)](https://eric-rolph.github.io/gpu-shape-morphing/)
[![License: MIT](https://img.shields.io/badge/Code-MIT-34d399)](LICENSE)

Explore 128 letterform studies across 20 cuts from 15 type families. Drag a slider to see how a ligature joins, a figure drops below the baseline or the thick strokes of an O migrate from the sides to the top and bottom.

![TypeMorph showing a Kalnia R with a diagonal stack of outlined copies on lavender paper, alongside Unbounded and the adjustment controls](demo.png)

## Try it

1. Click a specimen. The opening **R** moves from Kalnia's curved leg and high contrast to the blunt strokes of Unbounded.
2. Type up to six characters in either glyph box. Click a family name to pick another typeface for that end of the morph. Editing a glyph brings its endpoint into view.
3. Drag **Morph** or press play. Try the same letter in both families first, then experiment with different letters. **Swap** reverses the pair.
4. Adjust horizontal and vertical weight independently. **Slant** shears the outline. **Tension** rounds joins on the left and straightens curves on the right. Double-click a slider to reset it.
5. Open **Echo** to set the copy count, spread and angle. Try **Solid** to study the silhouette or **Outline** to see the contours. Use the two color wells to set ink and paper.

The canvas supports pointer dragging and wheel zoom. Click the zoom percentage to fit the artwork. **H** expands or restores the preview, **Esc** exits it and **Space** toggles playback when the canvas or page has focus. On narrow screens the preview stays in view while you scroll through the controls.

## Specimen library

**Browse all 128** opens the collection. Search by glyph, Unicode value (for example `U+0026`), designer, typeface or feature. Single characters are case-sensitive. Drag **Morph** to move every visible comparison at once. Click a card to load that position in the editor. Bookmark a study to keep it in **Saved** on this browser.

The book icon above the letter opens a short observation, designer credits and a five-step proof. Select a step to inspect it on the canvas or download the strip as **Proof SVG**. Copy the page address to link to the original study. Custom edits are local to the current session.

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

## Run locally

No build or dependency installation is required. Serve the repository over HTTP so the browser can import the ES modules and font files.

```sh
python -m http.server 10101 --bind 127.0.0.1
```

Open [localhost:10101](http://127.0.0.1:10101/). A Canvas 2D fallback keeps editing, playback and export available without WebGL 2. Newsprint, subpixel rendering, SDF and kink highlighting require the GPU renderer.

Run the test suite with Node 22 or newer.

```sh
npm test
```

## How the engine works

- The [collection](src/collection.js) defines the two masters, settings and notes for each study. [Latin layout](src/typesetting.js) applies pair positioning and selected OpenType substitutions. Imported fonts with complex shaping requirements may need additional layout support.
- [Outline loading](src/glyph-io.js) converts paths into centered quadratic Bézier contours. [Master preparation](src/specimens.js) keeps a common em scale and baseline for the same text in related cuts. For spacing changes, intact glyphs move without resizing.
- [Ligature alignment](src/ligatures.js) can split a joined form into corresponding letter bodies for the transition, then restore the original contour at the endpoint. Unsupported joins use the general matcher. A small notch may be visible partway through a join.
- [Contour alignment](src/bezier.js) matches rings by winding, position and size. Unmatched rings collapse to their centroids. Dynamic time warping aligns local anchors, and de Casteljau subdivision splits curves without changing their endpoints or shape. Near the texture limit, count equalization and cyclic alignment use fewer segments. Very different masters can still cross or fold during interpolation.
- [Deformation](src/morph.js) interpolates the shared topology, applies tension and optional breathing, offsets strokes along their normals and shears the result. Weight offsets fade with appearing and disappearing counters.
- [Rendering](src/renderer.js) packs curves into a two-row RGBA32F texture. Inspired by Eric Lengyel's Slug algorithm, the [fragment shader](src/shaders.js) uses a nonzero winding test and analytic distance to the curves. Bounding boxes skip unnecessary work. Edge filtering uses the projected size of a pixel. Canvas 2D draws the echo layers and optional node overlay. Static specimens stop requesting frames until a control, camera or viewport changes.

## Credits and licensing

The application code is [MIT licensed](LICENSE). The [typeface directory](src/fonts/README.md) lists font projects, axis settings and SIL Open Font License notices. The bundled [opentype.js](https://github.com/opentypejs/opentype.js) browser build is version 1.3.4, distributed under its [MIT license](src/vendor/opentype.LICENSE.txt).
