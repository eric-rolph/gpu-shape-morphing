import { geometry } from './specimens.js';

// Half the integral of x dy - y dx over each quadratic. Opposite winding
// around a counter subtracts the white space from its surrounding bowl.
function area({ points, curves }) {
    const cross = (p, q) => p.x * q.y - p.y * q.x;
    let sum = 0;
    for (const [i, j, k] of curves) {
        const p = points[i], q = points[j], r = points[k];
        sum += 2 * cross(p, q) + cross(p, r) + 2 * cross(q, r);
    }
    return Math.abs(sum) / 6;
}

export function inkAtlas(face, text) {
    const letters = Array.from(text.replace(/\s+/g, ''));
    if (!letters.length || letters.length > 8) throw new Error('Choose one to eight characters.');
    const palette = letters.map(text => {
        const shape = geometry({ face, text });
        const extent = Math.max(shape.bounds.width, shape.bounds.height);
        return { shape, extent, ink: area(shape) * extent ** 2 };
    }).sort((a, b) => a.ink - b.ink);

    const points = [], curves = [];
    // Undo the per-glyph normalization and fit the entire set at one size.
    const size = .92 / Math.max(...palette.map(item => item.extent));
    for (let slot = 0; slot < 8; slot++) {
        const { shape, extent } = palette[Math.floor(slot * palette.length / 8)];
        const offset = points.length;
        const unit = size * extent / 1.6;
        const x = slot % 4 - 1.5, y = Math.floor(slot / 4) - .5;
        for (const p of shape.points) points.push({ x: x + unit * p.x, y: y + unit * p.y });
        for (const row of shape.curves) curves.push(row.map(index => index + offset));
    }
    return { points, curves, fieldBox: { width: 4, height: 2 } };
}

export const mosaic = {
    id: 'mosaic', title: 'Type screen', text: 'iILTAX8M', font: 'spacemono', maxLength: 8,
    ink: '#ffad46', paper: '#10092d',
    outline: inkAtlas,
    controls: [
        { label: 'Grid density', min: 16, max: 100, step: 1, value: 62 },
        { label: 'Contrast', min: 20, max: 180, step: 1, value: 107, unit: '%' },
        { label: 'Tilt', min: -45, max: 45, step: 1, value: 16, unit: 'Ã‚Â°' }
    ],
    body: `
uniform highp sampler2D u_image;
uniform float u_imageAspect;

// Light a sphere and a tilted equatorial disc. The disc is visible in
// front of the globe only below the equator. Carry its shadow onto the gas.
vec2 planet(vec2 p) {
    float t = u_time * .45;
    float tilt = .34 + .09 * sin(t * .55);
    float z = sqrt(max(0., 1. - dot(p,p)));
    float radius = length(vec2(p.x, p.y / tilt));
    if (radius > 1.22 && radius < 2.12 && (p.y < 0. || z <= 0.)) {
        float shade = 1. - .53 * smoothstep(.0, .25, p.y) * (1. - smoothstep(.11, .45, p.x));
        float gap = smoothstep(.022, .053, abs(radius - 1.78));
        float band = .69 + .15 * sin(85. * radius) + .19 * sin(27. * radius) + .08 * sin(116. * radius);
        band *= mix(.23, 1., smoothstep(1.22, 1.38, radius));
        return vec2(shade * gap * band, 1.);
    }
    if (z <= 0.) return vec2(0.);
    float latitude = p.y * sqrt(1. - tilt * tilt) + z * tilt;
    float wind = p.x * 3. + t + .38 * sin(15. * latitude + t);
    float h = latitude + .028 * sin(1.4 * wind + latitude * 12.) + .016 * sin(5. * wind);
    float band = .87 + .18 * sin(21. * h) + .09 * cos(42. * h) + .11 * sin(83. * h);
    float sun = dot(vec3(p, z), normalize(vec3(-.82, .51, .66)));
    float light = .22 + .78 * smoothstep(-.18, .75, sun);
    light += .22 * pow(1. - z, 2.);
    float shadow = .55 + .45 * smoothstep(.045, .13, abs(latitude + .19));
    return vec2(band * light * shadow, 0.);
}

vec3 artwork(vec2 p) {
    float screen = u_res.x / u_res.y;
    float scale = min(1., screen);
    float angle = radians(u_params.z);
    float c = cos(angle), s = sin(angle);
    float rows = u_params.x / scale;
    vec2 glass = p - u_pointer;
    float radius = .219 * scale;
    float view = u_down ? 1. - smoothstep(radius - .001, radius + .001, length(glass)) : 0.;
    p -= glass * .7 * view;

    vec2 origin = floor(p * rows + .5);
    vec2 sampleAt = mat2(c, -s, s, c) * origin / rows;
    float lum, tint;
    const vec3 luma = vec3(.2126, .7152, .0722);
    bool reverse = dot(u_paper, luma) > .55;
    if (u_imageAspect > 0.) {
        vec2 extent = vec2(u_imageAspect, 1.);
        extent *= min(.87 / (u_imageAspect * abs(s) + c), .9 * screen / (u_imageAspect * c + abs(s)));
        vec2 uv = sampleAt / extent + .5;
        // Adjacent fragments share a sample point inside the tile. Supply the
        // tile footprint explicitly, including while the glass is in use.
        float footprint = float(textureSize(u_image, 0).y) / (rows * extent.y);
        vec4 photo = textureLod(u_image, uv, log2(max(1., footprint)));
        float lit = dot(photo.rgb, luma);
        lum = reverse ? 1. - lit : lit;
        lum *= photo.a * step(max(abs(uv.x - .5), abs(uv.y - .5)), .5);
        tint = 0.;
    } else {
        float v = max(1.08, 2.12 * length(vec2(s, c * .43)));
        float h = 2.12 * length(vec2(c, s * .43));
        vec2 planetSample = planet(sampleAt / min(.43 / v, screen * .46 / h));
        lum = planetSample.x;
        tint = planetSample.y;
    }
    float density = clamp(.48 + (lum - .48) * u_params.y * .01, .0, 1.);
    float slot = floor(min(7., density * 8.));
    vec2 tile = vec2(mod(slot, 4.) - 1.5, floor(slot / 4.) - .5);
    vec2 q = p * rows - origin;
    float dist = sdf((tile + q) * .5);
    float blur = .27 * rows / u_res.y * (1. - .7 * view);
    float fill = 1. - smoothstep(-blur, blur, dist - .009 * density);
    vec3 hot = mix(u_ink, mix(u_ink.gbr, u_ink.brg, .37), tint);
    vec3 color = mix(hot, reverse ? vec3(0.) : vec3(1.), .71 * smoothstep(.65, 1., density));
    float intensity = smoothstep(.0, .19, lum) * (.56 + .44 * density);
    vec3 col = mix(u_paper, color, intensity * mix(.13 * density, 1., fill));
    float rim = aa(abs(length(glass) - radius) - 1. / u_res.y);
    return u_down ? mix(col, u_ink, rim) : col;
}`
};
