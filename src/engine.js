import { createPainter } from './renderer.js';
import { measure } from './specimens.js';

// The atlas contains the run, plus 40% of its height on every side.
// Use one isotropic scale so thin glyphs and very wide words keep their shape.
export function fieldLayout(geometry, limit = 1536) {
    const { width: w, height: h } = geometry.fieldBox ?? measure(geometry.points);
    const aspect = w / h;
    const span = aspect + .8;
    // Bound the amount of curve work on long and intricate inputs.
    const pixels = Math.min(1750000, 115000000 / geometry.curves.length);
    const em = Math.min(limit / Math.max(1.8, span), Math.sqrt(pixels / (span * 1.8)));
    const width = Math.min(limit, Math.ceil(em * span));
    const height = Math.min(limit, Math.ceil(em * 1.8));
    return {
        width, height, aspect, scale: em / h, range: h * .4,
        span: [width / em, height / em]
    };
}

const vertex = `#version 300 es
void main() {
    vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;

const prelude = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D u_field, u_fieldB;
uniform float u_aspectB;
uniform vec2 u_spanB;
uniform vec2 u_res, u_span, u_drag, u_pointer;
uniform float u_time, u_aspect, u_clock, u_margin;
uniform vec3 u_ink, u_paper, u_params;
uniform bool u_down, u_hover;
out vec4 frag;
float distanceAt(highp sampler2D field, vec2 span, vec2 q) {
    vec2 rg = texture(field, .5 + q / span).rg;
    float code = dot(rg, vec2(256.,1.)) / 257.;
    float outside = length(max(abs(q) - .5 * span, 0.));
    return .8 * (code - .5) + outside;
}
float sdf(vec2 q) { return distanceAt(u_field, u_span, q); }
float sdfB(vec2 q) { return distanceAt(u_fieldB, u_spanB, q); }
float aa(float d) {
    float w = max(.000001, fwidth(d) * .55);
    return 1. - smoothstep(-w, w, d);
}
`;

const output = `
void main() {
    vec2 p = (gl_FragCoord.xy - vec2(0., u_margin) - .5 * u_res) / u_res.y;
    frag = vec4(artwork(p), 1.);
}`;

export function linkProgram(gl, vertex, fragment) {
    const program = gl.createProgram();
    try {
        for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            gl.attachShader(program, shader);
            gl.deleteShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
        const uniforms = {};
        for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
            const { name } = gl.getActiveUniform(program, i);
            uniforms[name] = gl.getUniformLocation(program, name);
        }
        return { program, uniforms };
    } catch (error) {
        gl.deleteProgram(program);
        throw error;
    }
}

// Compile an effect once. A new word needs a fresh distance field, but moving
// lights, dragging a surface or editing colors requires only a single triangle.
export function createEngine(gl) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const paint = createPainter(gl);
    gl.bindVertexArray(null);
    if (!paint) throw new Error('Could not initialize the curve shader.');
    const programs = new Map();
    const texture = gl.createTexture();
    const framebuffer = gl.createFramebuffer();
    const limit = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 1536);
    let effect, layout, custom, textureB, layoutB;
    let source, photo;

    // Upload a local photo once, even if the type palette is edited.
    function bindPhoto(u, image) {
        if (source && source !== image) {
            gl.deleteTexture(photo);
            source = photo = null;
        }
        gl.uniform1f(u.u_imageAspect, image ? image.width / image.height : 0);
        if (!image) {
            gl.uniform1i(u.u_image, 0);
            return;
        }
        gl.activeTexture(gl.TEXTURE2);
        photo ??= gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, photo);
        if (source !== image) {
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
            try {
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
            } finally {
                gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
            }
            gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            source = image;
        }
        gl.uniform1i(u.u_image, 2);
    }

    function bake(geometry, target) {
        const layout = fieldLayout(geometry, limit);
        const { width, height } = layout;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, target);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
        try {
            if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
                throw new Error('The distance texture is unavailable.');
            }
            gl.bindVertexArray(vao);
            gl.disable(gl.BLEND);
            gl.disable(gl.DITHER);
            paint(geometry.points, geometry.curves, {
                ...layout, x: width / 2, y: height / 2, ink: '#000000', paper: '#ffffff', stroke: 0
            }, 5, false);
        } finally {
            gl.bindVertexArray(null);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }
        return layout;
    }

    return {
        setScene(scene, geometry) {
            custom?.dispose();
            custom = null;
            layoutB = null;
            if (scene.create) {
                const field = scene.bake ? { texture, layout: bake(geometry, texture) } : null;
                custom = scene.create(gl, geometry, field);
                return;
            }
            if (!programs.has(scene.id)) programs.set(scene.id, linkProgram(gl, vertex, prelude + scene.body + output));
            effect = programs.get(scene.id);
            layout = bake(geometry, texture);
            if (scene.dual) {
                if (!geometry.other) throw new Error('This experiment needs a second outline.');
                textureB ??= gl.createTexture();
                layoutB = bake(geometry.other, textureB);
            }
        },
        render(frame) {
            const { width, height, time, pointer, drag, down, params, ink, paper } = frame;
            gl.viewport(0, 0, width, height);
            if (custom) return custom.render(frame);
            const { program, uniforms: u } = effect;
            gl.useProgram(program);
            if (u.u_image) bindPhoto(u, frame.image);
            if (layoutB) {
                gl.activeTexture(gl.TEXTURE1);
                gl.bindTexture(gl.TEXTURE_2D, textureB);
                gl.uniform1i(u.u_fieldB, 1);
                gl.uniform2fv(u.u_spanB, layoutB.span);
                gl.uniform1f(u.u_aspectB, layoutB.aspect);
            }
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.uniform1i(u.u_field, 0);
            const margin = frame.margin ?? 0;
            gl.uniform1f(u.u_margin, margin);
            gl.uniform2f(u.u_res, width, height - 2 * margin);
            gl.uniform2fv(u.u_span, layout.span);
            gl.uniform1f(u.u_aspect, layout.aspect);
            gl.uniform1f(u.u_time, time);
            gl.uniform1f(u.u_clock, frame.clock ?? time);
            gl.uniform2fv(u.u_pointer, pointer);
            gl.uniform2fv(u.u_drag, drag);
            gl.uniform1i(u.u_down, down ? 1 : 0);
            gl.uniform1i(u.u_hover, frame.hover ? 1 : 0);
            gl.uniform3fv(u.u_ink, ink);
            gl.uniform3fv(u.u_paper, paper);
            gl.uniform3fv(u.u_params, params);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        },
        dispose() {
            custom?.dispose();
            for (const { program } of programs.values()) gl.deleteProgram(program);
            gl.deleteFramebuffer(framebuffer);
            gl.deleteTexture(texture);
            if (textureB) gl.deleteTexture(textureB);
            if (photo) gl.deleteTexture(photo);
            gl.deleteVertexArray(vao);
            paint.dispose();
        }
    };
}
