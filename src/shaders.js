// WebGL 2.0 Shader sources

export const vertexShaderSource = `#version 300 es
in vec2 a_position;
out vec2 v_uv;

void main() {
    // Map from WebGL clip space to a logical 0-1 UV space
    v_uv = a_position * 0.5 + 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

export const fragmentShaderSource = `#version 300 es
precision highp float;

// Curve data texture: texel (i, 0) = [p0.xy, p1.xy], texel (i, 1) = [p2.xy, kinkFlag, unused]
// A texture sidesteps fragment uniform limits (the old vec2[350] arrays needed ~1400
// vec4 slots — over the 1024 cap on many mobile/Apple GPUs) and scales to 1024+ curves.
uniform highp sampler2D u_curves;
uniform int u_num_curves;

uniform vec2 u_resolution;
uniform float u_time;
uniform int u_render_mode;
uniform bool u_show_flaws;
uniform vec3 u_ink;
uniform vec3 u_paper;
uniform float u_stroke;
uniform float u_range;

uniform vec2 u_offset;
uniform float u_zoom;

in vec2 v_uv;
out vec4 fragColor;

// Solve the cubic for stationary squared distance to a quadratic Bezier.
// Adapted from Inigo Quilez. Return squared distance so culling only needs
// a dot product and each pixel takes just one final distance square root.
float sdBezier(vec2 pos, vec2 A, vec2 B, vec2 C) {
    vec2 a = B - A;
    vec2 b = (C - B) - a;
    vec2 c = 2.0 * a;
    vec2 d = A - pos;
    vec2 chord = C - A;
    float bend2 = dot(b, b);
    float span2 = dot(chord, chord);

    // The cubic is ill-conditioned near a straight line. Project onto its
    // chord and refine on the actual curve, keeping even shallow bowls smooth.
    if (bend2 <= 0.04 * span2) {
        float t = clamp(-dot(d, chord) / max(span2, 1e-24), 0.0, 1.0);
        if (bend2 > 1e-12 * span2) {
            for (int i = 0; i < 2; ++i) {
                vec2 v = c + 2.0 * b * t;
                vec2 q = d + (c + b*t)*t;
                float df = dot(v, v) + 2.0 * dot(q, b);
                t = clamp(t - dot(q, v) / max(df, 1e-24), 0.0, 1.0);
            }
        }
        vec2 q = d + (c + b*t)*t;
        return dot(q, q);
    }

    float kk = 1.0 / bend2;
    float kx = kk * dot(a, b);
    float ky = kk * (2.0*dot(a, a) + dot(d, b)) / 3.0;
    float kz = kk * dot(d, a);
    float p = ky - kx*kx;
    float q = kx*(2.0*kx*kx - 3.0*ky) + kz;
    float h = q*q + 4.0*p*p*p;

    if (h >= 0.0) {
        // Recover the smaller cube root from the product to avoid cancellation.
        float u = -sign(q) * pow((abs(q) + sqrt(h)) * 0.5, 1.0/3.0);
        float v = u == 0.0 ? 0.0 : -p/u;
        float t = clamp(u + v - kx, 0.0, 1.0);
        vec2 delta = d + (c + b*t)*t;
        return dot(delta, delta);
    }

    float z = sqrt(-p);
    float theta = acos(clamp(q/(2.0*p*z), -1.0, 1.0)) / 3.0;
    float m = cos(theta);
    float n = sin(theta) * 1.732050808;
    // The middle stationary point is a local maximum.
    vec2 t = clamp(vec2(2.0*m, -n - m) * z - kx, 0.0, 1.0);
    vec2 d0 = d + (c + b*t.x)*t.x;
    vec2 d1 = d + (c + b*t.y)*t.y;
    return min(dot(d0, d0), dot(d1, d1));
}

// Test an upward (+s) or downward (-s) root of a*t*t - 2*b*t + c.
// Rationalize the numerator near cancellation, including the linear case.
bool crossesRay(vec3 x, float a, float b, float c, float s) {
    float t = b*s < 0.0 ? c/(b - s) : (b + s)/a;
    return mix(mix(x.x, x.y, t), mix(x.y, x.z, t), t) > 0.0;
}

int calcWinding(vec2 p, vec2 P0, vec2 P1, vec2 P2) {
    // Include lower endpoints and exclude upper ones. Testing the endpoints
    // directly keeps adjacent curves in agreement at exact scanline joins,
    // even when a root would round to slightly outside [0,1].
    vec3 y = vec3(P0.y, P1.y, P2.y) - p.y;
    bool startAbove = y.x > 0.0;
    bool endAbove = y.z > 0.0;
    bool both = startAbove == endAbove;
    float det = y.y*y.y - y.x*y.z;
    if (both && det <= 0.0) return 0;

    float s = sqrt(max(det, 0.0));
    float a = y.x - 2.0*y.y + y.z;
    float b = y.x - y.y;
    vec3 x = vec3(P0.x, P1.x, P2.x) - p.x;
    int winding = 0;
    if (!startAbove || both) winding += int(crossesRay(x, a, b, y.x, s));
    if (startAbove || both) winding -= int(crossesRay(x, a, b, y.x, -s));
    return winding;
}

void main() {
    vec2 uv = (v_uv - 0.5) * 2.5;
    uv.x *= u_resolution.x / u_resolution.y;
    uv = (uv - u_offset) / u_zoom;
    float pixel = 2.5 / (u_resolution.y * u_zoom);

    // Only distances inside the selected effect's radius can change the
    // fragment. Interior pixels still need winding, but rarely a cubic solve.
    float radius = 2.0 * pixel;
    if (u_render_mode == 1) radius += 0.02;
    if (u_render_mode == 3) radius = 0.0625;
    if (u_render_mode == 4) radius += 0.5 * u_stroke;
    if (u_render_mode == 5) radius = u_range;
    float nearest2 = radius * radius;
    float flaw2 = 0.04 * 0.04;
    int winding = 0;

    for (int i = 0; i < u_num_curves; ++i) {
        vec4 c0 = texelFetch(u_curves, ivec2(i, 0), 0);
        vec4 c1 = texelFetch(u_curves, ivec2(i, 1), 0);
        vec2 p0 = c0.xy;
        vec2 p1 = c0.zw;
        vec2 p2 = c1.xy;
        vec2 bmin = min(p0, min(p1, p2));
        vec2 bmax = max(p0, max(p1, p2));
        // A missing counter is represented by a ring collapsed to a point.
        if (all(equal(bmin, bmax))) continue;

        vec2 gap = max(max(bmin - uv, uv - bmax), vec2(0.0));
        bool kink = u_show_flaws && c1.z > 0.5;
        if (dot(gap, gap) < (kink ? max(nearest2, flaw2) : nearest2)) {
            float d2 = sdBezier(uv, p0, p1, p2);
            nearest2 = min(nearest2, d2);
            if (kink) flaw2 = min(flaw2, d2);
        }

        if (u_render_mode != 4 && uv.y >= bmin.y && uv.y < bmax.y && uv.x < bmax.x) {
            // Entire hull to the right? Only the net change in side matters.
            if (uv.x < bmin.x) {
                winding += int(p2.y > uv.y) - int(p0.y > uv.y);
            } else {
                winding += calcWinding(uv, p0, p1, p2);
            }
        }
    }

    float dist = sqrt(nearest2);
    float sd = winding != 0 ? -dist : dist;
    if (u_render_mode == 5) {
        // High and low bytes of the signed distance. Linear sampling of
        // both channels preserves subpixel detail without float extensions.
        float code = floor(clamp(0.5 + 0.5 * sd / u_range, 0.0, 1.0) * 65535.0 + 0.5);
        fragColor = vec4(floor(code / 256.0), mod(code, 256.0), 0.0, 255.0) / 255.0;
        return;
    }
    if (u_render_mode == 3) {
        // Raw signed distance field, with 0.5 on the contour.
        fragColor = vec4(vec3(clamp(0.5 - sd * 8.0, 0.0, 1.0)), 1.0);
        return;
    }

    if (u_render_mode == 1) {
        // Ink bleed: a small, stable paper texture anchored in glyph space.
        float noise = fract(52.982 * fract(dot(floor(uv * 1200.0), vec2(0.06711, 0.00584))));
        sd -= 0.012 * noise;
    }
    if (u_render_mode == 4) sd = dist - 0.5 * u_stroke;

    // The scale is isotropic. Using it directly keeps the edge filter stable
    // at corners and at thin joins where a derivative can vanish.
    float aa = 0.7 * pixel;
    float alpha = 1.0 - smoothstep(-aa, aa, sd);
    fragColor = vec4(u_ink * alpha, alpha);
    if (u_render_mode == 2) {
        float stepX = clamp(dFdx(sd), -pixel, pixel) / 3.0;
        vec3 coverage = 1.0 - smoothstep(-aa, aa, sd + vec3(-stepX, 0.0, stepX));
        alpha = max(coverage.r, max(coverage.g, coverage.b));
        // Premultiply against the specified paper only for the subpixel fringe.
        fragColor = vec4(u_ink * coverage + u_paper * (alpha - coverage), alpha);
    }
    if (u_show_flaws) {
        float mark = 1.0 - smoothstep(0.0, 0.04, sqrt(flaw2));
        fragColor = mix(fragColor, vec4(1.0, 0.0, 0.2, 1.0), mark);
    }
}
`;
