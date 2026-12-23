# Engine guide

How the [GPU Font Engine](../README.md) draws type, how to use its renderer on your own canvas, and how to read the files from the atlas builder.

## Use the renderer on your own canvas

The [engine](../src/engine.js) bakes signed distances into two channels of a WebGL texture from the original quadratic curves. A new word needs a new field. Animation and color changes reuse the existing texture. This internal field uses negative distances inside, while the exported atlas uses white inside.

Save the following as an HTML file beside `index.html` and open it through the [local server](../README.md#run-it-locally). It draws one frame with the same shader as the playground.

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

## Read a font atlas

- Treat the PNG as linear data. For a sampled red channel in [0, 1], `(red - 0.5) * pixelRange` is signed distance in texture pixels, positive inside.
- `atlasBounds` gives padded pixel edges measured from the top left. `planeBounds` places that rectangle relative to the pen on the baseline in em units, with positive y up.
- Move the pen by `advance`, even for a space with null plane bounds. The builder exports individual glyphs and their advances. Apply kerning or shaping separately. Thin strokes can lose detail in a single-channel 8-bit texture. Try larger cells for display faces.

## How each experiment works

| Experiment | How it works |
| --- | --- |
| [Janus](https://eric-rolph.github.io/gpu-shape-morphing/?demo=janus) | [Two perpendicular cuts](../src/janus.js) leave one volume with two different silhouettes. |
| [Type harp](https://eric-rolph.github.io/gpu-shape-morphing/?demo=score) | [Horizontal slices](../src/score.js) turn the outlines into a score. Each new stroke plucks a synthesized string. |
| [Living ink](https://eric-rolph.github.io/gpu-shape-morphing/?demo=reef) | [Reaction and diffusion](../src/reef.js) inside the letter produce an evolving relief. |
| [Gravity](https://eric-rolph.github.io/gpu-shape-morphing/?demo=gravity) | [GPU collision detection](../src/gravity.js) uses the distance to the nearest stroke and neighboring marbles. |
| [Jacquard](https://eric-rolph.github.io/gpu-shape-morphing/?demo=jacquard) | [Warp and weft](../src/jacquard.js) trade places where each crossing samples the ink. |
| [Type screen](https://eric-rolph.github.io/gpu-shape-morphing/?demo=mosaic) | [Glyphs ordered by ink area](../src/screen.js) form the tones of a picture. |
| [Kinegram](https://eric-rolph.github.io/gpu-shape-morphing/?demo=kinegram) | [Alternating slits](../src/kinegram.js) reveal one word or the other. |
| [Rose engine](https://eric-rolph.github.io/gpu-shape-morphing/?demo=lathe) | [Two rotating pens](../src/lathe.js) travel at constant speed along the contours. |
| [Type orbit](https://eric-rolph.github.io/gpu-shape-morphing/?demo=orbit) | [Two cylinder intersections](../src/orbit.js) project the same text onto front and back faces. |
| [Liquid chrome](https://eric-rolph.github.io/gpu-shape-morphing/?demo=chrome) | [Distance gradients](../src/surfaces.js) give the surface its reflective highlights. |
| [Wave press](https://eric-rolph.github.io/gpu-shape-morphing/?demo=wave) | [Warped texture coordinates](../src/displays.js) bend the baseline and invert alternating rows as their contours fill in. |
| [Particle field](https://eric-rolph.github.io/gpu-shape-morphing/?demo=particles) | [Transform feedback](../src/particles.js) stores particle positions and velocities on the GPU. |
| [Contour map](https://eric-rolph.github.io/gpu-shape-morphing/?demo=contours) | [Bands of equal distance](../src/surfaces.js) trace the edges inside and outside the glyph. |
| [Rolling clock](https://eric-rolph.github.io/gpu-shape-morphing/?demo=clock) | [Ten cached digits](../src/displays.js) supply six independently animated positions. |
| [Halftone print](https://eric-rolph.github.io/gpu-shape-morphing/?demo=halftone) | [Rotated screens](../src/surfaces.js) simulate the overlap of two inks. |
| [Glyph lens](https://eric-rolph.github.io/gpu-shape-morphing/?demo=lens) | [The orange contour](../src/displays.js) shows the zero crossing over a magnified pixel grid. |

## How the engine works

- The [print settings](../src/plates.js) tie each scene to a cut, text, color pair, effect settings and a related library study. Each [still](../src/previews) is a frame from the corresponding live effect.
- The [collection](../src/collection.js) defines the two masters, settings and notes for each study. [Latin layout](../src/typesetting.js) applies pair positioning and selected OpenType substitutions. Imported fonts with complex shaping requirements may need additional layout support.
- [Outline loading](../src/glyph-io.js) converts paths into centered quadratic Bézier contours. [Master preparation](../src/specimens.js) keeps a common em scale and baseline for the same text in related cuts. For spacing changes, intact glyphs move without resizing.
- [Ligature alignment](../src/ligatures.js) can split a joined form into corresponding letter bodies for the transition, then restore the original contour at the endpoint. Unsupported joins use the general matcher. A small notch may be visible partway through a join.
- [Contour alignment](../src/bezier.js) matches rings by winding, position and size. Unmatched rings collapse to their centroids. Dynamic time warping aligns local anchors, and de Casteljau subdivision splits curves without changing their endpoints or shape. Near the texture limit, count equalization and cyclic alignment use fewer segments. Very different masters can still cross or fold during interpolation.
- [Deformation](../src/morph.js) interpolates the shared topology, applies tension and optional breathing, offsets strokes along their normals and shears the result. Weight offsets fade with appearing and disappearing counters.
- [Rendering](../src/renderer.js) packs curves into a two-row RGBA32F texture. Inspired by Eric Lengyel's Slug algorithm, the [fragment shader](../src/shaders.js) uses a nonzero winding test and analytic distance to the curves. Bounding boxes skip unnecessary work. Edge filtering uses the projected size of a pixel. Canvas 2D draws the echo layers and optional node overlay. Static specimens stop requesting frames until a control, camera or viewport changes.
