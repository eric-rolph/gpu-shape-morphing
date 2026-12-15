// Two perpendicular extrusions share the same vertical axis. Only the
// material inside both outlines survives, even through their counters.
export const janus = {
    id: 'janus', title: 'Janus', dual: true,
    font: 'unbounded', text: 'A', other: 'B',
    ink: '#ff4909', paper: '#e0d8fc',
    controls: [
        { label: 'Turn offset', min: -90, max: 90, step: 1, value: 0, unit: '°' },
        { label: 'Tilt', min: -40, max: 40, step: 1, value: 23, unit: '°' },
        { label: 'Speed', min: 0, max: 100, step: 1, value: 42, unit: '%' }
    ],
    body: `
vec2 cuts(vec3 p) {
    return vec2(sdf(p.xy), sdfB(vec2(-p.z, p.y)));
}

float furthest(vec2 d) {
    return max(d.x, d.y);
}

// Soften the ridge just enough for a strip of light to run along it.
vec3 normalAt(vec3 p, float seam) {
    vec2 h = vec2(.004, 0.);
    vec2 a = p.xy, b = vec2(-p.z, p.y);
    vec2 na = vec2(sdf(a + h.xy) - sdf(a - h.xy), sdf(a + h.yx) - sdf(a - h.yx));
    vec2 nb = vec2(sdfB(b + h.xy) - sdfB(b - h.xy), sdfB(b + h.yx) - sdfB(b - h.yx));
    return normalize(mix(vec3(-nb.x, nb.y, 0.), vec3(na, 0.), seam) + .0000001);
}

vec3 enamel(vec3 p, vec3 eye, vec3 right, vec3 up, vec2 d) {
    float seam = smoothstep(-.012, .012, d.x - d.y);
    vec3 n = normalAt(p, seam);
    float depth = dot(p, eye);
    vec3 sun = normalize(.72 * up - .58 * right + .62 * eye);
    float illumination = max(0., dot(n, sun));
    float shadow = 1.;
    for (int i = 1; i <= 5; ++i) {
        float r = .023 * float(i * i);
        shadow = min(shadow, smoothstep(-.05, .42, furthest(cuts(p + sun * r)) / r));
    }

    vec3 second = mix(vec3(.04, .23, 1.), vec3(1., .27, .04), smoothstep(.26, .85, u_ink.b));
    vec3 dye = mix(u_ink, second, smoothstep(-.002, .002, d.x - d.y));
    float lit = .36 + .09 * dot(n, up) + .39 * smoothstep(-.59, .57, depth)
        + .46 * illumination * (.12 + .88 * shadow);
    vec3 color = dye * lit + vec3(.025, .006, .063);
    vec3 r = reflect(-eye, n);
    float stripe = dot(r, up) + .3 * dot(r, right) - .32 * p.y;
    float glint = 1. - smoothstep(.03, .18, abs(stripe - .65));
    float rim = pow(1. - clamp(dot(eye, n), 0., 1.), 3.);
    float edge = 4. * seam * (1. - seam);
    color += (.31 * glint + .12 * rim + .25 * edge) * mix(.4, 1., shadow);
    float key = .4 + .7 * dot(n, eye);
    color += dye * key * .16;
    return color - .32 * max(color - .82, 0.);
}

vec3 artwork(vec2 p) {
    // Linger at the two orthographic readings, then rise above the block
    // halfway along the turn to show how the cuts interlock.
    float phase = u_time * u_params.z * .014 - .116;
    float angle = 1.5707963 * smoothstep(-.86, .86, sin(phase));
    float tilt = radians(u_params.y) * sin(2. * angle) - 2.8 * u_drag.y;
    angle += radians(u_params.x) - 3.2 * u_drag.x;
    float c = cos(angle), s = sin(angle);
    vec3 eye = vec3(s * cos(tilt), sin(tilt), c * cos(tilt));
    vec3 right = vec3(c, 0., -s);
    vec3 up = cross(eye, right);
    vec3 extent = vec3(u_aspect, 1., u_aspectB);
    vec2 span = vec2(dot(abs(right), extent), dot(abs(up), extent));
    float scale = max(span.x * u_res.y / u_res.x / .87, span.y / .85);
    float pixel = scale / u_res.y;
    vec3 center = (right * p.x + up * p.y) * scale;
    vec2 penumbra = ((p * scale / span) - vec2(.03, -.513)) * vec2(2.7, 26.);
    float shade = exp(-dot(penumbra, penumbra));
    vec3 bg = u_paper * (1. + .08 * p.y - vec3(.21, .20, .18) * shade);

    // First clip the ray to the bounding box. Project a step onto each
    // glyph plane separately to avoid crawling past a nearly parallel wall.
    vec3 inv = 1. / mix(eye, vec3(.000001), lessThan(abs(eye), vec3(.000001)));
    vec3 mid = center * inv;
    vec3 halfSpan = abs(inv) * (.5 * extent + pixel);
    vec3 near = mid - halfSpan, far = mid + halfSpan;
    float t = max(near.x, max(near.y, near.z));
    float end = min(far.x, min(far.y, far.z));
    vec2 speed = vec2(length(eye.xy), length(eye.zy));
    // At a stop the screen is parallel to one of the drawings. Use that
    // drawing directly for subpixel coverage, including its hairlines.
    float mask = 1.;
    if (speed.x < .00001) mask = 1. - smoothstep(-.6 * pixel, .6 * pixel, sdf(center.xy));
    if (speed.y < .00001) mask = 1. - smoothstep(-.6 * pixel, .6 * pixel, sdfB(vec2(-center.z, center.y)));
    if (mask == 0.) return bg;
    vec2 reciprocal = mix(1. / max(speed, .00001), vec2(0.), lessThan(speed, vec2(.00001)));
    float eps = .18 * pixel;
    for (int i = 0; i < 64; ++i) {
        if (t > end) break;
        vec3 hit = center - t * eye;
        vec2 d = cuts(hit);
        float stepSize = furthest(d * reciprocal);
        if (stepSize < eps) return mix(bg, enamel(hit, eye, right, up, d), mask);
        t += stepSize;
    }
    return bg;
}`
};
