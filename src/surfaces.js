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

vec3 studioReflection(vec3 r, vec2 q, vec2 tilt, float t, float blur) {
    float h = r.y + (0.19 + 0.45 * tilt.x) * r.x - 0.15 * r.z + 0.38 * tilt.y
        + 0.18 * sin(3.3 * r.x + 1.8 * r.z + t) + 0.08 * sin(2.0 * t);
    vec3 dark = vec3(.022, .017, .041);
    // Split the reflected strips slightly near grazing angles.
    vec3 fringe = vec3(-.027, 0.0, .027) * smoothstep(.0, .9, abs(r.x));
    vec3 sky = mix(vec3(1.0), 0.13 * u_ink, smoothstep(0.05, 0.85, h));
    sky = mix(sky, mix(u_ink, vec3(1.0), 0.40), smoothstep(0.74 - blur, 0.86 + blur, h));
    vec3 base = mix(dark, u_ink, smoothstep(0.08, 0.75, -h));
    base = mix(base, u_paper, smoothstep(0.76, 1.24, -h) * 0.7);
    vec3 light = mix(base, sky, smoothstep(-0.04 - blur, 0.055 + blur, h + fringe));

    // Softbox, black flag and a moving strip light.
    float panel = r.x + 0.44 * r.y + 0.25 * cos(t + r.z * 3.0) + tilt.x;
    light = mix(light, dark, 0.9 * smoothstep(0.665 - blur, 0.72 + blur, panel));
    light = mix(light, vec3(1.0), 0.96 * (1.0 - smoothstep(0.04 - blur, 0.095 + blur, abs(panel + 0.75 - fringe))));
    light = mix(light, vec3(1.0), 0.97 * (1.0 - smoothstep(0.019 - blur, 0.058 + blur, abs(h + 0.42 + fringe))));
    vec3 lamp = normalize(vec3(2.8 * u_pointer - q + vec2(-0.6, 0.85), 0.7));
    return light + 1.5 * pow(max(0.0, dot(r, lamp)), 38.0);
}

vec3 artwork(vec2 p) {
    float aspect = u_res.x / u_res.y;
    float size = min(mix(.60, .76, smoothstep(1., 1.45, aspect)), .82 * aspect / u_aspect);
    vec2 q = p / size;
    float d = sdf(q);
    float fill = aa(d);
    vec2 tilt = sin(3.0 * u_drag) + .55 * clamp(u_pointer, -1.0, 1.0);
    vec2 shadowOffset = vec2(-.023, .048) + .021 * tilt;
    float shade = sdf(q + shadowOffset);
    vec3 paper = u_paper * (1.035 + .088 * p.y);
    paper += .033 * u_ink * exp(-14.0 * abs(shade));
    paper *= 1.0 - 0.29 * (1.0 - smoothstep(-0.046, 0.085, shade)) - 0.16 * exp(-53.0 * abs(d));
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
    vec3 metal = studioReflection(r, q, tilt, t, blur);
    metal = mix(metal, u_paper, 0.55 * pow(1.0 - n.z, 2.0));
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
// Cut the sections at successively larger distances from the original
// outline. Moving from the face toward the paper also shifts the centre of
// each cut. Solve that displacement in glyph space, keeping counters open.
vec3 artwork(vec2 p) {
    float aspect = u_res.x / u_res.y;
    float size = min(mix(.407, .546, smoothstep(1., 1.45, aspect)), .88 * aspect / (u_aspect + .54));
    float phase = 6.2831853 * fract(u_time * u_params.z / 1200.) + 4. * u_drag.x;
    vec2 sun = vec2(-.36, .49) + .075 * vec2(cos(phase), sin(phase));
    vec2 q = p / size - .19 * sun;
    vec2 wave = vec2(sin(7. * q.y + phase), cos(5. * q.x - phase));
    q += wave * u_params.y * .00036;
    float d = sdf(q);
    float w = d;
    for (int i = 0; i < 5; i++) {
        w = mix(w, sdf(q + clamp(w, 0., .26) * sun), .75);
    }
    float bend = .55 * sin(5. * q.x + 3. * q.y + phase) + .45 * cos(6. * q.y - phase);
    float z = w * (1. + .001 * u_params.y * bend) / .21;
    float layer = z * u_params.x - 3. * phase / 6.2831853 - 4. * u_drag.y;
    float pixel = max(fwidth(layer), .001);
    float cut = abs(fract(layer) - .5) - .34;
    float line = 1. - smoothstep(-.5 * pixel, .5 * pixel, cut);
    line = mix(line, .68, smoothstep(.4, .85, pixel));

    vec2 normal = normalize(vec2(dFdx(w), dFdy(w)) + vec2(.0000001));
    float slope = .5 + .5 * dot(normal, normalize(sun));
    vec3 hot = mix(vec3(1., .82, .16), vec3(1., .27, .56), smoothstep(0., .56, z));
    hot = mix(hot, vec3(.32, .18, .97), smoothstep(.56, 1., z));
    vec3 cool = mix(vec3(.48, 1., .84), vec3(.03, .58, 1.), smoothstep(0., .58, z));
    cool = mix(cool, vec3(.47, .14, 1.), smoothstep(.58, 1., z));
    float tint = smoothstep(.02, .29, max(u_paper.b, u_paper.g) - u_paper.r);
    vec3 layers = mix(hot, cool, tint);
    vec3 key = vec3(.135, .026, .22);
    vec3 bevel = mix(key, layers, line * (.82 + .18 * slope));
    vec3 bg = mix(u_paper, key, .25 * (1. - smoothstep(1., 1.26, z)));
    vec3 color = mix(bg, bevel, aa(z - 1.));
    color = mix(color, key, aa(abs(abs(z - .5) - .5) - .022));
    return mix(color, u_ink, aa(d));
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
    vec3 s = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
    s += dot(s, s.yzx + 33.33);
    return fract((s.x + s.y) * s.z) - .5;
}

// Turn the dot screen into paper holes in the darkest tones.
float printScreen(vec2 q, float angle, float tone) {
    vec2 grid = u_params.x * mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * q;
    vec2 wave = cos(6.2831853 * grid);
    float cell = .5 + .25 * (wave.x + wave.y);
    float px = max(length(dFdx(grid)), .001);
    float dotInk = 1. - smoothstep(tone - px, tone + px, cell);
    return mix(dotInk, clamp(tone, 0., 1.), smoothstep(.32, .65, px));
}

float registration(vec2 q, float x, float pixel) {
    vec2 uv = vec2(abs(q.x) - x, q.y);
    float ring = abs(length(uv) - .031);
    vec2 d = abs(uv);
    float crosshair = max(min(d.x, d.y), max(d.x, d.y) - .046);
    return aa(min(crosshair, ring) - max(.0017, pixel * .63));
}

vec3 artwork(vec2 p) {
    float aspect = u_res.x / u_res.y;
    float size = min(mix(.54, .72, smoothstep(1., 1.45, aspect)), .88 * aspect / (u_aspect + .24));
    float pixel = 1. / (size * u_res.y);
    vec2 q = p / size;
    float t = 6.2831853 * fract(u_time * u_params.z / 1200.);
    vec2 shift = .00075 * u_params.y * vec2(cos(t), .75 * sin(t) - .25);
    shift += .035 * sin(u_drag * 8.);

    // Paper stays put as the plates move. Local fibres modulate dot gain.
    float lint = paperNoise(floor(gl_FragCoord.xy / vec2(4., 1.5)));
    float grain = paperNoise(gl_FragCoord.xy) + .35 * lint;
    float a = sdf(q - shift);
    float b = sdf(q + shift);
    float light = sin(5. * q.y + 3. * q.x + t);
    float gain = .068 * grain;
    float edge = pixel * (.25 - .85 * grain);

    // Print the two plates at 15 and 75 degrees.
    float blue = aa(a - edge) * printScreen(q - shift, .262, .65 + .32 * light + .1 * cos(31. * a) + gain);
    float red = aa(b - edge) * printScreen(q + shift, 1.309, .64 - .30 * light + .12 * sin(29. * b + t) + gain);

    // Leave enough margin for each target through the full offset range.
    float gap = .5 * (aspect / size - u_aspect);
    if (gap > .39 && pixel < .01) {
        float x = .5 * u_aspect + min(.56, gap * .5);
        blue = max(blue, registration(q - shift, x, pixel));
        red = max(red, registration(q + shift, x, pixel));
    }

    // Multiply the inks on pale stock. Screen light ink over dark stock.
    vec3 second = vec3(1., .1, .18);
    vec3 positive = u_paper * mix(vec3(1.), u_ink, blue) * mix(vec3(1.), second, red);
    vec3 negative = 1. - (1. - u_paper) * (1. - u_ink * blue) * (1. - second * red);
    float contrast = dot(u_paper - u_ink, vec3(.213, .715, .072));
    vec3 color = mix(negative, positive, smoothstep(-.16, .16, contrast));
    return mix(color, u_paper, .036 + .058 * grain) * (.986 + .066 * grain);
}`
};
