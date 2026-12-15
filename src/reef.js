import { linkProgram } from './engine.js';

export const reef = {
    id: 'reef', title: 'Living ink', text: '&', font: 'bagelfatone',
    ink: '#ffbd55', paper: '#140e31', bake: true,
    controls: [
        { label: 'Growth', min: 0, max: 100, step: 1, value: 54, unit: '%' },
        { label: 'Relief', min: 0, max: 100, step: 1, value: 75, unit: '%' },
        { label: 'Brush size', min: 0, max: 100, step: 1, value: 41, unit: '%' }
    ],
    create: createReef
};

const vertex = `#version 300 es
out vec2 uv;
void main() {
    uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(uv * 2. - 1., 0., 1.);
}`;

const header = `#version 300 es
precision highp float;
uniform highp sampler2D field, state;
uniform vec2 span, domain;
in vec2 uv;
out vec4 frag;

float contour(vec2 p) {
    vec2 d = texture(field, .5 + p / span).rg;
    return .8 * (dot(d, vec2(256., 1.)) / 257. - .5) + length(max(abs(p) - .5 * span, 0.));
}

// Both concentrations fit in one RGBA8 pixel. Keep sub-byte changes from
// one iteration to the next without requiring a floating-point framebuffer.
vec2 readState(vec2 q) {
    vec4 ab = texture(state, q);
    return (256. * ab.rg + ab.ba) / 257.;
}

float hash(vec2 p) {
    vec3 h = fract(p.xyx * vec3(.1031, .1030, .0973));
    h += dot(h, h.yzx + 33.33);
    return fract((h.x + h.y) * h.z);
}
`;

const chemistry = `
uniform bool seed, paused;
uniform float growth, radius, time;
uniform vec4 stroke;

float noise(vec2 p) {
    vec2 i = floor(p), f = smoothstep(vec2(0.), vec2(1.), fract(p));
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x),
               mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}

void main() {
    vec2 p = (uv - .5) * domain;
    float d = contour(p);
    vec2 ab = vec2(1., 0.);
    if (d < .021) {
        if (paused) {
            ab = readState(uv);
        } else if (seed) {
            vec2 q = gl_FragCoord.xy * .173;
            float n = noise(q) * .72 + noise(mat2(.3, -.82, .82, .3) * q) * .28;
            ab += vec2(-.65, .61) * smoothstep(.57, .74, n);
        } else {
            // Gray-Scott kinetics with a five-point Laplacian. The reacting
            // species diffuses more slowly than its food.
            vec2 stepUV = 1. / vec2(textureSize(state, 0));
            ab = readState(uv);
            vec2 lap = readState(uv + vec2(stepUV.x, 0.)) + readState(uv - vec2(stepUV.x, 0.))
                     + readState(uv + vec2(0., stepUV.y)) + readState(uv - vec2(0., stepUV.y)) - 4. * ab;
            float wave = sin(8. * p.x + time * 1.2 + 3. * sin(9. * p.y - time));
            float feed = mix(.028, .048, growth) + .003 * wave;
            float kill = mix(.061, .059, growth) - .0009 * wave;
            float reaction = ab.x * ab.y * ab.y;
            ab += vec2(.2, .09) * lap + vec2(feed * (1. - ab.x) - reaction, reaction - (feed + kill) * ab.y);
        }

        if (radius > 0.) {
            vec2 v = stroke.zw - stroke.xy;
            vec2 q = p - stroke.xy;
            q -= v * clamp(dot(q, v) / max(.000001, dot(v, v)), 0., 1.);
            float weight = 1. - smoothstep(.05, 1., length(q) / radius);
            ab = mix(ab, vec2(.32, .73), weight);
        }
        if (!paused) ab = mix(ab, vec2(1., 0.), smoothstep(.009, .021, d));
    }
    vec2 code = floor(clamp(ab, 0., 1.) * 65535. + .5);
    frag = vec4(floor(code / 256.), mod(code, 256.)) / 255.;
}`;

const surface = `
uniform vec3 ink, paper;
uniform vec2 size;
uniform float fit, relief, time;

void main() {
    vec2 p = (uv - .5) * size / fit;
    float d = contour(p);
    vec2 grad = vec2(dFdx(d), dFdy(d)) * fit;
    float shimmer = .5 + .5 * sin(5. * p.y - 1.8 * p.x + time * 1.6);
    vec3 bloom = mix(ink.gbr * ink.gbr, ink * ink, .1 + .62 * shimmer);
    vec3 tint = mix(vec3(1.), bloom, .27);
    vec3 bg = paper + (.034 * ink + .065 * bloom) * exp(-max(0., d) * 17.);
    float pixel = .7 / fit;
    if (d > pixel) {
        frag = vec4(bg, 1.);
        return;
    }

    vec2 q = .5 + p / domain;
    vec2 cell = 1. / vec2(textureSize(state, 0));
    vec2 ab = readState(q);
    vec2 slope = vec2(
        readState(q + vec2(cell.x, 0.)).y - readState(q - vec2(cell.x, 0.)).y,
        readState(q + vec2(0., cell.y)).y - readState(q - vec2(0., cell.y)).y);
    float rim = smoothstep(-.025, 0., d);
    vec3 normal = normalize(vec3(relief * (grad * rim * 1.9 - slope * 8.), 1.));
    vec3 light = normalize(vec3(-.5 + .32 * sin(time), .75, .8));
    float diffuse = .5 + .5 * dot(normal, light);
    float specular = pow(max(0., dot(normal, normalize(light + vec3(0., 0., 1.)))), 38.);
    float heat = smoothstep(.075, .36, ab.y);
    vec3 dark = mix(.38 * bloom, .5 * paper, .43);
    vec3 base = mix(dark, .68 * bloom, smoothstep(.0, .09, ab.y));
    vec3 body = mix(base, ink, heat);
    // Fade the fine rings when their spacing falls below a pixel.
    float frequency = 83. * length(slope) / (2. * cell.y * domain.y * fit);
    float band = cos(83. * ab.y + 6. * ab.x) * (1. - smoothstep(1., 3.4, frequency));
    float gloss = pow(1. - normal.z, 2.);
    body *= .025 + 1.14 * diffuse + .16 * band * sin(3.14 * heat);
    body = mix(body, .96 * ink, smoothstep(-.004, .0, d));
    body += tint * .78 * specular;
    body += .66 * gloss * bloom;
    body += .032 * (hash(gl_FragCoord.xy) - .5);
    frag = vec4(mix(body, bg, smoothstep(-pixel, pixel, d)), 1.);
}`;

function createReef(gl, geometry, { texture, layout }) {
    // Simulate in type space. Resizing the preview never erases a brush stroke.
    const density = Math.min(240, 465 / layout.aspect);
    const w = Math.ceil((layout.aspect + .1) * density);
    const h = Math.ceil(1.1 * density);
    const targets = [];
    let update, paint;
    function dispose() {
        for (const target of targets) {
            gl.deleteFramebuffer(target.buffer);
            gl.deleteTexture(target.image);
        }
        if (update) gl.deleteProgram(update.program);
        if (paint) gl.deleteProgram(paint.program);
    }
    function createPass(source) {
        const { program, uniforms } = linkProgram(gl, vertex, header + source);
        return { program, ...uniforms };
    }
    try {
        update = createPass(chemistry);
        paint = createPass(surface);
        for (const pass of [update, paint]) {
            gl.useProgram(pass.program);
            gl.uniform1i(pass.field, 0);
            gl.uniform1i(pass.state, 1);
            gl.uniform2fv(pass.span, layout.span);
            gl.uniform2f(pass.domain, w / density, h / density);
        }
        for (let i = 0; i < 2; ++i) {
            const image = gl.createTexture(), buffer = gl.createFramebuffer();
            targets.push({ image, buffer });
            gl.bindTexture(gl.TEXTURE_2D, image);
            gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
            if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
                throw new Error('Cannot allocate the reaction textures.');
            }
        }
    } catch (error) {
        dispose();
        throw error;
    } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.useProgram(null);
    }

    let read = 0, lastTime, previous, remaining = 0;
    return {
        render({ width, height, margin = 0, time, down, pointer = [0, 0], ink, paper, params }) {
            const unit = height - 2 * margin;
            const fit = Math.min(unit * .80, width * .82 / layout.aspect);
            const at = pointer.map(v => v * unit / fit);
            const [growth, relief, radius] = params;
            const first = lastTime === undefined;
            // Begin with developed cells even for a still print. Leave the
            // fractional part for the next frame at high refresh rates.
            remaining += first ? 110 : Math.min(12, 136 * Math.max(0, time - lastTime));
            const steps = Math.floor(remaining);
            remaining -= steps;
            lastTime = time;

            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, targets[read].image);
            gl.useProgram(update.program);
            gl.uniform1f(update.growth, growth * .01);
            gl.uniform1f(update.time, time);
            gl.uniform1i(update.paused, steps ? 0 : 1);
            gl.uniform4f(update.stroke, ...(previous || at), ...at);
            gl.viewport(0, 0, w, h);
            // Always permit a stroke when paused. Apply it only on the last pass.
            const count = Math.max(down ? 1 : 0, steps);
            for (let i = 0; i < count; ++i) {
                gl.uniform1i(update.seed, first && !i ? 1 : 0);
                gl.uniform1f(update.radius, down && i === count - 1 ? .012 + .0016 * radius : 0);
                read = 1 - read;
                gl.bindFramebuffer(gl.FRAMEBUFFER, targets[read].buffer);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
                gl.bindTexture(gl.TEXTURE_2D, targets[read].image);
            }
            previous = down ? at : null;

            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.viewport(0, 0, width, height);
            gl.useProgram(paint.program);
            gl.uniform2f(paint.size, width, height);
            gl.uniform1f(paint.fit, fit);
            gl.uniform1f(paint.relief, relief * .01);
            gl.uniform1f(paint.time, time);
            gl.uniform3fv(paint.ink, ink);
            gl.uniform3fv(paint.paper, paper);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            gl.bindTexture(gl.TEXTURE_2D, null);
            gl.activeTexture(gl.TEXTURE0);
            gl.useProgram(null);
        },
        dispose
    };
}
