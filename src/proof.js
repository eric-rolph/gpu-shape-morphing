import { glyphPath } from './glyph-io.js';
import { measure } from './specimens.js';

// Show the very curves sent to the GPU, including shaped ligatures and
// the clock's two-row atlas. Keep point and handle sizes in screen pixels.
export function drawProof(svg, { points, curves }) {
    const { width, height } = measure(points);
    const w = width * 1.18, h = height * 1.16;
    svg.setAttribute('viewBox', [-w / 2, -h / 2, w, h].join(' '));
    svg.replaceChildren();
    const path = (name, d) => {
        const node = document.createElementNS(svg.namespaceURI, 'path');
        node.setAttribute('class', name);
        node.setAttribute('transform', 'scale(1 -1)');
        node.setAttribute('vector-effect', 'non-scaling-stroke');
        node.setAttribute('d', d);
        svg.append(node);
    };
    path('silhouette', glyphPath(points, curves));
    let handles = '', anchors = '', controls = '';
    const pos = p => p.x + ' ' + p.y;
    for (const [i, j, k] of curves) {
        const a = points[i], b = points[j], c = points[k];
        anchors += 'M' + pos(a) + 'l0 0';
        // Straight segments use the midpoint as a synthetic control.
        if (Math.abs(a.x + c.x - 2 * b.x) + Math.abs(a.y + c.y - 2 * b.y) < 1e-7) continue;
        handles += 'M' + pos(a) + 'L' + pos(b) + 'L' + pos(c);
        controls += 'M' + pos(b) + 'l0 0';
    }
    path('handles', handles);
    path('controls', controls);
    path('anchors', anchors);
}
