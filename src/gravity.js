import { linkProgram } from './engine.js';

const capacity = 128;

export const gravity = {
    id: 'gravity', title: 'Gravity', bake: true,
    font: 'syne', text: 'W', ink: '#ffda31', paper: '#241298',
    controls: [
        { label: 'Marbles', min: 12, max: capacity, step: 1, value: 74 },
        { label: 'Gravity', min: 0, max: 100, step: 1, value: 58, unit: '%' },
        { label: 'Bounce', min: 0, max: 100, step: 1, value: 86, unit: '%' }
    ],
    create: createGravity
};

const triangle = `#version 300 es
void main() {
    vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;

const field = `
uniform highp sampler2D u_field;
uniform vec2 u_span;
uniform float u_fit;

float distanceToType(vec2 p) {
    vec2 q = p / u_fit;
    vec2 rg = texture(u_field, .5 + q / u_span).rg;
    float d = .8 * (dot(rg, vec2(256., 1.)) / 257. - .5);
    return u_fit * (d + length(max(abs(q) - .5 * u_span, 0.)));
}

vec2 slope(vec2 p, float stepSize) {
    vec2 h = vec2(stepSize, 0.);
    return vec2(distanceToType(p + h.xy) - distanceToType(p - h.xy),
        distanceToType(p + h.yx) - distanceToType(p - h.yx));
}
`;

// One texel per pair of 16-bit coordinates. The two rows of each texture
// store positions and velocities without a float framebuffer extension.
const marbles = `
uniform highp sampler2D u_state;
uniform vec2 u_bounds;
uniform float u_size;

vec2 readState(int id, int row) {
    vec4 bytes = texelFetch(u_state, ivec2(id, row), 0);
    return (bytes.rb * 256. + bytes.ga) * (2. / 257.) - 1.;
}

float radius(int id) {
    float size = fract(.618034 * float(id) + .35);
    return u_size * (.012 + .018 * size * size);
}
`;

const simulation = `#version 300 es
precision highp float;
precision highp int;
${field}
${marbles}
uniform float u_dt, u_rebound;
uniform vec2 u_gravity;
uniform int u_count, u_previous;
out vec4 frag;

vec4 storeState(vec2 pair) {
    vec2 n = round(clamp(.5 * pair + .5, 0., 1.) * 65535.);
    return vec4(floor(n / 256.), mod(n, 256.)).xzyw / 255.;
}

void main() {
    int id = int(gl_FragCoord.x);
    float r = radius(id);
    vec2 bound = u_bounds - r;
    vec2 p, v;
    if (id >= u_previous) {
        // A low-discrepancy sequence scatters the first drops into the
        // counters as well as the white space around the drawing.
        vec2 seed = (float(id) + .5) * vec2(.75487766, .56984029);
        for (int j = 0; j < 8; ++j) {
            // Probe the central column first for narrow enclosed spaces.
            if (j == 0 && id < 3) p = vec2(0., float(id - 1) * .31 * u_fit);
            else p = (2. * fract(seed + float(j) * vec2(.397, .814)) - 1.) * bound;
            if (distanceToType(p) > r) break;
        }
        v = (fract(seed.yx * vec2(12.53, 17.32)) - .5) * 1.6;
    } else {
        p = readState(id, 0) * u_bounds;
        v = readState(id, 1) * 3.;
        vec2 dp = vec2(0.), dv = vec2(0.);
        for (int j = 0; j < u_count; ++j) {
            if (j == id) continue;
            vec2 delta = p - readState(j, 0) * u_bounds;
            float b = radius(j);
            float gap = dot(delta, delta);
            if (gap >= (r + b) * (r + b)) continue;
            // Resolve the same contact on both sides, using area as mass.
            float len = sqrt(gap);
            vec2 n = len > .000001 ? delta / len : vec2(id < j ? 1. : -1., 0.);
            float share = b*b / (r*r + b*b);
            float closing = min(0., dot(v - readState(j, 1) * 3., n));
            dp += n * share * (r + b - len);
            dv -= n * share * ((1. + u_rebound) * closing);
        }
        v += dv + u_dt * u_gravity;
        v *= min(1., 2. / max(length(v), .0001));
        // Stay on the current side of a hairline even if several nearby
        // impacts push in the same direction in this step.
        vec2 move = dp + u_dt * v;
        p += move * min(1., .94 * r / max(length(move), .00001));
    }
    float d = distanceToType(p);
    if (d < r) {
        vec2 n = normalize(slope(p, min(.002, .25 * r)) + .0000001);
        p += (r - d) * n;
        v -= (1. + u_rebound) * min(0., dot(v, n)) * n;
    }
    vec2 side = step(bound, abs(p)) * step(vec2(0.), p * v);
    v *= mix(vec2(1.), vec2(-u_rebound), side);
    p = clamp(p, -bound, bound);
    frag = storeState(gl_FragCoord.y < 1. ? p / u_bounds : v / 3.);
}`;

const board = `#version 300 es
precision highp float;
${field}
uniform vec2 u_screen;
uniform float u_unit;
uniform vec3 u_paper, u_ink;
out vec4 frag;

float fill(float d) {
    return 1. - smoothstep(-.6, .6, d * u_unit);
}

void main() {
    vec2 p = (gl_FragCoord.xy - .5 * u_screen) / u_unit;
    float d = distanceToType(p);
    vec2 grid = fract(p * 24. + .5) - .5;
    float dots = fill((length(grid) - .068) / 24.);
    vec3 paper = u_paper * (1.09 - .18 * min(1.4, dot(p, p)) + .06 * p.y);
    paper += (.035 + .12 * dots) * u_ink;

    // A pocket of shade under the bumper and a glossy chamfer on top.
    float side = distanceToType(p + vec2(-.008, .017));
    float drop = distanceToType(p + vec2(-.017, .039));
    paper *= 1. - .42 * (1. - smoothstep(-.014, .028, drop)) - .18 * exp(-48. * abs(d));
    vec3 shade = mix(.45 * u_ink, .37 * paper, .5);
    vec3 color = mix(paper, shade, fill(side));
    if (d < .002 + 1. / u_unit) {
        vec2 n = normalize(slope(p, .003) + .0000001);
        float light = dot(n, vec2(-.6, .8));
        float rim = smoothstep(-.013, .001, d);
        float shine = exp(-55. * pow(abs(p.y - .21 + p.x * .36), 2.));
        vec3 face = u_ink * (.98 + p.y * .28 + rim * light * .52);
        face += .14 * shine + .57 * rim * max(light, 0.);
        face = mix(face, .54 * shade, .85 * fill(abs(d + .023) - .0017));
        color = mix(color, face, fill(d));
    }
    frag = vec4(color, 1.);
}`;

const instanced = `#version 300 es
precision highp float;
${marbles}
uniform vec2 u_clip;
out vec2 uv;
flat out int index;

void main() {
    index = gl_InstanceID;
    vec2 p = readState(index, 0) * u_bounds;
    uv = 2. * (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.);
    gl_Position = vec4((p + uv * radius(index)) * u_clip, 0., 1.);
}`;

const glass = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 u_paper, u_ink;
in vec2 uv;
flat in int index;
out vec4 frag;

void main() {
    float r = length(uv);
    float px = fwidth(r) * .55;
    float cover = 1. - smoothstep(1. - px, 1. + px, r);
    float shadow = .70 * (1. - smoothstep(.44, 1.48, length(uv - vec2(.35, -.47))));
    vec3 n = vec3(uv, sqrt(max(0., 1. - r*r)));
    vec3 ray = reflect(vec3(0., 0., -1.), n);
    vec3 candy = index % 4 == 0 ? vec3(1., .15, .12) : index % 4 == 1 ? vec3(.09, .97, 1.) :
        index % 4 == 2 ? vec3(1., .39, .85) : vec3(.9, .94, 1.);
    candy = mix(candy, candy.brg, smoothstep(.24, .7, u_paper.r));
    candy = mix(candy, candy.gbr, smoothstep(.23, .68, u_ink.b));
    vec3 bead = candy * (.15 + .67 * smoothstep(-.25, .55, ray.y));
    bead += vec3(.92, .94, 1.) * smoothstep(.6, .88, dot(ray, vec3(-.56, .73, .39)));
    bead += .53 * candy * exp(-5. * abs(ray.y + .68));
    bead += .32 * mix(u_paper, u_ink, .7) * (1. - n.z);
    bead = mix(bead, vec3(.98, .99, 1.), smoothstep(.75, 1., r));
    float alpha = cover + shadow * (1. - cover);
    frag = vec4(bead * cover, alpha);
}`;

function createGravity(gl, _geometry, { texture, layout }) {
    const programs = [], states = [];
    function compile(vertex, fragment) {
        const linked = linkProgram(gl, vertex, fragment);
        programs.push(linked.program);
        return linked;
    }
    function dispose() {
        for (const { image, fbo } of states) {
            gl.deleteFramebuffer(fbo);
            gl.deleteTexture(image);
        }
        for (const program of programs) gl.deleteProgram(program);
    }

    let physics, background, bubbles;
    try {
        physics = compile(triangle, simulation);
        background = compile(triangle, board);
        bubbles = compile(instanced, glass);
        for (let i = 0; i < 2; i++) {
            const image = gl.createTexture(), fbo = gl.createFramebuffer();
            states.push({ image, fbo });
            gl.bindTexture(gl.TEXTURE_2D, image);
            gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, capacity, 2);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
            if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
                throw new Error('Could not allocate marble positions.');
            }
        }
    } catch (error) {
        dispose();
        throw error;
    } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    let read = 0, previous = 0, lastTime, lastAspect;
    function render({ width, height, margin = 0, time, ink, paper, down, pointer, params }) {
        const [count, force, bounce] = params;
        const unit = height - margin * 2;
        const aspect = width / unit;
        const fit = Math.min(.68, .78 * aspect / layout.aspect);
        const size = Math.max(.48, Math.min(1.3, Math.sqrt(aspect / 1.6)));
        // Use smaller steps for the narrow board's smaller radii.
        // Relax overlaps even on a paused board after a count or size change.
        const dt = Math.min(1 / 15, Math.max(down ? 1 / 120 : 0, time - (lastTime ?? time)));
        const settle = previous !== count || lastAspect !== aspect;
        const steps = Math.max(settle ? 6 : 0, Math.ceil(dt * 180 / size));
        const angle = down ? Math.atan2(pointer[0], -pointer[1]) :
            1.54 * Math.sin(1.52 * time) + 1.21 * Math.sin(.89 * time + .28);
        const g = force * .04;

        function use({ program, uniforms: u }) {
            gl.useProgram(program);
            gl.uniform2fv(u.u_span, layout.span);
            gl.uniform1f(u.u_fit, fit);
            gl.uniform2f(u.u_bounds, .48 * aspect, .47);
            gl.uniform1f(u.u_size, size);
            gl.uniform1i(u.u_field, 0);
            gl.uniform1i(u.u_state, 1);
            gl.uniform3fv(u.u_ink, ink);
            gl.uniform3fv(u.u_paper, paper);
            return u;
        }

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, states[read].image);
        if (steps) {
            const u = use(physics);
            gl.uniform1f(u.u_dt, dt / steps);
            gl.uniform1f(u.u_rebound, bounce * .01);
            gl.uniform2f(u.u_gravity, g * Math.sin(angle), -g * Math.cos(angle));
            gl.viewport(0, 0, count, 2);
            for (let i = 0; i < steps; ++i) {
                gl.uniform1i(u.u_count, Math.min(count, previous));
                gl.uniform1i(u.u_previous, previous);
                gl.bindFramebuffer(gl.FRAMEBUFFER, states[1 - read].fbo);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
                read = 1 - read;
                previous = count;
                gl.bindTexture(gl.TEXTURE_2D, states[read].image);
            }
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.viewport(0, 0, width, height);
        }
        lastTime = time;
        lastAspect = aspect;
        const u = use(background);
        gl.uniform2f(u.u_screen, width, height);
        gl.uniform1f(u.u_unit, unit);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.uniform2f(use(bubbles).u_clip, 2 / aspect, 2 * unit / height);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
        gl.disable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ZERO);
        gl.activeTexture(gl.TEXTURE0);
    }
    return { render, dispose };
}
