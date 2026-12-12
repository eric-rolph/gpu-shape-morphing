// WebGL 2.0 renderer, interactive camera controls, and Context2D vector skeleton overlay.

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
        u_time_loc: gl.getUniformLocation(program, 'u_time'),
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

export function initWebGL(canvas) {
    // preserveDrawingBuffer keeps the back buffer readable after compositing so the
    // PNG/SDF export's toBlob() doesn't capture a cleared (blank) frame.
    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true });

    if (!gl) {
        console.error('WebGL 2.0 not supported!');
        document.body.insertAdjacentHTML(
            'beforeend',
            '<div style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#f4f4f5;font-family:Inter,sans-serif;text-align:center;padding:24px;">' +
            '<p>This demo requires WebGL 2.0, which your browser or GPU does not support.</p></div>'
        );
        return null;
    }

    const pipeline = createGLPipeline(gl);
    if (!pipeline) return null;

    return { gl, program: pipeline.program, canvas };
}

export function startRenderer(state) {
    const canvas = document.getElementById('webgl-canvas');
    const context = initWebGL(canvas);
    if (!context) return null;
    const { gl } = context;
    let program = context.program;
    let uniforms = getUniformLocations(gl, program);
    let curveTex = createCurveTexture(gl, program, uniforms.u_curves_loc);
    let rafId = null;
    let contextLost = false;
    let lastTimeMs = null;
    let elapsed = 0;

    // UI Elements
    const weightXEl = document.getElementById('weight-x');
    const weightYEl = document.getElementById('weight-y');
    const slantEl = document.getElementById('slant');
    const tensionEl = document.getElementById('tension');
    const glyphBlendEl = document.getElementById('glyph-blend');
    const breathingEl = document.getElementById('breathing');
    const renderModeEl = document.getElementById('render-mode');
    const showFlawsEl = document.getElementById('show-flaws');
    const showSkeletonEl = document.getElementById('show-skeleton');

    const attachSliderUpdate = (el, valEl) => {
        const updateText = () => { valEl.innerText = parseFloat(el.value).toFixed(2); };
        el.addEventListener('input', updateText);
        el.addEventListener('change', updateText);
    };
    attachSliderUpdate(weightXEl, document.getElementById('weight-x-val'));
    attachSliderUpdate(weightYEl, document.getElementById('weight-y-val'));
    attachSliderUpdate(slantEl, document.getElementById('slant-val'));
    attachSliderUpdate(tensionEl, document.getElementById('tension-val'));
    attachSliderUpdate(glyphBlendEl, document.getElementById('glyph-blend-val'));

    // Per-frame upload scratch: two RGBA32F rows of up to MAX_CURVES texels each
    const curveTexData = createCurveTextureBuffer(MAX_CURVES);
    const kinksArray = new Float32Array(MAX_CURVES);
    let normals = createNormalsBuffer(state.currentPoints.length);

    // Pan & Zoom Camera State
    let camZoom = 1.0;
    let camOffsetX = 0.0;
    let camOffsetY = 0.0;
    let isDragging = false;
    let lastMouse = { x: 0, y: 0 };

    // The shader maps the viewport so that the screen height always spans 2.5
    // logical units, so one CSS pixel of mouse travel = 2.5 / clientHeight units.
    const uvPerPixel = () => 2.5 / Math.max(canvas.clientHeight, 1);

    window.addEventListener('mousedown', (e) => {
        if (e.button !== 0 || e.target !== canvas) return;
        isDragging = true;
        lastMouse = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('mouseup', () => { isDragging = false; });
    window.addEventListener('mousemove', (e) => {
        if (isDragging) {
            const s = uvPerPixel();
            camOffsetX += (e.clientX - lastMouse.x) * s;
            camOffsetY -= (e.clientY - lastMouse.y) * s;
            lastMouse = { x: e.clientX, y: e.clientY };
        }
    });
    // Bound to the canvas (not window) so the wheel does nothing over the UI panel
    canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
        const newZoom = Math.max(0.1, Math.min(camZoom * zoomFactor, 50.0));

        // Zoom about the cursor: keep the world point under the pointer fixed
        const rect = canvas.getBoundingClientRect();
        const s = uvPerPixel();
        const ux = (e.clientX - rect.left - rect.width / 2) * s;
        const uy = (rect.height / 2 - (e.clientY - rect.top)) * s;
        const ratio = newZoom / camZoom;
        camOffsetX = ux - (ux - camOffsetX) * ratio;
        camOffsetY = uy - (uy - camOffsetY) * ratio;
        camZoom = newZoom;
    }, { passive: false });

    const overlayCanvas = document.getElementById('overlay-canvas');
    const overlayCtx = overlayCanvas.getContext('2d');

    function render(timeMs) {
        if (contextLost || gl.isContextLost()) {
            rafId = null;
            return;
        }

        if (lastTimeMs === null) {
            lastTimeMs = timeMs;
        }
        const dt = Math.min(Math.max((timeMs - lastTimeMs) / 1000, 0), 0.1);
        lastTimeMs = timeMs;
        elapsed = (elapsed + dt) % (Math.PI * 200);
        const time = elapsed;

        // Resize handler — render at device resolution (capped at 2x) for crisp
        // edges on HiDPI displays; the canvases stay at 100vw/100vh CSS size.
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const pxWidth = Math.max(1, Math.round(window.innerWidth * dpr));
        const pxHeight = Math.max(1, Math.round(window.innerHeight * dpr));
        if (canvas.width !== pxWidth || canvas.height !== pxHeight) {
            canvas.width = pxWidth;
            canvas.height = pxHeight;
            overlayCanvas.width = pxWidth;
            overlayCanvas.height = pxHeight;
            gl.viewport(0, 0, canvas.width, canvas.height);
        }

        // Handle dynamic dataset sizing from UFO/font import dropzone
        if (state.currentPoints.length !== state.basePoints.length) {
            state.currentPoints = state.basePoints.map(p => ({ x: p.x, y: p.y }));
        }
        if (normals.length !== state.basePoints.length) {
            normals = createNormalsBuffer(state.basePoints.length);
        }

        const weightX = parseFloat(weightXEl.value);
        const weightY = parseFloat(weightYEl.value);
        const slant = parseFloat(slantEl.value);
        const tension = parseFloat(tensionEl.value);
        const glyphBlend = parseFloat(glyphBlendEl.value);
        const isBreathing = breathingEl.checked;
        const renderMode = parseInt(renderModeEl.value, 10);
        const showFlaws = showFlawsEl.checked;

        applyMorphFrame({
            basePoints: state.basePoints,
            targetPoints: state.morphTargetPoints,
            curves: state.curvesDef,
            currentPoints: state.currentPoints,
            normals,
            params: { glyphBlend, tension, weightX, weightY, slant, isBreathing, time }
        });

        detectKinks(state.currentPoints, state.curvesDef, showFlaws, kinksArray);

        const numCurves = state.curvesDef.length;
        const packed = packCurveTextureData(state.currentPoints, state.curvesDef, kinksArray, curveTexData);

        gl.useProgram(program);

        if (numCurves > 0) {
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, curveTex);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, numCurves, 2, gl.RGBA, gl.FLOAT, packed);
        }

        gl.uniform1i(uniforms.u_num_curves_loc, numCurves);
        gl.uniform1i(uniforms.u_render_mode_loc, renderMode);
        gl.uniform1i(uniforms.u_show_flaws_loc, showFlaws ? 1 : 0);

        gl.uniform2f(uniforms.u_resolution_loc, canvas.width, canvas.height);
        gl.uniform1f(uniforms.u_time_loc, time);

        gl.uniform2f(uniforms.u_offset_loc, camOffsetX, camOffsetY);
        gl.uniform1f(uniforms.u_zoom_loc, camZoom);

        // Draw fullscreen quad
        gl.drawArrays(gl.TRIANGLES, 0, 6);

        // --- DRAW OVERLAY SKELETON ---
        overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
        if (showSkeletonEl.checked) {
            const hw = overlayCanvas.width / 2;
            const hh = overlayCanvas.height / 2;
            // Exact inverse of the shader mapping: uv spans 2.5 units over the
            // canvas height, and the aspect correction means the x scale is the
            // same height-derived factor.
            const pxPerUv = overlayCanvas.height / 2.5;

            const toScreen = (pt) => {
                const mappedX = pt.x * camZoom + camOffsetX;
                const mappedY = pt.y * camZoom + camOffsetY;
                return {
                    x: hw + mappedX * pxPerUv,
                    y: hh - mappedY * pxPerUv
                };
            };

            overlayCtx.lineWidth = 1.5 * dpr;
            overlayCtx.strokeStyle = 'rgba(168, 85, 247, 0.4)';
            overlayCtx.beginPath();
            for (let i = 0; i < state.curvesDef.length; i++) {
                const p0 = toScreen(state.currentPoints[state.curvesDef[i][0]]);
                const p1 = toScreen(state.currentPoints[state.curvesDef[i][1]]);
                const p2 = toScreen(state.currentPoints[state.curvesDef[i][2]]);
                overlayCtx.moveTo(p0.x, p0.y);
                overlayCtx.lineTo(p1.x, p1.y);
                overlayCtx.lineTo(p2.x, p2.y);
            }
            overlayCtx.stroke();

            for (let i = 0; i < state.currentPoints.length; i++) {
                const p = toScreen(state.currentPoints[i]);
                overlayCtx.fillStyle = '#6366f1';
                overlayCtx.beginPath();
                overlayCtx.arc(p.x, p.y, 4 * dpr, 0, Math.PI * 2);
                overlayCtx.fill();
            }
        }

        rafId = requestAnimationFrame(render);
    }

    canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        contextLost = true;
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
    });

    canvas.addEventListener('webglcontextrestored', () => {
        const pipeline = createGLPipeline(gl);
        if (!pipeline) return;
        program = pipeline.program;
        context.program = program;
        uniforms = getUniformLocations(gl, program);
        curveTex = createCurveTexture(gl, program, uniforms.u_curves_loc);
        gl.viewport(0, 0, canvas.width, canvas.height);
        contextLost = false;
        lastTimeMs = null;
        if (rafId === null) {
            rafId = requestAnimationFrame(render);
        }
    });

    rafId = requestAnimationFrame(render);
    return context;
}
