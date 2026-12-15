// A ligature can turn several full letters into a single outer contour.
// Partition only the joined master, preserving each stem during the morph.
import { compileMorphPair, contourSignedArea, flattenContours, sampleQuad, splitContours, splitQuad } from './bezier.js';

function crossings({ p0, p1, p2 }, axis, value) {
    const a = p0[axis] - 2 * p1[axis] + p2[axis];
    const b = 2 * (p1[axis] - p0[axis]);
    const c = p0[axis] - value;
    const det = b * b - 4 * a * c;
    if (det <= 0) return [];
    // Compute the smaller root by division to avoid cancellation on
    // nearly straight quadratic segments.
    const q = -0.5 * (b + (b < 0 ? -1 : 1) * Math.sqrt(det));
    const roots = a === 0 ? [-c / b] : [q / a, c / q];
    return roots.filter(t => t > 0 && t < 1).sort((u, v) => u - v);
}

function stems(rings, y) {
    const positions = [];
    let sign = 0;
    for (const ring of rings) {
        const area = contourSignedArea(ring);
        if (Math.abs(area) > Math.abs(sign)) sign = area;
        for (const curve of ring) {
            for (const t of crossings(curve, 'y', y)) {
                positions.push({ x: sampleQuad(curve, t).x, ring, area });
            }
        }
    }
    const bodies = new Set(positions.filter(p => p.area * sign > 0).map(p => p.ring));
    return { positions: positions.sort((a, b) => a.x - b.x), bodies };
}

function trace(start) {
    const ring = [];
    let node = start;
    do {
        ring.push(node.curve);
        node = node.next;
    } while (node !== start);
    return ring;
}

function bridge(a, b) {
    const p0 = a.curve.p2, p2 = b.curve.p0;
    const p1 = { x: (p0.x + p2.x) / 2, y: (p0.y + p2.y) / 2 };
    return { curve: { p0, p1, p2 }, next: b };
}

// Intersect a vertical line with the ink between adjacent stems. Each
// crossing pair either opens a counter or separates two letters. Ignore
// unrelated overhangs (the hook of an f, for instance).
function partition(rings, x, y) {
    const hits = [], nodes = [];
    for (const ring of rings) {
        const first = nodes.length;
        for (let c of ring) {
            if (Math.abs(c.p0.x - x) < 1e-7) return null;
            let previous = 0;
            for (const t of crossings(c, 'x', x)) {
                const [piece, rest] = splitQuad(c, (t - previous) / (1 - previous));
                const node = { curve: piece };
                nodes.push(node);
                hits.push(node);
                c = rest;
                previous = t;
            }
            nodes.push({ curve: c });
        }
        for (let i = first; i < nodes.length; i++) nodes[i].next = nodes[i + 1] || nodes[first];
    }
    if (hits.length % 2 || hits.length > 16) return null;
    hits.sort((a, b) => a.curve.p2.y - b.curve.p2.y);
    for (let i = 0; i < hits.length; i += 2) {
        const a = hits[i], b = hits[i + 1];
        const left = a.next, right = b.next;
        // Two opposite traversals of the seam cancel under nonzero winding.
        a.next = bridge(a, right);
        b.next = bridge(b, left);
        const ring = trace(a);
        if (ring.includes(b.curve)) continue; // opened a counter
        const other = trace(b);
        if (ring.some(c => crossings(c, 'y', y).length) && other.some(c => crossings(c, 'y', y).length)) {
            const seen = new Set();
            const result = [];
            for (const node of nodes) {
                if (seen.has(node.curve)) continue;
                const part = trace(node);
                result.push(part);
                for (const curve of part) seen.add(curve);
            }
            return result;
        }
        a.next = left;
        b.next = right;
    }
    return null;
}

export function compileLigaturePair(sourceGeometry, targetGeometry) {
    // Probe the lower stems, away from the baseline serifs and crossbars.
    // A letter like h can contribute two stems but only one body.
    const source = splitContours(sourceGeometry), target = splitContours(targetGeometry);
    const ys = sourceGeometry.points.concat(targetGeometry.points).map(p => p.y);
    const bottom = Math.min(...ys);
    const y = bottom + (Math.max(...ys) - bottom) * 0.4;
    const a = stems(source, y), b = stems(target, y);
    const reverse = a.bodies.size < b.bodies.size;
    const [loose, fused] = reverse ? [b, a] : [a, b];
    if (fused.bodies.size !== 1 || loose.bodies.size < 2 || loose.bodies.size > 4 ||
        loose.positions.length !== fused.positions.length || loose.positions.length % 2) return null;

    let rings = reverse ? source : target;
    for (let i = 2; i < loose.positions.length; i += 2) {
        const right = loose.positions[i];
        if (loose.positions[i - 1].ring === right.ring) continue;
        const leftEdge = fused.positions[i - 1].x, gap = fused.positions[i].x - leftEdge;
        if (gap < 1e-6) return null;
        // A plain upright (e.g. a sans i) has no left projection. Let the
        // preceding letter carry the crossbar up to the edge of that stem.
        const upright = right.ring.every(c => c.p0.x >= right.x - 1e-7);
        const slice = t => partition(rings, leftEdge + gap * t, y);
        rings = slice(upright ? 0.999 : 0.5) ?? slice(0.48);
        if (!rings) return null;
    }
    if (stems(rings, y).bodies.size !== loose.bodies.size) return null;
    // Always align in the same order so swapping masters retraces the morph.
    const pair = compileMorphPair(reverse ? targetGeometry : sourceGeometry, flattenContours(rings));
    if (!pair?.ok) return null;
    if (reverse) [pair.points, pair.targetPoints] = [pair.targetPoints, pair.points];
    // Use the untouched outline at the endpoint to avoid antialiasing a seam.
    pair[reverse ? 'startPair' : 'endPair'] = compileMorphPair(reverse ? sourceGeometry : targetGeometry);
    return pair;
}
