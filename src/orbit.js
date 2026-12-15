// Three coaxial bands share two cylinder intersections per side. The side
// walls sample the letter field between those hits, without a ray march.
export const orbit = {
    id: 'orbit',
    title: 'Type orbit',
    text: 'TYPE',
    font: 'unbounded',
    paper: '#3020f8',
    ink: '#fff781',
    controls: [
        { label: 'Tilt', min: -45, max: 45, step: 1, value: 13, unit: '°' },
        { label: 'Spacing', min: 6, max: 60, step: 1, value: 20, unit: '%' },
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
    return clamp(sdf(q), -.05, .05);
}

// A point on the ray is specified by its distance along the horizontal
// projection of the ray, measured from its closest approach to the axis.
vec4 orbitShell(vec3 base, vec3 v, vec2 depth, float pitch, float copies, bool front) {
    vec3 a = base + v * depth.x;
    vec3 b = base + v * depth.y;
    vec2 uv = vec2(atan(a.x, a.z), a.y);
    vec2 delta = vec2(atan(a.z*b.x - a.x*b.z, dot(a.xz, b.xz)), b.y - a.y);
    float d = orbitText(uv, pitch, copies);
    float side = 1.;
    for (int i = 1; i <= 8; ++i) {
        side = min(side, orbitText(uv + (.125 * float(i)) * delta, pitch, copies));
    }
    float shade = 1. - abs(depth.x);
    float surface = aa(d);
    float shell = max(surface, aa(side));
    float light = smoothstep(-1., 1., a.x + .25 * a.y);
    vec3 color = front ? mix(u_ink, u_ink * vec3(1., .69, .28), shade)
                       : u_paper * (.23 + .2 * light) + vec3(.012, .0, .025);
    vec3 edge = u_paper * (.48 + .23 * light) + vec3(.14, .065, .1);
    if (front) surface *= smoothstep(.0, .2, abs(depth.x));
    return vec4(color * surface + edge * (shell - surface), shell);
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
    float view = clamp(radians(12.) - u_drag.y * 1.9, -1.03, 1.03);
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
    vec2 depth = sqrt(max(vec2(1., .908) - radius2, 0.));
    vec4 farSide = orbitShell(base, v, depth.yx, pitch, copies, false);
    vec4 nearSide = orbitShell(base, v, -depth, pitch, copies, true);
    vec3 behind = farSide.rgb + (1. - farSide.a) * u_paper;
    return mix(u_paper, nearSide.rgb + (1. - nearSide.a) * behind, coverage);
}
`
};
