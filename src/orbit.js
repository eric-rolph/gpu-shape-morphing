// Three coaxial bands share two cylinder intersections per side. The side
// walls sample the letter field between those hits, without a ray march.
export const orbit = {
    id: 'orbit',
    title: 'Type orbit',
    text: 'Rondo',
    font: 'kalnia',
    paper: '#3020f8',
    ink: '#fff781',
    controls: [
        { label: 'Tilt', min: -45, max: 45, step: 1, value: 11, unit: '°' },
        { label: 'Spacing', min: 6, max: 60, step: 1, value: 12, unit: '%' },
        { label: 'Speed', min: -100, max: 100, step: 1, value: 38, unit: '%' }
    ],
    body: `
const float orbitTau = 6.28318530718;
const float orbitHeight = .24;

// Repeat whole words, keeping the seam between glyphs.
float orbitText(vec2 uv, float pitch, float copies) {
    float row = clamp(floor(uv.y / pitch + .5), -1., 1.);
    float spin = u_time * u_params.z * .0045;
    float phase = spin * (row == 0. ? -1. : 1. + row * .14) + .105 * row;
    float x = fract(copies * (uv.x / orbitTau - u_drag.x * .21) + phase + .5) - .5;
    vec2 q = vec2(x * (u_aspect + .24), (uv.y - row * pitch) / orbitHeight);
    // Keep fwidth from treating the wrap between unrelated rows as a
    // subpixel edge. The gap at minimum spacing is .06 type heights.
    return clamp(sdf(q), -.029, .029);
}

// A point on the ray is specified by its distance along the horizontal
// projection of the ray, measured from its closest approach to the axis.
vec4 orbitShell(vec3 base, vec3 v, vec2 depth, float pitch, float copies, bool front) {
    vec3 a = base + v * depth.x;
    vec3 b = base + v * depth.y;
    vec2 uv = vec2(atan(a.x, a.z), a.y);
    vec2 delta = vec2(atan(a.z*b.x - a.x*b.z, dot(a.xz, b.xz)), b.y - a.y);
    float d = orbitText(uv, pitch, copies);
    float side = d;
    float first = d <= 0. ? 0. : 1.;
    float prev = d;
    for (int i = 1; i <= 10; ++i) {
        float t = .1 * float(i);
        float next = orbitText(uv + t * delta, pitch, copies);
        if (next <= 0. && prev > 0.) {
            first = min(first, t - .1 * next / (next - prev));
        }
        side = min(side, next);
        prev = next;
    }
    float surface = aa(d);
    float shell = max(surface, aa(side));
    float light = smoothstep(-1., 1., a.x + .25 * a.y);
    // A narrow glint follows the actual cut edge of the letter. Shade the
    // exposed extrusion by how far into the band the ray first met ink.
    vec2 slope = vec2(dFdx(d), dFdy(d));
    float facet = dot(slope, vec2(-.6, .8)) / max(.00001, length(slope));
    float rim = 1. - smoothstep(.0, .023, abs(d));
    float sweep = a.x - .15 * a.y + .16 * sin(u_time * u_params.z * .017);
    float lamp = exp(-55. * (sweep + .38) * (sweep + .38)) + .77 * exp(-72. * (sweep - .62) * (sweep - .62));
    vec3 rich = u_ink * vec3(1., .48, .26);
    vec3 face = mix(rich, u_ink, smoothstep(.0, .92, abs(depth.x)));
    face = mix(face, vec3(1.), clamp(.46 * lamp + .94 * rim * max(facet, 0.), 0., 1.));
    face *= 1. + .45 * rim * min(facet, 0.);
    vec3 inside = mix(u_paper * .16, u_paper * .5, light) + .036 * u_ink;
    vec3 edge = mix(.26 * u_paper + .10 * rich, rich, (.49 + .23 * a.y + .09 * a.x) * (1. - first * .86));
    edge += lamp * u_ink * (.55 - .43 * first);
    if (front) surface *= smoothstep(.0, .2, abs(depth.x));
    else edge = mix(inside, u_paper, .32 + .36 * first);
    return vec4((front ? face : inside) * surface + edge * (shell - surface), shell);
}

const float orbitEye = 5.1;
// Project each circular end cap onto the two screen axes. These extrema
// are the tangents to the rim in perspective, also when viewed on edge.
void orbitFit(float h, float s, vec2 axis, inout vec2 lo, inout vec2 hi) {
    float z = 1. - s * h / orbitEye;
    float denom = z*z - (1. - s*s) / (orbitEye * orbitEye);
    vec2 centre = axis * (z*h - s / orbitEye) / denom;
    vec2 reach = sqrt(max(vec2(0.), centre*centre + (1. - (1. + h*h) * axis*axis) / denom));
    lo = min(lo, centre - reach);
    hi = max(hi, centre + reach);
}

vec3 artwork(vec2 p) {
    float tilt = radians(u_params.x);
    float elevation = mix(24., 10., smoothstep(.67, 1.3, u_res.x / u_res.y));
    float view = clamp(radians(elevation + 4. * sin(u_time * u_params.z * .011)) - u_drag.y * 1.9, -1.03, 1.03);
    float s = sin(view), c = cos(view), l = sin(tilt), r = cos(tilt);
    float pitch = orbitHeight * (1. + .01 * u_params.y);
    float halfH = pitch + orbitHeight * .5;
    float copies = clamp(floor(orbitTau / (orbitHeight * (u_aspect + .24)) + .25), 2., 18.);

    // Fit the cylinder in both orientations and account for perspective.
    vec2 axis = vec2(-l, r) * c;
    vec2 lo = vec2(0.), hi = vec2(0.);
    orbitFit(halfH, s, axis, lo, hi);
    orbitFit(-halfH, s, axis, lo, hi);
    vec2 size = hi - lo;
    p *= max(size.x * u_res.y / u_res.x / .87, size.y / .83);
    vec2 q = mat2(r, -l, l, r) * (p + .5 * (hi + lo));
    vec3 ray = vec3(q.x, c * q.y - orbitEye * s, -s * q.y - orbitEye * c);
    vec3 v = ray / max(length(ray.xz), .0001);
    vec3 origin = vec3(0., s * orbitEye, c * orbitEye);
    vec3 base = origin - v * dot(origin.xz, v.xz);
    float radius2 = dot(base.xz, base.xz);
    if (radius2 > 1.1) return u_paper;
    float coverage = aa(radius2 - 1.);
    vec2 depth = sqrt(max(vec2(1., .875) - radius2, 0.));
    vec4 farSide = orbitShell(base, v, depth.yx, pitch, copies, false);
    vec4 nearSide = orbitShell(base, v, -depth, pitch, copies, true);
    vec3 behind = farSide.rgb + (1. - farSide.a) * u_paper;
    return mix(u_paper, nearSide.rgb + (1. - nearSide.a) * behind, coverage);
}
`
};
