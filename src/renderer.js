// WebGL 2.0 renderer, interactive camera controls, and Context2D vector skeleton overlay.

import { glyphPath, buildSVG, buildGlifXML } from './glyph-io.js';
import { measure, framePair } from './specimens.js';
import { vertexShaderSource, fragmentShaderSource } from './shaders.js';
import { MAX_CURVES } from './shapes.js';
import { applyMorphFrame, createNormalsBuffer, detectKinks } from './morph.js';
import { createCurveTextureBuffer, packCurveTextureData } from './packing.js';

function createGLPipeline(gl) {
    function createShader(type, source) {
        const shader = gl.createShader(type);
        if (!shader) return null;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            console.error(gl.getShaderInfoLog(shader));
            gl.deleteShader(shader);
            return null;
        }
        return shader;
    }

    const vShader = createShader(gl.VERTEX_SHADER, vertexShaderSource);
    const fShader = createShader(gl.FRAGMENT_SHADER, fragmentShaderSource);
    if (!vShader || !fShader) {
        if (vShader) gl.deleteShader(vShader);
        if (fShader) gl.deleteShader(fShader);
        return null;
    }

    const program = gl.createProgram();
    if (!program) {
        gl.deleteShader(vShader);
        gl.deleteShader(fShader);
        return null;
    }
    gl.attachShader(program, vShader);
    gl.attachShader(program, fShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error(gl.getProgramInfoLog(program));
        gl.deleteProgram(program);
        gl.deleteShader(vShader);
        gl.deleteShader(fShader);
        return null;
    }

    gl.deleteShader(vShader);
    gl.deleteShader(fShader);

    // Create a simple fullscreen quad
    const positions = new Float32Array([
        -1.0, -1.0, 1.0, -1.0, -1.0, 1.0,
        -1.0, 1.0, 1.0, -1.0, 1.0, 1.0
    ]);

    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);

    const positionAttributeLocation = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(positionAttributeLocation);
    gl.vertexAttribPointer(positionAttributeLocation, 2, gl.FLOAT, false, 0, 0);

    return { program, positionBuffer };
}

function getUniformLocations(gl, program) {
    return {
        u_curves_loc: gl.getUniformLocation(program, 'u_curves'),
        u_num_curves_loc: gl.getUniformLocation(program, 'u_num_curves'),
        u_resolution_loc: gl.getUniformLocation(program, 'u_resolution'),
        u_ink: gl.getUniformLocation(program, 'u_ink'),
        u_paper: gl.getUniformLocation(program, 'u_paper'),
        u_stroke: gl.getUniformLocation(program, 'u_stroke'),
        u_range: gl.getUniformLocation(program, 'u_range'),
        u_render_mode_loc: gl.getUniformLocation(program, 'u_render_mode'),
        u_show_flaws_loc: gl.getUniformLocation(program, 'u_show_flaws'),
        u_offset_loc: gl.getUniformLocation(program, 'u_offset'),
        u_zoom_loc: gl.getUniformLocation(program, 'u_zoom')
    };
}

function createCurveTexture(gl, program, uCurvesLoc) {
    // Curve data texture: column i holds one curve, row 0 = [p0, p1], row 1 = [p2, kink, 0]
    const curveTex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, curveTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, MAX_CURVES, 2, 0, gl.RGBA, gl.FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.useProgram(program);
    gl.uniform1i(uCurvesLoc, 0);
    return curveTex;
}

function colorChannels(hex) {
    return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
}

export function createPainter(gl) {
    const pipeline = createGLPipeline(gl);
    if (!pipeline) return null;
    const { program } = pipeline;
    const u = getUniformLocations(gl, program);
    const texture = createCurveTexture(gl, program, u.u_curves_loc);
    const buffer = createCurveTextureBuffer(MAX_CURVES);
    const kinks = new Float32Array(MAX_CURVES);

    function paint(points, curves, view, mode, flaws) {
        const { width, height, x, y, scale, ink, paper, stroke } = view;
        const unit = 2.5 / height;
        gl.viewport(0, 0, width, height);
        detectKinks(points, curves, flaws, kinks);
        const packed = packCurveTextureData(points, curves, kinks, buffer);
        gl.useProgram(program);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, curves.length, 2, gl.RGBA, gl.FLOAT, packed);
        gl.uniform1i(u.u_num_curves_loc, curves.length);
        gl.uniform1i(u.u_render_mode_loc, mode);
        gl.uniform1i(u.u_show_flaws_loc, flaws ? 1 : 0);
        gl.uniform2f(u.u_resolution_loc, width, height);
        gl.uniform2f(u.u_offset_loc, (x - width / 2) * unit, (height / 2 - y) * unit);
        gl.uniform1f(u.u_zoom_loc, scale * unit);
        gl.uniform3fv(u.u_ink, colorChannels(ink));
        gl.uniform3fv(u.u_paper, colorChannels(paper));
        gl.uniform1f(u.u_stroke, stroke);
        gl.uniform1f(u.u_range, view.range || 0);
        if (mode === 5) {
            gl.drawArrays(gl.TRIANGLES, 0, 6);
            return;
        }
        // Long strings can occupy only a narrow band. Skip the expensive
        // per-curve loop outside the hull, allowing for each filter's radius.
        const pad = 3 + scale * Math.max(flaws ? .04 : 0, [0, .02, 0, .0625, stroke / 2][mode]);
        let l = width, b = height, r = 0, t = 0;
        for (const p of points) {
            const px = x + scale * p.x, py = height - y + scale * p.y;
            l = Math.min(l, px);
            b = Math.min(b, py);
            r = Math.max(r, px);
            t = Math.max(t, py);
        }
        gl.clearColor(0, 0, 0, mode === 3 ? 1 : 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(Math.floor(l - pad), Math.floor(b - pad),
            Math.ceil(r - l + pad * 2) + 1, Math.ceil(t - b + pad * 2) + 1);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.disable(gl.SCISSOR_TEST);
    }
    paint.dispose = () => {
        gl.deleteTexture(texture);
        gl.deleteProgram(program);
        gl.deleteBuffer(pipeline.positionBuffer);
    };
    return paint;
}

function drawNodes(ctx, points, curves, { x, y, scale }, dpr) {
    ctx.save();
    ctx.setTransform(scale, 0, 0, -scale, x, y);
    const px = dpr / scale;
    ctx.strokeStyle = '#2961ff';
    ctx.lineWidth = px;
    ctx.beginPath();
    for (const [i, j, k] of curves) {
        ctx.moveTo(points[i].x, points[i].y);
        ctx.lineTo(points[j].x, points[j].y);
        ctx.lineTo(points[k].x, points[k].y);
    }
    ctx.stroke();
    for (const [i, j, k] of curves) {
        const a = points[i], b = points[j], c = points[k];
        if (a.x === b.x && a.y === b.y && a.x === c.x && a.y === c.y) continue;
        ctx.fillStyle = 'white';
        ctx.fillRect(a.x - 3 * px, a.y - 3 * px, 6 * px, 6 * px);
        ctx.strokeRect(a.x - 3 * px, a.y - 3 * px, 6 * px, 6 * px);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 2.25 * px, 0, 2 * Math.PI);
        ctx.fill();
    }
    ctx.restore();
}

// Paint far to near. The GPU composites the front glyph over these copies.
function drawPaper(ctx, points, curves, view, fallback) {
    const { x, y, width, height, scale, echoes, paper, ink, stroke, outline } = view;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = paper;
    if (!echoes.length && !fallback) return;
    const path = new Path2D(glyphPath(points, curves));
    ctx.save();
    ctx.lineWidth = stroke;
    ctx.strokeStyle = ink;
    ctx.lineJoin = 'round';
    for (const { dx, dy } of echoes) {
        ctx.setTransform(scale, 0, 0, -scale, x + dx * scale, y - dy * scale);
        ctx.fill(path);
        ctx.stroke(path);
    }
    if (fallback) {
        ctx.setTransform(scale, 0, 0, -scale, x, y);
        if (outline) ctx.stroke(path);
        else {
            ctx.fillStyle = ink;
            ctx.fill(path);
        }
    }
    ctx.restore();
}

function createCamera(canvas, invalidate) {
    const camera = { x: 0, y: 0, zoom: 1 };
    const readout = document.getElementById('zoom');
    function zoomBy(factor, x = 0, y = 0) {
        const zoom = Math.min(50, Math.max(.1, camera.zoom * factor));
        const ratio = zoom / camera.zoom;
        camera.x = x + (camera.x - x) * ratio;
        camera.y = y + (camera.y - y) * ratio;
        camera.zoom = zoom;
        readout.textContent = Math.round(zoom * 100) + '%';
        invalidate();
    }
    camera.reset = () => {
        camera.x = camera.y = 0;
        zoomBy(1 / camera.zoom);
    };
    readout.onclick = camera.reset;
    document.getElementById('minus').onclick = () => zoomBy(.8);
    document.getElementById('plus').onclick = () => zoomBy(1.25);
    canvas.addEventListener('wheel', event => {
        event.preventDefault();
        const box = canvas.getBoundingClientRect();
        const factor = Math.exp(-Math.sign(event.deltaY) * .1);
        zoomBy(factor, event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2);
    }, { passive: false });
    canvas.ondblclick = camera.reset;
    let last;
    canvas.onpointerdown = event => {
        if (event.button !== 0 || !event.isPrimary) return;
        canvas.setPointerCapture(event.pointerId);
        last = event;
    };
    canvas.onpointermove = event => {
        if (last?.pointerId !== event.pointerId) return;
        camera.x += event.clientX - last.clientX;
        camera.y += event.clientY - last.clientY;
        last = event;
        invalidate();
    };
    canvas.onlostpointercapture = () => { last = null; };
    return camera;
}

// Guides follow the baseline of the front outline and stay out of exports.
function drawGuides(ctx, metrics, blend, view, dpr) {
    const [from, to] = metrics;
    if (!from || !to) return;
    ctx.save();
    const { width, height, paper, ink, scale } = view;
    const inset = 12 * dpr;
    ctx.font = `500 ${12 * dpr}px Instrument, sans-serif`;
    ctx.lineWidth = dpr;
    const labels = [];
    for (const [key, title] of [['baseline', 'Baseline'], ['xHeight', 'x-height'], ['cap', 'Cap height']]) {
        if (from[key] == null || to[key] == null) continue;
        const center = from[key] + blend * (to[key] - from[key]);
        const y = Math.round(view.y - center * scale) + .5;
        if (y < 0 || y > height) continue;
        ctx.setLineDash(key === 'baseline' ? [] : [4 * dpr, 4 * dpr]);
        ctx.strokeStyle = ink;
        ctx.globalAlpha = .5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
        if (y < 53 * dpr || y > height - 50 * dpr || labels.some(line => Math.abs(line - y) < 18 * dpr)) continue;
        labels.push(y);
        if (width < 500 * dpr) continue;
        ctx.globalAlpha = .95;
        ctx.fillStyle = paper;
        ctx.fillRect(inset * .5, y - 10 * dpr, ctx.measureText(title).width + inset, 20 * dpr);
        ctx.fillStyle = ink;
        ctx.fillText(title, inset, y + 4 * dpr);
    }
    ctx.restore();
}

// State changes coalesce into a single frame. A static specimen has no idle RAF loop.
export function startRenderer(readControls) {
    const canvas = document.getElementById('webgl-canvas');
    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
    let paint = gl && createPainter(gl);
    const backdrop = document.getElementById('backdrop');
    const overlay = document.getElementById('overlay-canvas');
    // Favor the anti-aliased CPU path for the very thin repeated outlines.
    const paperCtx = backdrop.getContext('2d', { willReadFrequently: true });
    const nodesCtx = overlay.getContext('2d');
    const camera = createCamera(canvas, invalidate);
    let pair, points, curves, normals, source, target, view;
    let frame = null;

    function invalidate() {
        if (frame === null && pair) frame = requestAnimationFrame(render);
    }

    function render(now) {
        frame = null;
        const settings = readControls(now);
        const { glyphBlend: blend, ink, paper, mode, effect, skeleton, flaws } = settings;
        const dpr = Math.min(devicePixelRatio || 1, 2);
        const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
        const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
        for (const layer of [canvas, overlay, backdrop]) {
            if (layer.width !== width) layer.width = width;
            if (layer.height !== height) layer.height = height;
        }

        // Fit the interpolated dimensions of the masters. Adjustments remain
        // visible because they never feed back into the camera's scale.
        const w = source.width + (target.width - source.width) * blend;
        const h = source.height + (target.height - source.height) * blend;
        const { copies, spread, angle } = settings;
        const radius = effect === 'echo' ? Math.min(w, h * 1.55) * spread : 0;
        const dx = radius * Math.cos(angle), dy = radius * Math.sin(angle);
        const compact = canvas.clientWidth < 600;
        const scale = camera.zoom * Math.min(
            width * (compact ? .86 : .755) / (w + Math.abs(dx)),
            Math.min(height * (compact ? .69 : .77), Math.max(.48 * height, height - 116 * dpr)) /
                (h + Math.abs(dy))
        );
        const echoes = [];
        for (let n = radius ? copies : 0; n > 0; n--) {
            echoes.push({ dx: dx * n / copies, dy: dy * n / copies });
        }
        const outline = effect === 'outline';
        view = {
            width, height, ink, paper, scale, outline, echoes,
            x: width / 2 + camera.x * dpr - scale * dx / 2,
            y: height / 2 + camera.y * dpr + scale * dy / 2,
            stroke: Math.max(dpr / scale, outline ? .01 : .0055)
        };
        const geometry = framePair(pair, blend);
        curves = geometry.curves;
        if (points?.length !== geometry.points.length) {
            points = geometry.points.map(() => ({ x: 0, y: 0 }));
            normals = createNormalsBuffer(points.length);
        }
        applyMorphFrame({
            basePoints: geometry.points, targetPoints: geometry.targetPoints, curves,
            currentPoints: points, normals, params: settings
        });
        drawPaper(paperCtx, points, curves, view, !paint);
        paint?.(points, curves, view, outline ? 4 : mode, flaws);
        nodesCtx.clearRect(0, 0, width, height);
        if (settings.guides) drawGuides(nodesCtx, pair.metrics, blend, view, dpr);
        if (skeleton) drawNodes(nodesCtx, points, curves, view, dpr);
        if (settings.playing || settings.isBreathing) invalidate();
    }

    function toggleEffects() {
        canvas.style.opacity = paint ? '1' : '0';
        document.getElementById('fallback').hidden = !!paint;
        const mode = document.getElementById('render-mode');
        mode.disabled = !paint;
        if (!paint) {
            mode.value = '0';
            mode.dispatchEvent(new Event('change'));
        }
        document.getElementById('show-flaws').disabled = !paint;
        invalidate();
    }
    canvas.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        paint = null;
        toggleEffects();
    });
    canvas.addEventListener('webglcontextrestored', () => {
        paint = createPainter(gl);
        toggleEffects();
    });
    toggleEffects();
    new ResizeObserver(invalidate).observe(canvas);
    window.addEventListener('resize', invalidate);

    return {
        invalidate,
        setPair(compiled) {
            pair = compiled;
            source = measure(pair.points);
            target = measure(pair.targetPoints);
            if (pair.fixedScale) {
                source = target = {
                    width: Math.max(source.width, target.width),
                    height: Math.max(source.height, target.height)
                };
            }
            camera.reset();
        },
        async exportFile(format, background) {
            if (!pair) throw new Error('Choose a specimen first.');
            if (frame !== null) {
                cancelAnimationFrame(frame);
                render(performance.now());
            }
            if (format === 'glif') {
                return new Blob([buildGlifXML(points, curves)], { type: 'application/xml' });
            }
            if (format === 'svg') {
                return new Blob([buildSVG(points, curves, { ...view, background })], { type: 'image/svg+xml' });
            }
            const image = document.createElement('canvas');
            image.width = view.width;
            image.height = view.height;
            const ctx = image.getContext('2d');
            if (background) {
                ctx.fillStyle = view.paper;
                ctx.fillRect(0, 0, view.width, view.height);
            }
            ctx.drawImage(backdrop, 0, 0);
            if (paint) ctx.drawImage(canvas, 0, 0);
            const blob = await new Promise(resolve => image.toBlob(resolve));
            if (!blob) throw new Error('PNG capture failed.');
            return blob;
        }
    };
}
