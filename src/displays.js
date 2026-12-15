import { geometry } from './specimens.js';

// Fit ten complete digit outlines into a single 5 by 2 atlas. Use one em
// size for all ten, preserving the heights of lining and oldstyle figures.
export function clockAtlas(face) {
    const digits = Array.from('0123456789', text => geometry({ face, text, settings: { feature: 'lnum' } }));
    const top = Math.max(...digits.map(d => d.bounds.top));
    const bottom = Math.min(...digits.map(d => d.bounds.bottom));
    const scale = Math.min(.84 / (top - bottom), .61 / Math.max(...digits.map(d => d.bounds.width)));
    const points = [], curves = [];
    for (const [i, d] of digits.entries()) {
        const base = points.length;
        const x = i % 5 - 2;
        const y = Math.floor(i / 5) - .5 + .5 * scale * (d.bounds.top + d.bounds.bottom - top - bottom);
        const unit = Math.max(d.bounds.width, d.bounds.height) * scale / 1.6;
        for (const p of d.points) points.push({ x: p.x * unit + x, y: p.y * unit + y });
        for (const indices of d.curves) curves.push(indices.map(index => base + index));
    }
    return { points, curves, fieldBox: { width: 5, height: 2 } };
}

export const clock = {
    id: 'clock', title: 'Rolling clock', font: 'bigshoulders', text: '0123456789',
    paper: '#ffb643', ink: '#1c1510',
    controls: [
        { label: 'Roll time', min: 0, max: 1000, step: 10, value: 680, unit: ' ms' },
        { label: 'Trail', min: 0, max: 100, step: 1, value: 36, unit: '%' },
        { label: 'Hour offset', min: -12, max: 12, step: 1, value: 0, unit: ' h' }
    ],
    body: `
float digit(float tick, int col) {
    float scale = col < 2 ? 3600. : col < 4 ? 60. : 1.;
    float n = mod(floor(tick / scale), col < 2 ? 24. : 60.);
    return col % 2 == 0 ? floor(n / 10.) : mod(n, 10.);
}
float sampleDigit(vec2 q, float num) {
    vec2 tile = vec2(mod(num, 5.) - 2., floor(num / 5.) - .5);
    vec2 uv = .5 * (tile + clamp(q, -.499, .499));
    return max(2. * sdf(uv), max(abs(q.x), abs(q.y)) - .5);
}
vec3 artwork(vec2 p) {
    float aspect = u_res.x / u_res.y;
    float size = min(.415, .87 * aspect / 5.);
    vec2 uv = p / size;
    float seconds = mod(u_clock + u_params.z * 3600. + floor(u_drag.x * 43200. + .5), 86400.);
    float tick = floor(seconds);
    float turn = 1. - smoothstep(0., max(.001, u_params.x * .001), fract(seconds));
    float divider = abs(uv.x) - .845;
    float dots = length(vec2(divider, abs(uv.y) - .165)) - .061;
    float amount = aa(dots);
    float pair = clamp(floor(uv.x / 1.69 + .5), -1., 1.);
    float local = uv.x - 1.69 * pair;
    int i = int(pair + 1.) * 2 + int(local > 0.);
    float now = digit(tick, i);
    float prev = digit(tick - 1., i);
    float move = prev == now ? 0. : turn;
    vec2 q = vec2((local - (local > 0. ? .337 : -.337)), uv.y + move);
    float row = floor(q.y + .5);
    float next = digit(tick + 1., i);
    float n = row == 1. && prev != now ? prev : row == -1. && next != now ? next : mod(now - row, 10.);
    q.y -= row;
    float mask = aa(sampleDigit(q, n));
    float fade = 1. - smoothstep(.42, .66, abs(uv.y));
    float trail = .01 * u_params.y * (1. - smoothstep(.44, .99, abs(uv.y)));
    amount = max(amount, mask * max(fade, trail));
    return mix(u_paper, u_ink, amount);
}`
};

export const wave = {
    id: 'wave', title: 'Wave press', font: 'fraunces-i', text: 'Flow',
    ink: '#113f29', paper: '#daf687',
    controls: [
        { label: 'Rows', min: 1, max: 9, step: 1, value: 4, unit: '' },
        { label: 'Amplitude', min: 0, max: 100, step: 1, value: 76, unit: '%' },
        { label: 'Weight', min: -40, max: 40, step: 1, value: 3, unit: '' }
    ],
    body: `
vec3 artwork(vec2 p) {
    float w = u_res.x / u_res.y;
    float rows = u_params.x;
    float size = min(.65 * w / max(u_aspect, 1.), .59 / (rows * 1.04));
    float x = p.x / w;
    float phase = x * 7.6 - .88 * u_time - u_drag.x * 5.;
    float bend = .00131 * u_params.y * sin(phase);
    float flex = 1. + .12 * cos(phase);
    float y = (p.y - bend - .1 * tanh(4. * u_drag.y)) / (size * flex);
    float row = clamp(floor(y / 1.06 + .5 * rows), 0., rows - 1.);
    float offset = row - .5 * (rows - 1.);
    float period = u_aspect + .19;
    float speed = mod(row, 2.) == 0. ? 1. : -1.;
    float u = p.x / size + speed * (.34 * u_time + .3 * offset) + u_drag.x;
    vec2 q = vec2(mod(u + .5 * period, period) - .5 * period, y - 1.06 * offset);
    float d = sdf(q) - .001 * u_params.z;
    float thick = max(.88 / (size * u_res.y), .012 + .003 * sin(phase + row));
    // Measure the continuous warp, since the repeated word jumps at each seam.
    float pixel = max(.55 * fwidth(y), .6 / (size * u_res.y));
    float coverage = 1. - smoothstep(-pixel, pixel, d);
    float line = 1. - smoothstep(thick - pixel, thick + pixel, abs(d));
    return mix(u_paper, u_ink, mod(row, 2.) == 0. ? coverage : line);
}`
};

export const lens = {
    id: 'lens', title: 'Glyph lens', font: 'kalnia', text: 'g',
    ink: '#291235', paper: '#ceb7ff',
    controls: [
        { label: 'Magnification', min: 1, max: 8, step: .25, value: 2.5, unit: '×' },
        { label: 'Sample size', min: 10, max: 120, step: 1, value: 28, unit: ' px' },
        { label: 'Lens diameter', min: 20, max: 85, step: 1, value: 42, unit: '%' }
    ],
    body: `
vec3 artwork(vec2 p) {
    float w = u_res.x / u_res.y;
    float size = min(.76, .79 * w / u_aspect);
    float px = 1. / u_res.y;
    vec2 origin = u_hover ? u_pointer : size * vec2(.34 * cos(u_time * .63), .20 * sin(u_time * .82));
    origin = clamp(origin, -.48 * vec2(w, 1.), .48 * vec2(w, 1.));
    float edge = length(p - origin) - .005 * u_params.z * min(w,1.);
    vec3 result = mix(u_paper, u_ink, aa(sdf(p / size)));
    vec2 q = (origin + (p - origin) / u_params.x) / size;
    float d = sdf(q);
    vec2 cell = q * u_params.y;
    vec2 inner = abs(fract(cell) - .5);
    float sampleD = sdf((floor(cell) + .5) / u_params.y);
    vec3 tile = mix(u_ink, u_paper, clamp(sampleD * u_params.y + .5, 0., 1.));
    float grid = smoothstep(.46, .49, max(inner.x, inner.y));
    vec3 mag = mix(tile, (u_paper + u_ink) * .5, .52 * grid);
    float line = abs(d) * size * u_params.x;
    mag = mix(mag, vec3(1., .32, .065), aa(line - max(1.3*px,.002)));
    result = mix(result, mag, aa(edge));
    result = mix(result, u_paper, aa(abs(edge) - .007));
    return mix(result, u_ink, aa(abs(edge) - max(px,.002)));
}`
};
