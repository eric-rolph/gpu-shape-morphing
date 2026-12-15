import { glyphPath } from './glyph-io.js';
import { measure } from './specimens.js';

// A paper card and a transparent sliding screen. Both sheets share a
// 160 × 100 mm trim, a central registration point and a 50% duty cycle.
export const kinegram = {
    id: 'kinegram', title: 'Kinegram', dual: true, font: 'bigshoulders',
    text: 'OPEN', other: 'SHUT', ink: '#121330', paper: '#ff923d',
    controls: [
        { label: 'Stripe pairs per 10 cm', min: 12, max: 80, step: 1, value: 34 },
        { label: 'Angle', min: -90, max: 90, step: 1, value: -22, unit: '°' },
        { label: 'Mask opacity', min: 0, max: 100, step: 1, value: 100, unit: '%' }
    ],
    body: `
vec3 artwork(vec2 p) {
    float scale = min(.8, .54 * u_res.x / u_res.y);
    vec2 q = p / scale;
    float card = aa(max(abs(q.x) - .8, abs(q.y) - .5));
    float angle = radians(u_params.y);
    vec2 axis = vec2(cos(angle), sin(angle));
    float band = u_params.x * dot(q, axis);
    // Pause on each perfect registration before sliding by half a pitch.
    float phase = .5 * smoothstep(-.57, .57, -cos(u_time * 1.65)) + 3. * dot(u_drag, axis);
    float x = fract(band) - .5;
    float w = .5 * fwidth(band);
    float a = aa(sdf(q / min(.75, 1.39 / u_aspect)));
    float b = aa(sdfB(q / min(.75, 1.39 / u_aspectB)));
    // Integrate the *overlap* of the openings, avoiding a ghost of the
    // hidden word where both edges land on the same subpixel.
    float s = fract(phase);
    float first = min(s, 1. - s);
    float middle = s < .5 ? .25 : -.25;
    float openA = .5 - first;
    float openB = first;
    float distA = abs(fract(x - middle - s * .5 + .5) - .5);
    float distB = abs(fract(x - s * .5) - .5);
    float split = clamp(.5 + (.25 - abs(fract(x - .25 + .5) - .5)) / (2.*w), 0., 1.);
    float maskA = clamp((.5 * openA - distA + w) / (2.*w), 0., min(1., openA / (2.*w)));
    float maskB = clamp((.5 * openB - distB + w) / (2.*w), 0., min(1., openB / (2.*w)));
    float light = mix(mix(b, a, split), maskA * a + maskB * b, u_params.z * .01);
    light = mix(light, mix(.5 * (a+b), a*openA + b*openB, u_params.z * .01), smoothstep(.23,.5,w));
    return mix(u_paper, mix(u_ink, u_paper, light), card);
}`
};

export function cardSVG(shape, { params: [pairs, angle], ink, paper }, mask = false) {
    const pitch = 1000 / pairs;
    const n = Math.ceil(950 / pitch);
    function stripes(start) {
        let path = '';
        for (let i = -n; i <= n; i++) {
            path += `M${(i + start) * pitch} -1000h${pitch / 2}v2000h${-pitch / 2}Z`;
        }
        return `<path transform="rotate(${-angle})" d="${path}"/>`;
    }
    function word(geom, name) {
        const size = measure(geom.points);
        const s = Math.min(750 / size.height, 1390 / size.width);
        return `<g clip-path="url(#${name})"><path fill="${paper}" transform="scale(${s} ${-s})" d="${glyphPath(geom.points, geom.curves)}"/></g>`;
    }
    const content = mask ? stripes(0) : `
        <defs>
            <clipPath id="a">${stripes(.5)}</clipPath>
            <clipPath id="b">${stripes(0)}</clipPath>
        </defs>
        <rect x="-800" y="-500" width="1600" height="1000" fill="${ink}"/>
        ${word(shape, 'a')}${word(shape.other, 'b')}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="160mm" height="100mm" viewBox="-800 -500 1600 1000" fill="${ink}">${content}</svg>`;
}
