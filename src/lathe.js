import { measure } from './specimens.js';
import { linkProgram } from './engine.js';

export const lathe = {
    id: 'lathe', title: 'Rose engine', text: '8', font: 'bodonimoda',
    ink: '#085c50', paper: '#fff5cd',
    controls: [
        { label: 'Turns per letter height', min: 8, max: 68, step: 1, value: 44 },
        { label: 'Pen throw', min: 5, max: 100, step: 1, value: 54, unit: '%' },
        { label: 'Lobes', min: 1, max: 16, step: 1, value: 5 }
    ],
    create: createLathe
};

// Move the center of the pen at constant speed along each closed contour.
// Even a straight stem must be sampled often enough for the little loops.
// Round the number of turns on each circuit so the last loop closes cleanly.
export function tracks({ points, curves }) {
    const { width, height } = measure(points);
    const paths = [];
    let last, path;
    for (const indices of curves) {
        const [a, b, c] = indices.map(i => points[i]);
        if (!last || a.x !== last.x || a.y !== last.y) {
            path = [{ x: a.x / height, y: a.y / height, along: 0 }];
            paths.push(path);
        }
        last = c;
        for (let j = 1; j <= 12; j++) {
            const t = j / 12, r = 1 - t;
            const x = (r*r*a.x + 2*r*t*b.x + t*t*c.x) / height;
            const y = (r*r*a.y + 2*r*t*b.y + t*t*c.y) / height;
            const prev = path.at(-1);
            const length = Math.hypot(x - prev.x, y - prev.y);
            if (length) path.push({ x, y, along: prev.along + length });
        }
    }
    return { paths: paths.filter(path => path.length > 1), aspect: width / height };
}

function sample({ paths }, turns) {
    // Limit the work on a very long or intricate imported outline.
    const total = paths.reduce((n, path) => n + path.at(-1).along, 0);
    const rate = Math.min(turns, 3600 / total);
    return paths.map(path => {
        const length = path.at(-1).along;
        const loops = Math.max(4, Math.round(length * rate));
        const count = loops * 32;
        const samples = new Float32Array((count + 1) * 4);
        let j = 1;
        for (let i = 0; i < count; i++) {
            const distance = length * i / count;
            while (j < path.length - 1 && path[j].along < distance) j++;
            const a = path[j - 1], b = path[j];
            const f = (distance - a.along) / (b.along - a.along);
            const angle = 2 * Math.PI * (i % 32) / 32;
            samples.set([a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, angle, 2 * Math.PI * i / count], i * 4);
        }
        samples.set(samples.subarray(0, 4), count * 4);
        return samples;
    });
}

function motion({ time, drag, params }) {
    return [time * .74 + drag[0] * 6, Math.min(.18, Math.max(.008, .0015 * params[1] + drag[1] * .16)), params[2]];
}

// Draw a narrow, antialiased ribbon per pen segment. The input is shared
// by the two pens, including the arc-length and wheel-angle coordinates.
const vertex = `#version 300 es
layout(location=0) in vec4 start;
layout(location=1) in vec4 finish;
uniform vec2 size;
uniform vec3 drive;
uniform float zoom, pen;
out float distancePx;
vec2 nib(vec4 v) {
    float rose = v.w * drive.z + pen * drive.x;
    float r = drive.y * (.71 + .27 * cos(rose) + .16 * pen);
    float a = v.z * pen + drive.x + .5 * sin(rose);
    return v.xy + vec2(cos(a), sin(a)) * r;
}
void main() {
    vec2 a = nib(start), b = nib(finish);
    vec2 d = b - a;
    vec2 normal = vec2(-d.y, d.x) / max(.000001, length(d));
    distancePx = gl_VertexID % 2 == 0 ? -1.12 : 1.12;
    vec2 q = (gl_VertexID < 2 ? a : b) * zoom + distancePx * normal;
    gl_Position = vec4(2. * q / size, 0., 1.);
}`;
const fragment = `#version 300 es
precision highp float;
in float distancePx;
uniform vec3 ink;
uniform float opacity;
out vec4 frag;
void main() {
    frag = vec4(ink, opacity * (1. - smoothstep(.05, .95, abs(distancePx))));
}`;

function createLathe(gl, geometry) {
    const drawing = tracks(geometry);
    const { program, uniforms: u } = linkProgram(gl, vertex, fragment);
    const vao = gl.createVertexArray(), buffer = gl.createBuffer();
    let previous, runs;
    return {
        render(frame) {
            const { width, height, margin = 0, params, paper, ink } = frame;
            const drive = motion(frame);
            const extra = 2.4 * drive[1];
            const zoom = Math.min(.85 * width / (drawing.aspect + extra), .82 * (height - 2 * margin) / (1 + extra));
            gl.clearColor(...paper, 1);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.useProgram(program);
            gl.bindVertexArray(vao);
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            if (previous !== params[0]) {
                previous = params[0];
                runs = sample(drawing, previous);
                gl.bufferData(gl.ARRAY_BUFFER, runs.reduce((n, r) => n + r.byteLength, 0), gl.STATIC_DRAW);
                let offset = 0;
                for (const run of runs) {
                    gl.bufferSubData(gl.ARRAY_BUFFER, offset, run);
                    offset += run.byteLength;
                }
            }
            gl.uniform2f(u.size, width, height);
            gl.uniform1f(u.zoom, zoom);
            gl.uniform3fv(u.drive, drive);
            gl.uniform1f(u.opacity, Math.min(.96, .44 + zoom * .00084));
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            for (const pen of [1, -1]) {
                gl.uniform1f(u.pen, pen);
                gl.uniform3fv(u.ink, pen === 1 ? ink : [ink[2], ink[0], ink[1]]);
                let offset = 0;
                for (const run of runs) {
                    for (let i = 0; i < 2; i++) {
                        gl.enableVertexAttribArray(i);
                        gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 16, offset + i * 16);
                        gl.vertexAttribDivisor(i, 1);
                    }
                    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, run.length / 4 - 1);
                    offset += run.byteLength;
                }
            }
            gl.disable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ZERO);
            gl.bindBuffer(gl.ARRAY_BUFFER, null);
            gl.bindVertexArray(null);
            gl.useProgram(null);
        },
        dispose() {
            gl.deleteBuffer(buffer);
            gl.deleteVertexArray(vao);
            gl.deleteProgram(program);
        }
    };
}

// One continuous, unfilled path per contour and pen for a physical plotter.
// Use the same nib equations, phase and sample points as the vertex stage.
export function plotSVG(shape, state) {
    const drawing = tracks(shape);
    const runs = sample(drawing, state.params[0]);
    const [time, radius, lobes] = motion(state);
    const w = Math.ceil(1000 * (drawing.aspect + .48));
    const pens = [1, -1].map(pen => {
        const paths = runs.map(run => {
            let d = '';
            for (let i = 0; i < run.length - 4; i += 4) {
                const rose = run[i + 3] * lobes + pen * time;
                const r = radius * (.71 + .27 * Math.cos(rose) + .16 * pen);
                const a = run[i + 2] * pen + time + .5 * Math.sin(rose);
                const x = run[i] + Math.cos(a) * r, y = run[i + 1] + Math.sin(a) * r;
                d += (i ? ' ' : 'M') + (1000 * x).toFixed(2) + ',' + (-1000 * y).toFixed(2);
            }
            return `<path d="${d}Z"/>`;
        });
        const ink = state.ink;
        const color = pen === 1 ? ink : '#' + ink.slice(5) + ink.slice(1, 5);
        return `<g id="pen-${pen === 1 ? 1 : 2}" stroke="${color}">${paths.join('')}</g>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w/10}mm" height="148mm" viewBox="${-w/2} -740 ${w} 1480" fill="none" stroke-linejoin="round">${pens.join('')}</svg>`;
}
