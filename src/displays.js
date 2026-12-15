import { geometry } from './specimens.js';

// Fit ten complete digit outlines into a single 5 by 2 atlas. Use one em
// size for all ten, preserving the heights of lining and oldstyle figures.
export function clockAtlas(face) {
    const digits = Array.from('0123456789', text => geometry({ face, text, settings: { feature: 'lnum' } }));
    const top = Math.max(...digits.map(d => d.bounds.top));
    const bottom = Math.min(...digits.map(d => d.bounds.bottom));
    const width = Math.max(...digits.map(d => d.bounds.width));
    const height = top - bottom;
    const scale = Math.min(.84 / height, .61 / width);
    const points = [], curves = [];
    for (const [i, d] of digits.entries()) {
        const base = points.length;
        const x = i % 5 - 2;
        const y = Math.floor(i / 5) - .5 + .5 * scale * (d.bounds.top + d.bounds.bottom - top - bottom);
        const unit = Math.max(d.bounds.width, d.bounds.height) * scale / 1.6;
        for (const p of d.points) points.push({ x: p.x * unit + x, y: p.y * unit + y });
        for (const indices of d.curves) curves.push(indices.map(index => base + index));
    }
    // Fit the envelope of five columns by two rows. The fragment shader
    // uses this aspect ratio to set each face at its own tabular width.
    return { points, curves, fieldBox: { width: 4 + width * scale, height: 1 + height * scale } };
}

export const clock = {
    id: 'clock', title: 'Rolling clock', font: 'bigshoulders', text: '0123456789',
    outline: clockAtlas,
    paper: '#ffb643', ink: '#1c1510',
    controls: [
        { label: 'Roll time', min: 0, max: 1000, step: 10, value: 680, unit: ' ms' },
        { label: 'Trail', min: 0, max: 100, step: 1, value: 84, unit: '%' },
        { label: 'Hour offset', min: -12, max: 12, step: 1, value: 0, unit: ' h' }
    ],
    body: `
float digit(float tick, int col) {
    float scale = col < 2 ? 3600. : col < 4 ? 60. : 1.;
    float n = mod(floor(tick / scale), col < 2 ? 24. : 60.);
    return col % 2 == 0 ? floor(n / 10.) : mod(n, 10.);
}

// The odometer carries through a short wheel at midnight and every
// sixtieth second. Sample only one cell, even halfway through the roll.
float sampleWheel(vec2 q, int col, float tick, float turn, float h) {
    float now = digit(tick, col);
    float prev = digit(tick - 1., col);
    if (prev != now) q.y += turn;
    float row = floor(q.y + .5);
    float base = col == 0 ? 3. : col % 2 == 0 ? 6. : 10.;
    float n = mod(now - row, base);
    if (col == 1) {
        if (digit(tick, 0) == 2. && now - row >= 4.) n -= 4.;
        if (digit(tick, 0) == 0. && now - row < 0.) n -= 6.;
    }
    vec2 tile = vec2(mod(n, 5.) - 2., floor(n / 5.) - .5);
    vec2 pos = vec2(q.x, q.y - row) * vec2(1., 1.105 * h);
    return sdf((tile + clamp(pos, -.499, .499)) / (1. + h));
}

vec3 artwork(vec2 p) {
    float aspect = u_res.x / u_res.y;
    // The atlas fits either the tightest width or the tightest height.
    float width = min(.61, 1.84 * u_aspect - 4.);
    float height = min(.84, 4.61 / u_aspect - 1.);
    float pitch = width + .105 * height;
    float pairGap = .345 * height;
    float pairWidth = 2. * pitch + pairGap;
    float seconds = mod(u_clock + u_params.z * 3600. + floor(u_drag.x * 43200. + .5), 86400.);
    float tick = floor(seconds);
    float turn = u_params.x == 0. ? 0. : 1. - smoothstep(0., u_params.x * .001, fract(seconds));
    bool stacked = aspect < 1.12;
    float size = stacked ? min(.72 / (3.32 * height), .86 * aspect / pairWidth)
                         : min(.41 / height, .89 * aspect / (3. * pairWidth - pairGap));
    vec2 uv = p / size;
    float pair = clamp(round(stacked ? -uv.y / (1.105 * height) : uv.x / pairWidth), -1., 1.);
    if (stacked) uv.y += pair * 1.105 * height;
    else uv.x -= pair * pairWidth;
    float side = uv.x > 0. ? 1. : -1.;
    float x = uv.x - side * .5 * pitch;
    float y = uv.y / (1.105 * height);
    float across = abs(uv.x) / pitch;
    if (stacked) {
        // On tall pages, echo the two rolling columns to either side.
        across += 3. * pow(max(0., across - 1.), 2.);
        x = side * (fract(across) - .5) * pitch;
    } else {
        // Foreshorten the neighboring figures as they turn around the drum.
        y += sign(y) * 16. * pow(max(0., abs(y) - .4), 2.);
    }
    int i = 2 * int(pair + 1.) + int(uv.x > 0.);
    float d = sampleWheel(vec2(x, y), i, tick, turn, height);
    // A derivative across the gap between columns includes a jump to
    // another glyph. Limit the footprint so it cannot draw a false seam.
    float pixel = 1. / (size * u_res.y * (1. + height));
    float edge = clamp(.55 * fwidth(d), .47 * pixel, 2. * pixel);
    float mask = 1. - smoothstep(-edge, edge, d - .0014);
    if (stacked) mask *= aa(abs(y) - .5);
    float distance = stacked ? across : abs(y);
    float trail = smoothstep(stacked ? .93 : .42, stacked ? 1.02 : .57, distance);
    float end = 1. - smoothstep(1.8, 3.16, distance);
    vec3 accent = mix(vec3(1., .18, .016), u_ink, .12);
    vec3 neighbor = mix(u_paper, accent, u_params.y * .01 * end);
    vec3 color = mix(u_paper, mix(u_ink, neighbor, trail), mask);
    if (!stacked) {
        vec2 dotPos = vec2(abs(abs(p.x / size) - .5 * pairWidth), abs(uv.y) - .21 * height);
        color = mix(color, u_ink, aa(length(dotPos) - .073 * height));
    }
    return color;
}`
};

export const wave = {
    id: 'wave', title: 'Wave press', font: 'fraunces-i', text: 'Onda',
    ink: '#113f29', paper: '#daf687',
    controls: [
        { label: 'Rows', min: 1, max: 9, step: 1, value: 3, unit: '' },
        { label: 'Amplitude', min: 0, max: 100, step: 1, value: 76, unit: '%' },
        { label: 'Weight', min: -40, max: 40, step: 1, value: 3, unit: '' }
    ],
    body: `
vec3 artwork(vec2 p) {
    float w = u_res.x / u_res.y;
    float rows = u_params.x;
    float pitch = 1.23;
    float size = min(.99 * w / max(u_aspect, 1.), .59 / (rows * pitch));
    float x = p.x / w;
    float phase = x * 7.3 - .86 * u_time - u_drag.x * 5.;
    float bend = .00142 * u_params.y * sin(phase);
    float flex = 1. + .0018 * u_params.y * cos(phase);
    float y = (p.y - bend - .08 * tanh(4. * u_drag.y)) / (size * flex);
    float row = clamp(floor(y / pitch + .5 * rows), 0., rows - 1.);
    float offset = row - .5 * (rows - 1.);
    float period = u_aspect + .23;
    bool reverse = mod(row, 2.) == 1.;
    float speed = reverse ? -1. : 1.;
    float u = (p.x + .00037 * u_params.y * sin(phase)) / size
        + speed * (.49 * u_time + .46 * offset) + u_drag.x;
    vec2 q = vec2(mod(u + .5 * period, period) - .5 * period, y - pitch * offset);
    float d = sdf(q) - .001 * u_params.z;
    // Estimate the screen pixel footprint before wrapping at a word seam.
    float pixel = max(.55 * fwidth(y), .5 / (size * u_res.y));
    float stroke = max(.012, pixel);
    float coverage = 1. - smoothstep(-pixel, pixel, d);
    float line = 1. - smoothstep(stroke - pixel, stroke + pixel, abs(d));
    float rule = abs(abs(y) - .5 * pitch * rows - .041);
    float split = abs(q.y) - .5 * pitch;
    float strip = 1. - smoothstep(-pixel, pixel, split);
    // Invert every second line and let the outline run in counterpoint
    // to the solid text on its two sides.
    float outline = .5 + .5 * cos(phase + .63 * row);
    float weight = mix(line, coverage, smoothstep(.28, .73, outline));
    float ink = reverse ? strip * (1. - weight) : coverage;
    ink = max(ink, 1. - smoothstep(stroke - pixel, stroke + pixel, rule));
    return mix(u_paper, u_ink, ink);
}`
};

export const lens = {
    id: 'lens', title: 'Glyph lens', font: 'kalnia', text: 'g',
    ink: '#291235', paper: '#ceb7ff',
    controls: [
        { label: 'Magnification', min: 1, max: 8, step: .25, value: 3.5, unit: '×' },
        { label: 'Sample size', min: 10, max: 120, step: 1, value: 28, unit: ' px' },
        { label: 'Lens diameter', min: 20, max: 85, step: 1, value: 64, unit: '%' }
    ],
    body: `
// Pilot the loupe near the edge on an unattended display. A wide
// difference stencil smooths the route past corners and narrow counters.
vec2 explore(vec2 uv) {
    vec2 stepX = vec2(.07, 0.);
    vec2 grad = vec2(sdf(uv + stepX) - sdf(uv - stepX), sdf(uv + stepX.yx) - sdf(uv - stepX.yx));
    return uv - grad * clamp(sdf(uv) / .14, -1., 1.);
}

vec3 artwork(vec2 p) {
    float w = u_res.x / u_res.y;
    float px = 1. / u_res.y;
    bool stacked = w < 1.08;
    float radius = .005 * u_params.z * min(w,1.);
    float size = min(.66, .72 * w / u_aspect);
    float gap = stacked ? .094 : .25;
    float span = (stacked ? size : size * u_aspect) + 2. * radius + gap;
    float fit = min(1., (stacked ? .68 : .80 * w) / span);
    radius *= fit;
    size *= fit;
    span *= fit;
    vec2 axis = stacked ? vec2(0.,-1.) : vec2(1.,0.);
    vec2 center = axis * (.5 * span - radius);
    vec2 offset = -axis * (radius + .5 * gap * fit);
    float phase = .55 * u_time;
    vec2 target = vec2(.365 * u_aspect * cos(phase), .36 * sin(phase * 1.34));
    vec2 offsetLimit = size * vec2(u_aspect, 1.) * .5;
    vec2 cursor = u_pointer - offset;
    bool inspecting = u_down || (u_hover && all(lessThan(abs(cursor), offsetLimit + .04)));
    vec2 origin = clamp(inspecting ? cursor : size * explore(target), -offsetLimit, offsetLimit);
    vec2 v = p - center;
    float edge = length(v) - radius;
    vec3 orange = vec3(1., .24, .035);

    // Show the ink bounds and their registration marks at the true scale.
    vec2 local = p - offset;
    vec2 chart = abs(local) - offsetLimit;
    vec2 cross = abs(chart);
    float node = max(cross.x, cross.y);
    float rule = min(cross.x, cross.y);
    float guide = aa(rule - .55 * px) * aa(node - .048 * fit);
    vec3 result = mix(u_paper, u_ink, .58 * guide);
    float inkEdge = sdf(local / size) * size;
    result = mix(result, u_ink, aa(inkEdge));
    result = mix(result, u_ink, aa(node - .007));
    result = mix(result, u_paper, aa(node - .004));

    // Connect the inspection window to the magnification with two
    // common tangents. Each endpoint stays on its respective circle.
    float sourceRadius = radius / u_params.x;
    vec2 delta = center - offset - origin;
    vec2 source = local - origin;
    float distance = length(delta);
    vec2 dir = delta / distance;
    vec2 xy = vec2(dot(source, dir), abs(dot(source, vec2(-dir.y, dir.x))));
    float cosine = (sourceRadius - radius) / distance;
    vec2 normal = vec2(cosine, sqrt(1. - cosine * cosine));
    float along = dot(xy, vec2(normal.y, -normal.x));
    float wire = max(abs(dot(xy, normal) - sourceRadius) - .53 * px,
                     max(-along, along - distance * normal.y));
    float aperture = length(source) - sourceRadius;
    result = mix(result, orange, .18 * aa(aperture));
    result = mix(result, orange, aa(abs(inkEdge) - max(px,.002)) * aa(aperture));
    result = mix(result, u_paper, aa(abs(aperture) - .006));
    result = mix(result, u_ink, aa(abs(aperture) - max(1.2 * px,.002)));

    // Invert the proof under the lens. A dot locates the exact sampling
    // point in each pixel, the orange hairline follows the smooth outline.
    vec2 q = (origin + v / u_params.x) / size;
    float d = sdf(q);
    vec2 cell = q * u_params.y;
    vec2 inner = abs(fract(cell) - .5);
    float sampleD = sdf((floor(cell) + .5) / u_params.y);
    float screenCell = size * u_params.x / u_params.y;
    float coverage = clamp(.5 - sampleD * u_params.y, 0., 1.);
    float detail = smoothstep(5.,14.,screenCell/px);
    float dots = aa(length(inner) * screenCell - max(1.3 * px, .0019)) * detail;
    float grid = aa((.5 - max(inner.x, inner.y)) * screenCell - .6 * px) * smoothstep(2., 5., screenCell / px);
    vec3 mag = mix(u_ink, u_paper, coverage);
    mag = mix(mag, mix(u_paper, u_ink, coverage), .66 * dots + .28 * grid);
    float line = abs(d) * size * u_params.x;
    mag = mix(mag, orange, aa(line - max(1.65 * px,.0026)));
    result = mix(result, mag, aa(edge));
    result = mix(result, u_paper, aa(abs(edge) - .009));
    result = mix(result, u_ink, .65 * aa(wire));
    result = mix(result, u_ink, aa(abs(edge) - max(1.25 * px,.003)));
    return result;
}`
};
