import { measure } from './specimens.js';

export const score = {
    id: 'score', title: 'Type harp', text: 'S', font: 'syne',
    ink: '#ffbb3c', paper: '#120823',
    controls: [
        { label: 'Strings', min: 5, max: 18, step: 1, value: 13 },
        { label: 'Sweep time', min: 2, max: 12, step: 1, value: 6, unit: 's' },
        { label: 'Sustain', min: 5, max: 100, step: 1, value: 64, unit: '%' }
    ],
    body: `
vec3 artwork(vec2 p) {
    bool reverse = dot(u_paper, vec3(.2126, .7152, .0722)) > .57;
    vec3 paper = reverse ? 1. - u_paper : u_paper;
    vec3 ink = reverse ? 1. - u_ink : u_ink;
    float count = u_params.x;
    float sustain = u_params.z * .01;
    float size = min(.71, .79 * u_res.x / u_res.y / u_aspect);
    vec2 q = p / size;
    float pixel = 1. / (u_res.y * size);

    // One sweep reads the same string centres as the synthesizer.
    float span = u_aspect + .16;
    float head = u_down ? clamp(u_pointer.x / size, -.5 * span, .5 * span)
                        : span * (fract(.43 + u_time / u_params.y) - .5);
    float dx = q.x - head;
    float row = floor((q.y + .5) * count);
    float y = (row + .5) / count - .5;
    float stripe = step(abs(y), .5);
    float dy = (q.y - y) * count;
    float edge = sdf(vec2(head, y));
    float live = stripe * (1. - smoothstep(-.006, .006, edge));
    float key = clamp(floor(u_drag.y * 16. + .5), -12., 12.);
    float phase = u_time * (13. + .3 * row + key * .3);
    float vibration = .115 * live * exp(-abs(dx) * (5. - sustain * 4.))
                     * sin(dx * (32. + 16. * y) + phase);
    float wireDist = abs(dy - vibration) / count;
    float trail = exp(-abs(dx) * (7. - 5. * sustain));
    float pulse = stripe * (1. - smoothstep(.1, .5, abs(dy - vibration)));
    float d = sdf(vec2(q.x, q.y - vibration / count));
    float fill = aa(max(d, (abs(dy - vibration) - .37) / count));

    vec3 fire = mix(ink.brg, ink.rbg, smoothstep(-.55, -.18, y + key * .01));
    fire = mix(fire, ink, smoothstep(-.23, .17, y + key * .01));
    fire = mix(fire, ink.gbr, smoothstep(.13, .61, y + key * .01));
    vec3 light = mix(fire, vec3(1.), .77);
    vec3 col = paper;
    float glow = exp(-max(d, 0.) * 13.);
    col += fire * (.095 * glow + .14 * trail * live) * pulse;
    vec3 note = fire * (.98 - .79 * wireDist * count + .20 * live + .17 * trail);
    note += .41 * fire * exp(-abs(d) * 72.);
    col = mix(col, note, fill);
    float wire = 1. - smoothstep(0., 1.18 * pixel, wireDist);
    col = mix(col, light, wire * stripe * (.24 + .12 * fill + .48 * live));
    float shift = .115 * live * sin(phase);
    float disc = length(vec2(dx * count, dy - shift));
    col += live * (.55 * light * exp(-2. * disc) + .78 * fire * exp(-145. * wireDist - 6. * abs(dx)));
    float cursor = aa(max(abs(dx) - .87 * pixel, abs(q.y) - .59));
    float marker = aa(abs(dx) + abs(abs(q.y) - .58) - .021);
    vec3 accent = mix(ink, vec3(1.), .67);
    col = mix(col, accent, max(cursor * .91, marker));
    col = mix(col, paper, live * aa(disc - .232));
    col = mix(col, vec3(1.), live * aa(disc - .145));
    return reverse ? 1. - col : col;
}`
};

// Intersect one horizontal string with all the quadratics. As in the field
// shader, include lower endpoints, skip upper ones and use nonzero winding.
function intervals({ points, curves }, y, scale) {
    const edges = [];
    for (const [i, j, k] of curves) {
        const p = points[i], q = points[j], r = points[k];
        const u = p.y - y, v = q.y - y, w = r.y - y;
        if (Math.min(u, v, w) > 0 || Math.max(u, v, w) <= 0) continue;
        const both = (u > 0) === (w > 0);
        const det = v * v - u * w;
        if (both && det <= 0) continue;
        const a = u - 2 * v + w, b = u - v;
        const root = Math.sqrt(Math.max(0, det));
        function crossing(direction) {
            const s = direction * root;
            const t = b * s < 0 ? u / (b - s) : (b + s) / a;
            if (!(t >= 0 && t <= 1)) return;
            const x = ((1 - t) ** 2 * p.x + 2 * (1 - t) * t * q.x + t * t * r.x) * scale;
            edges.push({ x, direction });
        }
        if (both || u <= 0) crossing(1);
        if (both || u > 0) crossing(-1);
    }
    edges.sort((a, b) => a.x - b.x);
    const strokes = [];
    let start, winding = 0;
    for (const { x, direction } of edges) {
        if (!winding) start = x;
        winding += direction;
        if (!winding && x > start) strokes.push([start, x]);
    }
    return strokes;
}

export function readStrings(shape, count) {
    const { width, height } = measure(shape.points);
    return {
        aspect: width / height,
        strings: Array.from({ length: count }, (_, index) =>
            intervals(shape, ((index + .5) / count - .5) * height, 1 / height))
    };
}

// Check the entire motion between frames so a fast sweep can hit a hairline.
// Tapping, resuming and changing key play the chord under the cursor.
export function struck(strokes, from, to) {
    return strokes.some(([left, right]) => {
        if (from == null) return left <= to && to < right;
        return from < left && to >= left || from >= right && to < right;
    });
}

const pentatonic = [0, 3, 5, 7, 10];

// Only constructed by the sound button. A fixed bank of voices keeps fast
// scrubbing bounded. The same mix goes to the speakers and video recorder.
export function createInstrument() {
    const audio = new AudioContext();
    const recorder = audio.createMediaStreamDestination?.();
    const master = audio.createGain();
    master.connect(audio.destination);
    if (recorder) master.connect(recorder);
    const wave = audio.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, .32, .08, .04, 0, .024]));
    const voices = Array.from({ length: score.controls[0].max }, (_, index) => {
        const oscillator = audio.createOscillator();
        oscillator.setPeriodicWave(wave);
        oscillator.frequency.value = 110 * 2 ** (Math.floor(index / 5) + pentatonic[index % 5] / 12);
        const level = audio.createGain();
        level.gain.value = 0;
        const pan = audio.createStereoPanner();
        pan.pan.value = .38 * Math.sin(index * 2.4);
        oscillator.connect(level).connect(pan).connect(master);
        oscillator.start();
        return { gain: level.gain, detune: oscillator.detune };
    });
    audio.resume();

    // Preserve the current level when a pluck interrupts its predecessor.
    function hold(gain, now) {
        if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
        else {
            const level = gain.value;
            gain.cancelScheduledValues(now);
            gain.setValueAtTime(level, now);
        }
    }

    let lastShape, roll, lastX, lastDown, lastPitch, lastDuration;
    function silence() {
        if (lastX == null) return;
        for (const { gain } of voices) {
            hold(gain, audio.currentTime);
            gain.setTargetAtTime(0, audio.currentTime, .006);
        }
        lastX = null;
    }

    return {
        stream: recorder?.stream ?? null,
        silence,
        render(shape, frame, playing) {
            const { width, height, margin = 0, time, drag, pointer, down, params: [count, duration, sustain] } = frame;
            if (!playing && !down) return silence();
            if (shape !== lastShape || count !== roll?.strings.length) {
                silence();
                lastShape = shape;
                roll = readStrings(shape, count);
            }
            const size = Math.min(.71, .79 * width / (height - 2 * margin) / roll.aspect);
            const span = roll.aspect + .16;
            const x = down ? pointer[0] / size : span * ((.43 + time / duration) % 1 - .5);
            const pitch = Math.max(-12, Math.min(12, Math.round(drag[1] * 16)));
            if (down !== lastDown || pitch !== lastPitch || duration !== lastDuration) lastX = null;
            if (!down && lastX != null && x < lastX) lastX = -.5 * span;
            const now = audio.currentTime;
            for (const [i, strokes] of roll.strings.entries()) {
                const { gain, detune } = voices[i];
                if (lastX == null) detune.setTargetAtTime(pitch * 100, now, .008);
                if (!struck(strokes, lastX, x)) continue;
                const strength = .086 / (1 + .055 * i);
                const attack = now + .006;
                hold(gain, now);
                gain.linearRampToValueAtTime(strength, attack);
                gain.exponentialRampToValueAtTime(.00001, attack + .23 + sustain * .026);
                gain.setValueAtTime(0, attack + .24 + sustain * .026);
            }
            lastX = x;
            lastDown = down;
            lastPitch = pitch;
            lastDuration = duration;
        },
        dispose() {
            silence();
            setTimeout(() => {
                recorder?.stream.getTracks().forEach(track => track.stop());
                audio.close();
            }, 50);
        }
    };
}
