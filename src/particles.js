import { glyphPath } from './glyph-io.js';

export const particles = {
    id: 'particles', title: 'Particle field', text: 'Nuit', font: 'grenzegotisch',
    ink: '#4cffe0', paper: '#100c20',
    controls: [
        { label: 'Dot size', min: 0, max: 100, step: 1, value: 61, unit: '%' },
        { label: 'Flow', min: 0, max: 100, step: 1, value: 49, unit: '%' },
        { label: 'Brush radius', min: 0, max: 100, step: 1, value: 45, unit: '%' }
    ],
    create: createParticles
};

// Rasterize the actual quadratic contours once. Keep a separate pool of rim
// samples so particles can stream off fine strokes as well as heavy stems.
function seedGlyph({ points, curves }) {
    let width = 0, height = 0;
    for (const p of points) {
        width = Math.max(width, 2 * Math.abs(p.x));
        height = Math.max(height, 2 * Math.abs(p.y));
    }
    const scale = 1100 / Math.max(width, height);
    const mask = document.createElement('canvas');
    const w = mask.width = Math.ceil(width * scale) + 4;
    const h = mask.height = Math.ceil(height * scale) + 4;
    const ctx = mask.getContext('2d');
    ctx.setTransform(scale, 0, 0, -scale, w / 2, h / 2);
    ctx.fill(new Path2D(glyphPath(points, curves)));
    const pixels = ctx.getImageData(0, 0, w, h).data;
    const body = new Uint32Array(w * h);
    const rim = [];
    let inside = 0;
    for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] < 128) continue;
        const at = i >> 2;
        body[inside++] = at;
        if (Math.min(pixels[i - 4], pixels[i + 4], pixels[i - 4 * w], pixels[i + 4 * w]) < 128) {
            rim.push(at);
        }
    }
    if (!inside) throw new Error('Choose a glyph with a filled outline.');

    // A stable seed keeps the thumbnail, editor and export in agreement.
    let seed = 72439;
    const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
    const count = Math.max(5000, Math.min(85000, Math.round(inside * .24)));
    const homes = new Float32Array(count * 4);
    for (let i = 0; i < homes.length; i += 4) {
        const edge = random() < .17;
        const at = edge ? rim[Math.floor(random() * rim.length)] : body[Math.floor(random() * inside)];
        homes[i] = (at % w + random() - w / 2) / scale;
        homes[i + 1] = (h / 2 - Math.floor(at / w) - random()) / scale;
        homes[i + 2] = random();
        homes[i + 3] = (edge ? -1 : 1) * random();
    }
    return { homes, count, width, height, spacing: Math.sqrt(inside / count) / scale };
}

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 a_home;
layout(location=1) in vec4 a_motion;
uniform vec2 u_scale;
uniform vec2 u_clock;
uniform vec3 u_controls;
uniform vec4 u_segment;
uniform vec3 u_ink;
out vec4 nextMotion;
out vec4 color;
out vec2 sizes;

vec2 current(vec2 p, float t) {
    vec2 v = sin(p.yx * vec2(13., -12.) + vec2(t, t * .7));
    return v + .56 * cos(p.yx * vec2(29., 34.) - vec2(t * .9, t * .5) + v.yx);
}

void main() {
    float t = u_clock.x;
    float dt = u_clock.y;
    float seed = a_home.z;
    float phase = 6.2831853 * seed;
    bool edge = a_home.w < 0.;
    float cloud = pow(abs(a_home.w), edge ? 1.4 : 12.);
    float flow = u_controls.y;
    vec2 p = a_home.xy;

    // Follow curved streamlines. The body moves only slightly while loose
    // grains peel away from the edges, then curl back into the drawing.
    float excursion = flow * (.003 + cloud * (.35 + .20 * sin(phase + t)));
    for (int i = 0; i < 5; i++) p += current(p, t * .33) * (excursion / 5.);
    p += flow * (.003 + cloud * .018) * vec2(cos(phase * 7. + t), sin(phase * 11. - t * .8));

    // Transform feedback retains displacement and velocity on the GPU.
    // Sweep the brush over the whole segment between two pointer events.
    vec2 offset = a_motion.xy;
    vec2 velocity = a_motion.zw;
    float radius = u_controls.z;
    if (radius > 0. && dt > 0.) {
        vec2 sweep = u_segment.zw - u_segment.xy;
        vec2 delta = p + offset - u_segment.xy;
        float along = clamp(dot(delta, sweep) / max(dot(sweep, sweep), .000001), 0., 1.);
        delta -= sweep * along;
        float influence = 1. - smoothstep(0., radius, length(delta));
        vec2 dir = delta / max(.005, length(delta));
        vec2 eddy = current(p * 2.8 + offset, t);
        vec2 gust = 1.1 * dir + 1.25 * vec2(-dir.y, dir.x) + eddy + vec2(cos(phase), sin(phase));
        velocity += influence * (dt * (7. + 17. * seed) * gust + 3.3 * sweep);
    }
    velocity -= ((15. + 22. * seed) * offset + 5.6 * velocity) * dt;
    offset += velocity * dt;
    nextMotion = vec4(offset, velocity);
    gl_Position = vec4((p + offset) * u_scale, 0., 1.);

    float shimmer = .5 + .5 * sin(phase * 35. + t * 1.8);
    float heat = max(min(.8, length(velocity) * .33), pow(seed, 20.) * shimmer);
    float currentLight = .5 + .3 * sin(15. * p.y + 3. * sin(p.x * 6. + t)) + .2 * cos(p.x * 16. - t);
    float light = clamp(currentLight + seed * .44 - .22 + heat, 0., 1.);
    // Make motion visible even in a still. Fine grains peeling off the
    // outline refract into the complementary color before cooling again.
    vec3 ink = u_ink * mix(vec3(.22, .38, 1.06), vec3(1.46, 1.07, .78), light);
    float flare = smoothstep(.12, .42, cloud * (.44 + flow) + .23 * heat);
    vec3 spark = mix(vec3(.98, .24, .46), u_ink.brg, .42);
    ink = mix(ink, spark, flare);
    color = vec4(mix(ink, vec3(1.), heat * .87), (.69 + shimmer * .31) * (1. - cloud * .22));
    float radiusPx = max(.29, u_controls.x * (.29 + seed * .32 + .54 * heat));
    gl_PointSize = max(2., ceil(radiusPx * 5. + 1.));
    sizes = vec2(radiusPx, gl_PointSize);
}`;

const fragment = `#version 300 es
precision highp float;
in vec4 color;
in vec2 sizes;
out vec4 fragColor;
void main() {
    float r = sizes.x;
    float d = length(gl_PointCoord - .5) * sizes.y;
    float dotAlpha = 1. - smoothstep(r - .55, r + .55, d);
    float halo = 1. - smoothstep(.3 * r, r * 2.5, d);
    fragColor = vec4(color.rgb, color.a * (dotAlpha + .21 * halo));
}`;

function createProgram(gl) {
    const program = gl.createProgram();
    try {
        for (const [kind, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
            const shader = gl.createShader(kind);
            gl.shaderSource(shader, code);
            gl.compileShader(shader);
            gl.attachShader(program, shader);
            gl.deleteShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        }
        gl.transformFeedbackVaryings(program, ['nextMotion'], gl.INTERLEAVED_ATTRIBS);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
        return program;
    } catch (error) {
        gl.deleteProgram(program);
        throw error;
    }
}

function createParticles(gl, geometry) {
    const { homes, ...field } = seedGlyph(geometry);
    const program = createProgram(gl);
    const uniform = name => gl.getUniformLocation(program, 'u_' + name);
    const scale = uniform('scale'), clock = uniform('clock'), inkColor = uniform('ink');
    const controls = uniform('controls'), segment = uniform('segment');
    const home = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, home);
    gl.bufferData(gl.ARRAY_BUFFER, homes, gl.STATIC_DRAW);

    // Alternate read/write motion buffers. Each frame is a single point draw.
    const feedback = gl.createTransformFeedback();
    const states = [0, 1].map(() => {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const motion = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, motion);
        gl.bufferData(gl.ARRAY_BUFFER, homes.byteLength, gl.DYNAMIC_COPY);
        for (const [index, buffer] of [home, motion].entries()) {
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.enableVertexAttribArray(index);
            gl.vertexAttribPointer(index, 4, gl.FLOAT, false, 0, 0);
        }
        return { vao, motion };
    });
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    let read = 0, lastTime, lastPoint;

    return {
        render({ width, height, time, params, pointer = [0, 0], down, ink, paper, margin = 0 }) {
            const unit = height - 2 * margin;
            const fit = Math.min(.79 * width / field.width, .65 * unit / field.height);
            // A paused frame can still be sculpted with a deliberate brush stroke.
            const dt = Math.min(.05, Math.max(down ? 1 / 120 : 0, time - (lastTime ?? time)));
            const [size, flow, radius] = params;
            const at = pointer.map(x => x * unit / fit);
            gl.viewport(0, 0, width, height);
            gl.clearColor(...paper, 1);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.useProgram(program);
            gl.uniform2f(scale, 2 * fit / width, 2 * fit / height);
            gl.uniform2f(clock, time, dt);
            gl.uniform3fv(inkColor, ink);
            gl.uniform3f(controls, field.spacing * fit * (.24 + size * .019), flow * .01,
                down ? .07 + radius * .0042 : 0);
            gl.uniform4f(segment, ...(lastPoint || at), ...at);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.bindVertexArray(states[read].vao);
            gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, feedback);
            gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, states[1 - read].motion);
            gl.beginTransformFeedback(gl.POINTS);
            gl.drawArrays(gl.POINTS, 0, field.count);
            gl.endTransformFeedback();
            gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
            gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
            gl.bindVertexArray(null);
            gl.disable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ZERO);
            gl.useProgram(null);
            read = 1 - read;
            lastTime = time;
            lastPoint = down ? at : null;
        },
        dispose() {
            for (const { vao, motion } of states) {
                gl.deleteVertexArray(vao);
                gl.deleteBuffer(motion);
            }
            gl.deleteBuffer(home);
            gl.deleteTransformFeedback(feedback);
            gl.deleteProgram(program);
        }
    };
}
