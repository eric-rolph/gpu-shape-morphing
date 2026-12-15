// Each shader receives the same signed distance field in type-height units.
export const chrome = {
    id: 'chrome', title: 'Liquid chrome', font: 'bagelfatone', text: 'a',
    paper: '#ff99ce', ink: '#c9deff',
    controls: [
        { label: 'Bevel', min: 0, max: 100, step: 1, value: 69, unit: '%' },
        { label: 'Ripple', min: 0, max: 100, step: 1, value: 36, unit: '%' },
        { label: 'Speed', min: 0, max: 200, step: 1, value: 100, unit: '%' }
    ],
    body: `
// Average the distance gradient over a disc that grows toward the centre
// of the stroke. A local derivative alone puts a crease down every stem.
vec2 metalGradient(vec2 q, float radius) {
    vec2 grad = vec2(0.0);
    for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.39269908;
        vec2 dir = vec2(cos(a), sin(a));
        vec2 stepDir = dir * radius;
        grad += dir * (sdf(q + stepDir) - sdf(q - stepDir));
    }
    return grad / (8.0 * radius);
}

vec3 studioReflection(vec3 r, vec2 q, float t, float blur) {
    vec2 tilt = sin(3.0 * u_drag) + 0.55 * clamp(u_pointer, -1.0, 1.0);
    float h = r.y + (0.19 + 0.45 * tilt.x) * r.x - 0.15 * r.z + 0.38 * tilt.y
        + 0.18 * sin(3.3 * r.x + 1.8 * r.z + t) + 0.08 * sin(2.0 * t);
    vec3 dark = vec3(0.025, 0.024, 0.042);
    vec3 sky = mix(vec3(1.0), 0.13 * u_ink, smoothstep(0.05, 0.85, h));
    sky = mix(sky, mix(u_ink, vec3(1.0), 0.40), smoothstep(0.74 - blur, 0.86 + blur, h));
    vec3 base = mix(dark, u_ink, smoothstep(0.08, 0.75, -h));
    base = mix(base, u_paper, smoothstep(0.76, 1.24, -h) * 0.7);
    vec3 light = mix(base, sky, smoothstep(-0.04 - blur, 0.055 + blur, h));

    // Softbox, black flag and a moving strip light.
    float panel = r.x + 0.44 * r.y + 0.25 * cos(t + r.z * 3.0) + tilt.x;
    light = mix(light, dark, 0.9 * smoothstep(0.665 - blur, 0.72 + blur, panel));
    light = mix(light, vec3(1.0), 0.96 * (1.0 - smoothstep(0.04 - blur, 0.095 + blur, abs(panel + 0.75))));
    light = mix(light, vec3(1.0), 0.97 * (1.0 - smoothstep(0.019 - blur, 0.058 + blur, abs(h + 0.42))));
    vec3 lamp = normalize(vec3(2.8 * u_pointer - q + vec2(-0.6, 0.85), 0.7));
    return light + 1.5 * pow(max(0.0, dot(r, lamp)), 38.0);
}

vec3 artwork(vec2 p) {
    float size = 0.79 * min(1.0, u_res.x / (u_res.y * u_aspect));
    vec2 q = p / size;
    float d = sdf(q);
    float fill = aa(d);
    float shade = sdf(q + vec2(-0.015, 0.042));
    vec3 paper = u_paper * (1.02 + 0.055 * p.y);
    paper *= 1.0 - 0.19 * (1.0 - smoothstep(-0.046, 0.085, shade)) - 0.1 * exp(-53.0 * abs(d));
    if (fill <= 0.0) return paper;

    float depth = max(-d, 0.0);
    float t = 6.2831853 * fract(u_time * u_params.z / 1200.0);
    float bevel = u_params.x * 0.01;
    vec2 grad = metalGradient(q, 0.012 + depth * (0.52 + 0.75 * bevel));
    vec2 ripple = vec2(sin(10.0 * q.y + 4.0 * q.x + t), cos(11.0 * q.x - 3.0 * q.y - t));
    float slope = sqrt((0.012 + 0.22 * bevel) / (0.003 + depth)) / (1.0 + 1.6 * depth);
    vec3 n = normalize(vec3(slope * grad + 0.005 * u_params.y * ripple, 1.0));
    vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
    // Broaden tiny reflections along the rim to reduce shimmer in motion.
    float blur = min(0.33, 1.0 / (u_res.y * size * (depth + 0.015)));
    vec3 metal = studioReflection(r, q, t, blur);
    metal = mix(metal, u_paper, 0.65 * pow(1.0 - n.z, 2.0));
    return mix(paper, metal, fill);
}`
};

export const contours = {
    id: 'contours', title: 'Contour map', font: 'biorhyme', text: '5',
    paper: '#ff461b', ink: '#fff3d7',
    controls: [
        { label: 'Rings', min: 3, max: 18, step: 1, value: 6, unit: '' },
        { label: 'Warp', min: 0, max: 100, step: 1, value: 50, unit: '%' },
        { label: 'Speed', min: 0, max: 200, step: 1, value: 100, unit: '%' }
    ],
    body: `
vec3 artwork(vec2 p) {
    float size = 0.90 * min(1.0 / 1.4, u_res.x / (u_res.y * (u_aspect + 0.4)));
    size = min(size, 0.96 * u_res.x / (u_res.y * (u_aspect + 0.55)));
    vec2 q = p / size;
    float cycle = fract(u_time * u_params.z / 1200.0);
    float phase = 6.2831853 * cycle + 4.0 * u_drag.x;
    vec2 wave = vec2(sin(7.0 * q.y + phase), cos(5.0 * q.x - phase));
    float d = sdf(q + wave * u_params.y * 0.00065);
    float bend = 0.55 * sin(5.0 * q.x + 3.0 * q.y + phase) + 0.45 * cos(6.0 * q.y - phase);
    float warped = d * (1.0 + 0.0028 * u_params.y * bend);
    float cycles = warped * u_params.x / 0.21 - 5.0 * cycle - 4.0 * u_drag.y;
    float density = 0.44 + 0.08 * bend;
    float edge = abs(fract(cycles) - 0.5) - 0.5 * density;
    float pixels = max(fwidth(cycles), 0.001);
    float line = 1.0 - smoothstep(-0.5 * pixels, 0.5 * pixels, edge);
    // Preserve the outline when the bands get too close to resolve.
    line = mix(line, density, smoothstep(0.4, 0.8, pixels));
    line *= 1.0 - 0.68 * smoothstep(0.55, 1.4, pixels);
    float outer = line * smoothstep(0.009, 0.024, d) * (1.0 - smoothstep(0.125, 0.208, d));
    float inner = 1.0 - line * smoothstep(0.025, 0.037, -d);
    return mix(u_paper, u_ink, mix(outer, inner, aa(d)));
}`
};

export const halftone = {
    id: 'halftone', title: 'Halftone print', font: 'fraunces-sharp', text: '&',
    paper: '#fff9e9', ink: '#1739c9',
    controls: [
        { label: 'Dots', min: 16, max: 115, step: 1, value: 46, unit: '' },
        { label: 'Offset', min: 0, max: 100, step: 1, value: 47, unit: '%' },
        { label: 'Speed', min: 0, max: 200, step: 1, value: 100, unit: '%' }
    ],
    body: `
float paperNoise(vec2 p) {
    vec3 s = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    s += dot(s, s.yzx + 33.33);
    return fract((s.x + s.y) * s.z) - 0.5;
}

// Turn the dot screen into paper holes in the darkest tones.
float printScreen(vec2 q, float angle, float tone) {
    vec2 grid = u_params.x * mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * q;
    vec2 wave = cos(6.2831853 * grid);
    float cell = 0.5 + 0.25 * (wave.x + wave.y);
    float px = max(length(dFdx(grid)), 0.001);
    float dotInk = 1.0 - smoothstep(tone - px, tone + px, cell);
    return mix(dotInk, tone, smoothstep(0.32, 0.65, px));
}

vec3 artwork(vec2 p) {
    float size = 0.9 * min(1.0 / 1.16, u_res.x / (u_res.y * (u_aspect + 0.22)));
    vec2 q = p / size;
    float t = 6.2831853 * fract(u_time * u_params.z / 1200.0);
    vec2 shift = 0.00075 * u_params.y * vec2(cos(t), 0.72 * sin(t) - 0.28);
    shift += 0.035 * sin(u_drag * 8.0);
    float grain = paperNoise(gl_FragCoord.xy);
    float edge = 0.002 * grain;
    float a = sdf(q - shift) + edge;
    float b = sdf(q + shift) + edge;
    float light = sin(5.0 * q.y + 3.0 * q.x + t);
    // Print the two plates at 15 and 75 degrees. Overprints multiply.
    float cyan = aa(a) * printScreen(q - shift, 0.262, 0.57 + 0.27 * light + 0.13 * cos(36.0 * a));
    float red = aa(b) * printScreen(q + shift, 1.309, 0.59 - 0.18 * light + 0.18 * sin(29.0 * b + t));
    vec3 color = mix(vec3(1.0), u_ink, cyan) * mix(vec3(1.0), vec3(1.0, 0.14, 0.18), red);
    return u_paper * color * (0.99 + 0.045 * grain);
}`
};
