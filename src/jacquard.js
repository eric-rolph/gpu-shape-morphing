// A reversible two-color weave. The glyph determines which set of
// threads passes over the other at every intersection of the loom.
export const jacquard = {
    id: 'jacquard', title: 'Jacquard', font: 'grenzegotisch', text: 'R',
    ink: '#ffeb9d', paper: '#870c24',
    controls: [
        { label: 'Threads per letter height', min: 22, max: 144, step: 1, value: 82 },
        { label: 'Fold depth', min: 0, max: 100, step: 1, value: 68, unit: '%' },
        { label: 'Repeats', min: 1, max: 5, step: 1, value: 1 }
    ],
    body: `
float hash(vec2 p) {
    vec3 a = fract(p.xyx * vec3(.1031, .103, .0973));
    a += dot(a, a.yzx + 33.33);
    return fract((a.x + a.y) * a.z);
}

// Strong light across a floating thread, shadow where the yarn dives
// underneath the crossing. Fade the twist below its sampling frequency.
float yarn(vec2 p, float over, float resolution, float seed) {
    float roundness = sqrt(max(0., 1. - 3.94 * p.x * p.x));
    float twist = cos(13. * p.x + seed);
    float shade = mix(.70, 1., roundness) - .24 * p.x;
    shade *= mix(1. - .20 * abs(p.y), 1., over);
    return mix(.87, shade * (1. + .14 * twist * smoothstep(3., 7., resolution)), smoothstep(1., 3., resolution));
}

vec3 artwork(vec2 p) {
    float windowAspect = u_res.x / u_res.y;
    float size = min(.51, .67 * windowAspect / (u_aspect + .04));
    float t = .7 * u_time;
    vec2 uv = p / size;
    vec2 grab = u_drag / size;
    float depth = u_params.y * .01;
    float a = 7. * uv.x + 3. * uv.y + t - 4. * grab.x;
    float b = 11. * uv.x - 4. * uv.y + sin(.7 * t) + 5. * grab.y;
    float c = 5. * uv.y - 3. * uv.x - .57 * t;
    float fold = sin(a) + .42 * sin(b) + .62 * sin(c);
    vec2 slope = vec2(7., 3.) * cos(a) + vec2(4.62, -1.68) * cos(b) + vec2(-1.86, 3.1) * cos(c);
    vec2 q = uv + depth * vec2(.031 * sin(c) - .012 * cos(b), .041 * fold);
    q += .042 * clamp(grab, -1., 1.);
    float loom = u_params.x * u_params.z;
    vec2 halfSize = vec2(.5 * u_aspect + .255, .729);
    vec2 extent = min(halfSize, vec2(.43 * windowAspect / size, .755));
    vec2 id = floor(q * loom);
    vec2 thread = fract(q * loom) - .5;
    vec2 xy = (id + .5) / loom;
    // Set a narrow figured border and stepped diamond corners in the
    // same lift plan as the central motif.
    vec2 edge = extent - abs(xy);
    float rim = min(edge.x, edge.y);
    float repeatCount = u_params.z;
    vec2 cell = (2. * extent - .33) / repeatCount;
    vec2 motif = mod(xy, cell) - .5 * cell;
    if (mod(repeatCount, 2.) == 1.) motif = mod(xy + .5 * cell, cell) - .5 * cell;
    float fit = min(cell.x / (u_aspect + .09), cell.y / 1.08);
    float d = sdf(motif / fit);
    bool lift = d < 0.;
    if (rim < .165) {
        float across = edge.x < edge.y ? xy.y : xy.x;
        float diamond = abs(fract(across * 8.) - .5) + abs((rim - .093) * 8.);
        lift = rim < .027 || abs(rim - .15) < .012 || (diamond < .42 && diamond > .12);
    }

    // A broken twill binds long floats. Resolve the crossing as two
    // cylindrical strands when large enough to see individual threads.
    float twill = mod(id.x + 2. * id.y, 7.);
    bool warp = lift != (twill < .5);
    vec2 v = warp ? thread : thread.yx;
    float resolution = size * u_res.y / loom;
    float crossfade = smoothstep(1.05, 3., resolution);
    float fibre = hash(warp ? vec2(id.x, 0.) : vec2(0., id.y));
    float shine = yarn(v, float(warp), resolution, 6.28 * fibre + 12. * v.y);
    shine *= .90 + .12 * fibre + .08 * hash(id);
    float glint = clamp(.45 + .073 * slope.x * depth - .052 * slope.y * depth, .0, 1.);
    vec3 aColor = mix(u_ink, vec3(1.), .24 * pow(glint, 5.));
    vec3 bColor = u_paper + .14 * pow(1. - glint, 3.);
    float weight = mix(lift ? .92 : .08, float(warp), crossfade);
    vec3 yarnColor = mix(bColor, aColor, weight) * shine;
    yarnColor *= .99 + (glint - .5) * .76 + depth * .12 * fold;
    float valley = 1. - smoothstep(.40, .50, abs(v.x));
    yarnColor *= mix(1., .75 + .25 * valley, crossfade);

    // Leave the tail of each warp thread unbound at the two selvages.
    vec2 gap = abs(q) - extent;
    float fringe = (.012 + .040 * hash(vec2(id.x, 2.))) * (1. - smoothstep(.27, .39, abs(thread.x)));
    float edgeDistance = max(gap.x, gap.y - fringe);
    float cover = 1. - smoothstep(-1., 1., edgeDistance * size * u_res.y);
    if (gap.y > .0) yarnColor = mix(u_paper, u_ink, .85 * shine);
    vec3 ground = mix(u_paper * .55, vec3(.08, .026, .08), .26);
    float shadow = max(gap.x - .032, gap.y + .066 * sign(q.y));
    ground *= .51 + .49 * smoothstep(-.05, .12, shadow);
    return mix(ground, yarnColor, cover);
}`
};
