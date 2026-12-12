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

uniform vec2 u_offset;
uniform float u_zoom;

in vec2 v_uv;
out vec4 fragColor;

// Exact mathematical distance to a quadratic Bezier curve
// Adapted math by Inigo Quilez, evaluating the derivative of the distance squared
// function to find the closest algebraic roots. This method eliminates the need
// for coarse bounding geometries or texture atlases.
float sdBezier(vec2 pos, vec2 A, vec2 B, vec2 C) {
    vec2 a = B - A;
    vec2 b = A - 2.0*B + C;
    vec2 c = a * 2.0;
    vec2 d = A - pos;

    float kk = 1.0 / dot(b,b);
    float kx = kk * dot(a,b);
    float ky = kk * (2.0*dot(a,a)+dot(d,b)) / 3.0;
    float kz = kk * dot(d,a);

    float res = 0.0;
    float p = ky - kx*kx;
    float p3 = p*p*p;
    float q = kx*(2.0*kx*kx - 3.0*ky) + kz;
    float h = q*q + 4.0*p3;

    if(h >= 0.0) {
        h = sqrt(h);
        vec2 x = (vec2(h, -h) - q) / 2.0;
        // Real cube root using sign to preserve negativity
        vec2 uv = sign(x) * pow(abs(x), vec2(1.0/3.0));
        float t = uv.x + uv.y - kx;
        t = clamp(t, 0.0, 1.0);

        vec2 qos = d + (c + b*t)*t;
        res = dot(qos, qos);
    } else {
        float z = sqrt(-p);
        float v = acos( q/(p*z*2.0) ) / 3.0;
        float m = cos(v);
        float n = sin(v)*1.732050808; // sqrt(3)
        vec3 t = vec3(m + m, -n - m, n - m) * z - kx;
        t = clamp(t, 0.0, 1.0);

        vec2 qos = d + (c + b*t.x)*t.x;
        res = dot(qos,qos);

        qos = d + (c + b*t.y)*t.y;
        res = min(res, dot(qos,qos));
        // The third root is typically not the minimum for Bezier, but just to be safe:
        qos = d + (c + b*t.z)*t.z;
        res = min(res, dot(qos,qos));
    }
    return sqrt(res);
}

// Ray-casting Winding Number evaluation
// Shoots a horizontal ray strictly to the right (+x) from 'p'
int calcWinding(vec2 p, vec2 P0, vec2 P1, vec2 P2) {
    float A = P0.y - 2.0*P1.y + P2.y;
    float B = 2.0*(P1.y - P0.y);
    float C = P0.y - p.y;

    int winding = 0;

    // Near-linear case (when control point is flat)
    if (abs(A) < 1e-6) {
        if (abs(B) > 1e-6) {
            float t = -C / B;
            // Use [0, 1) to avoid triggering the same point twice on connecting curves
            if (t >= 0.0 && t < 1.0) {
                float x_int = (1.0-t)*(1.0-t)*P0.x + 2.0*t*(1.0-t)*P1.x + t*t*P2.x;
                if (x_int > p.x) {
                    float dy = P2.y - P0.y;
                    if (dy > 0.0) winding += 1;
                    else if (dy < 0.0) winding -= 1;
                }
            }
        }
        return winding;
    }

    // Solve the quadratic equation for ray intersection
    float disc = B*B - 4.0*A*C;
    if (disc >= 0.0) {
        float sqrt_disc = sqrt(disc);
        float t1 = (-B - sqrt_disc) / (2.0*A);
        float t2 = (-B + sqrt_disc) / (2.0*A);

        if (t1 >= 0.0 && t1 < 1.0) {
            float x_int = (1.0-t1)*(1.0-t1)*P0.x + 2.0*t1*(1.0-t1)*P1.x + t1*t1*P2.x;
            if (x_int > p.x) {
                // Exact derivative at intersection
                float dy = 2.0*(1.0-t1)*(P1.y - P0.y) + 2.0*t1*(P2.y - P1.y);
                if (dy > 0.0) winding += 1;
                else if (dy < 0.0) winding -= 1;
            }
        }
        if (t2 >= 0.0 && t2 < 1.0) {
            float x_int = (1.0-t2)*(1.0-t2)*P0.x + 2.0*t2*(1.0-t2)*P1.x + t2*t2*P2.x;
            if (x_int > p.x) {
                float dy = 2.0*(1.0-t2)*(P1.y - P0.y) + 2.0*t2*(P2.y - P1.y);
                if (dy > 0.0) winding += 1;
                else if (dy < 0.0) winding -= 1;
            }
        }
    }
    return winding;
}

void main() {
    // Center at 0, map to approx [-1.2, 1.2] based on aspect ratio
    vec2 uv = (v_uv - 0.5) * 2.5;
    uv.x *= u_resolution.x / u_resolution.y;

    // Apply User Agent Pan and Zoom
    uv = (uv - u_offset) / u_zoom;

    float min_dist = 1000.0;
    int winding = 0;
    float flaw_intensity = 0.0;

    // Loop through all geometric Bezier curves evaluating exact distance and winding
    for(int i = 0; i < u_num_curves; ++i) {
        vec4 c0 = texelFetch(u_curves, ivec2(i, 0), 0);
        vec4 c1 = texelFetch(u_curves, ivec2(i, 1), 0);
        vec2 p0 = c0.xy;
        vec2 p1 = c0.zw;
        vec2 p2 = c1.xy;
        float kink = c1.z;

        // The curve lies inside the convex hull of its control points, so this
        // box bounds both the true distance and any possible ray intersections.
        vec2 bmin = min(p0, min(p1, p2));
        vec2 bmax = max(p0, max(p1, p2));

        // 1. Distance for Anti-aliasing. The box distance is a lower bound on the
        // true distance, so curves that provably cannot lower the running minimum
        // (or feed the kink glow) skip the expensive cubic root solve entirely.
        vec2 gap = max(max(bmin - uv, uv - bmax), vec2(0.0));
        float boxDist = length(gap);
        float threshold = (u_show_flaws && kink > 0.5) ? max(min_dist, 0.05) : min_dist;
        if (boxDist < threshold) {
            float d;
            vec2 b_vec = p0 - 2.0*p1 + p2;
            if (dot(b_vec, b_vec) < 1e-6) {
                // It's a linear segment, fallback to precise line segment distance
                vec2 pa = uv - p0, ba = p2 - p0;
                float h = clamp( dot(pa,ba)/max(dot(ba,ba), 1e-8), 0.0, 1.0 );
                d = length( pa - ba*h );
            } else {
                // Evaluate cubic roots for true quadratic bezier distance
                d = sdBezier(uv, p0, p1, p2);
            }

            min_dist = min(min_dist, d);
            if (u_show_flaws && kink > 0.5) {
                flaw_intensity += smoothstep(0.04, 0.0, d);
            }
        }

        // 2. Winding Number — only curves whose hull straddles the +x ray can contribute
        if (uv.y >= bmin.y && uv.y <= bmax.y && uv.x < bmax.x) {
            winding += calcWinding(uv, p0, p1, p2);
        }
    }

    // Inside features Winding != 0, assign a negative distance
    float signed_dist = (winding != 0) ? -min_dist : min_dist;

    // --- AA ALGORITHM ---
    // Instead of using derivatives or large supersampling,
    // fwidth maps the world distance slope exactly into screen pixels.
    float fw = fwidth(signed_dist) * 1.5;
    if (fw == 0.0) fw = 0.005;

    // Smoothstep creates our crisp perfectly anti-aliased edge.
    float alpha = smoothstep(fw, -fw, signed_dist);

    if (u_render_mode == 1) { // Ink Bleed (Physics simulation)
        // High-frequency deterministic noise to simulate paper capillary action
        float noise = fract(sin(dot(uv, vec2(12.9898, 78.233))) * 43758.5453);
        float bleed = noise * 0.04;
        alpha = smoothstep(fw + bleed, -fw - bleed, signed_dist - 0.015);
    }
    // ClearType (mode 2) is handled below as a per-channel mix; the base alpha
    // already equals its green-channel coverage.

    // Aesthetics: Rich Colors and Lighting
    // Background with soft radial vignette
    float vFactor = length(uv) * 0.25;
    vec3 bgColor = vec3(0.08, 0.08, 0.12) - vFactor;

    // Technical Artist Feature: Smooth mathematical grid lines
    vec2 grid_uv = uv * 5.0;
    vec2 grid = abs(fract(grid_uv - 0.5) - 0.5) / max(fwidth(grid_uv), 0.001);
    float gridLine = min(grid.x, grid.y);
    float gridAlpha = 1.0 - min(gridLine, 1.0);
    bgColor += vec3(0.2, 0.2, 0.5) * gridAlpha * 0.15;

    // Geometric gradient on the shape itself
    vec3 shapeColor = vec3(
        0.5 + 0.5 * sin(uv.x * 2.0 + u_time * 0.5),
        0.5 + 0.5 * cos(uv.y * 3.0 + u_time * 0.2),
        0.9
    );

    // Mix color based on our exact analytical alpha mask
    vec3 outColor = mix(bgColor, shapeColor, alpha);

    // Apply subpixel bleeding if active
    if (u_render_mode == 2) {
        float dR = signed_dist - dFdx(signed_dist) * 0.33;
        float dG = signed_dist;
        float dB = signed_dist + dFdx(signed_dist) * 0.33;
        outColor = mix(bgColor, shapeColor, vec3(
            smoothstep(fw, -fw, dR),
            smoothstep(fw, -fw, dG),
            smoothstep(fw, -fw, dB)
        ));
    }

    // Modern glow: bleed light based on distance outside
    float glow = smoothstep(0.12, 0.0, max(signed_dist, 0.0));

    // Technical Asset Pipeline: Output raw distance field natively
    if (u_render_mode == 3) {
        // Map raw distance to linear pixel space [0, 1] for external Game Engines
        // Base edge is precisely 0.5. Inside is > 0.5, Outside is < 0.5
        float sdfVal = clamp(-signed_dist * 8.0 + 0.5, 0.0, 1.0);
        outColor = vec3(sdfVal);
        glow = 0.0; // Override glows
    } else {
        outColor += shapeColor * glow * 0.35;
    }

    // Subtle edge highlight
    float edge = smoothstep(0.02, 0.0, abs(signed_dist));
    outColor += vec3(1.0, 1.0, 1.0) * edge * 0.2 * alpha;

    // Overlay red debug kinks if inspected
    if (flaw_intensity > 0.0) {
        outColor = mix(outColor, vec3(1.0, 0.0, 0.2), min(flaw_intensity, 1.0));
    }

    fragColor = vec4(outColor, 1.0);
}
`;
