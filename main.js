// Browser entry point: wires built-in glyph masters, drag-and-drop font/UFO
// import, live exports (.glif/.svg/.png), keyboard shortcuts, and the WebGL renderer.

import { MAX_CURVES, makeBuiltinSourceGeometry, makeBuiltinTargetGeometry } from './src/shapes.js';
import { compileMorphPair } from './src/bezier.js';
import { extractFontGeometry, normalizeGlifContours, buildGlifXML, buildSVG } from './src/glyph-io.js';
import { startRenderer } from './src/renderer.js';

// Source/target masters as raw geometry; rebuildMorph() compiles them into the
// shared-topology basePoints/curvesDef + aligned morphTargetPoints.
let morphSourceGeom = makeBuiltinSourceGeometry();
let morphTargetGeom = makeBuiltinTargetGeometry();
let activeFont = null;

const state = {
    basePoints: [],
    curvesDef: [],
    morphTargetPoints: null,
    currentPoints: []
};

function rebuildMorph(nextSource = morphSourceGeom, nextTarget = morphTargetGeom) {
    const compiled = compileMorphPair(nextSource, nextTarget, MAX_CURVES);
    if (!compiled) return false;
    if (!compiled.ok) {
        alert(`Morph pair too complex (${compiled.totalCurves} curves, max ${compiled.maxCurves}). Keeping previous shapes.`);
        return false;
    }
    morphSourceGeom = nextSource;
    morphTargetGeom = nextTarget;
    state.basePoints.length = 0;
    state.basePoints.push(...compiled.points);
    state.curvesDef.length = 0;
    state.curvesDef.push(...compiled.curves);
    state.morphTargetPoints = compiled.targetPoints;
    state.currentPoints = state.basePoints.map(p => ({ x: p.x, y: p.y }));
    return true;
}

rebuildMorph();

function updateFontPreview(text) {
    const geom = extractFontGeometry(activeFont, text);
    if (!geom) return false; // keep the current shape rather than alerting
    if (geom.curves.length > MAX_CURVES) {
        alert(`String too complex. Contains ${geom.curves.length} geometric curves (Max ${MAX_CURVES}). Try fewer characters.`);
        return false;
    }
    return rebuildMorph(geom, morphTargetGeom);
}

function updateMorphTarget(text) {
    const geom = extractFontGeometry(activeFont, text);
    if (!geom) return false;
    if (geom.curves.length > MAX_CURVES) {
        alert(`Morph target too complex. Contains ${geom.curves.length} geometric curves (Max ${MAX_CURVES}).`);
        return false;
    }
    return rebuildMorph(morphSourceGeom, geom);
}

function addDragAndDropSupport() {
    const dropZone = document.getElementById('drop-zone');
    const liveTextUI = document.getElementById('live-text-container');
    const liveTextInput = document.getElementById('live-text');
    const morphTargetInput = document.getElementById('morph-target');

    liveTextInput.addEventListener('input', (e) => {
        updateFontPreview(e.target.value || ' ');
    });
    morphTargetInput.addEventListener('input', (e) => {
        updateMorphTarget(e.target.value || ' ');
    });

    document.body.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('active');
    });

    document.body.addEventListener('dragleave', (e) => {
        e.preventDefault();
        // relatedTarget is null when the drag exits the window entirely — without
        // this the full-screen overlay stays up and blocks all UI interaction.
        if (e.target === dropZone || !e.relatedTarget) dropZone.classList.remove('active');
    });

    document.body.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('active');

        const file = e.dataTransfer.files[0];
        if (!file) return;
        const name = file.name.toLowerCase();

        if (name.endsWith('.ttf') || name.endsWith('.otf') || name.endsWith('.woff')) {
            if (typeof opentype === 'undefined') {
                return alert('OpenType.js failed to load (offline or CDN blocked) — .ttf/.otf/.woff parsing is unavailable.');
            }
            const reader = new FileReader();
            reader.onerror = () => {
                alert('Could not read font file.');
                console.error(reader.error);
            };
            reader.onload = (ev) => {
                try {
                    activeFont = opentype.parse(ev.target.result);
                    liveTextUI.style.display = 'block';
                    updateFontPreview(liveTextInput.value);
                    updateMorphTarget(morphTargetInput.value);
                } catch (err) {
                    alert('Could not parse OpenType font format.');
                    console.error(err);
                }
            };
            reader.readAsArrayBuffer(file);
            return;
        }

        if (!name.endsWith('.glif')) return alert('Please drop a valid .ttf, .otf, .woff, or .glif file.');

        const reader = new FileReader();
        reader.onerror = () => {
            alert('Could not read .glif file.');
            console.error(reader.error);
        };
        reader.onload = (ev) => {
            try {
                const parser = new DOMParser();
                const xml = parser.parseFromString(ev.target.result, 'text/xml');
                if (xml.querySelector('parsererror')) {
                    return alert('Could not parse .glif file — invalid XML.');
                }

                // UFO semantics: off-curve points have no type attribute (or
                // type="offcurve"); everything else (qcurve/curve/line/move) is on-curve.
                const rawContours = Array.from(xml.querySelectorAll('contour')).map(contour =>
                    Array.from(contour.querySelectorAll('point')).map(pt => ({
                        x: parseFloat(pt.getAttribute('x')),
                        y: parseFloat(pt.getAttribute('y')),
                        on: pt.getAttribute('type') !== null && pt.getAttribute('type') !== 'offcurve'
                    }))
                );

                const normalized = normalizeGlifContours(rawContours);
                if (!normalized.ok) {
                    if (normalized.reason === 'NO_POINTS') {
                        return alert('No contour points found in this .glif file.');
                    }
                    return alert('No drawable contours found in this .glif file.');
                }
                if (normalized.curves.length > MAX_CURVES) {
                    return alert('File contains too many curves for standalone browser prototype (' + normalized.curves.length + '/' + MAX_CURVES + ' max).');
                }
                if (!rebuildMorph({ points: normalized.points, curves: normalized.curves }, morphTargetGeom)) {
                    return;
                }
                activeFont = null;
                liveTextUI.style.display = 'none';
            } catch (err) {
                alert('Could not process .glif file.');
                console.error(err);
            }
        };
        reader.readAsText(file);
    });
}

function downloadBlob(content, mimeType, filename) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

function init() {
    startRenderer(state);
    addDragAndDropSupport();

    // UFO .glif Exporter
    document.getElementById('btn-export').addEventListener('click', () => {
        if (state.curvesDef.length === 0) return;
        downloadBlob(buildGlifXML(state.currentPoints, state.curvesDef), 'text/xml', `gpu_morphed_${Date.now()}.glif`);
    });

    // SDF / Image Exporter — toBlob avoids data-URL size limits on large canvases
    document.getElementById('btn-export-png').addEventListener('click', () => {
        const c = document.getElementById('webgl-canvas');
        c.toBlob((blob) => {
            if (!blob) return alert('PNG capture failed.');
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `gpu_texture_asset_${Date.now()}.png`;
            a.click();
            URL.revokeObjectURL(url);
        }, 'image/png');
    });

    // SVG Vector Asset Exporter
    document.getElementById('btn-export-svg').addEventListener('click', () => {
        if (state.curvesDef.length === 0) return;
        downloadBlob(buildSVG(state.currentPoints, state.curvesDef), 'image/svg+xml', `vector_shape_${Date.now()}.svg`);
    });

    // Keyboard shortcut to hide UI
    window.addEventListener('keydown', (e) => {
        // Don't hijack typing in the live-text field (or any future text input)
        if (e.target.matches('input[type="text"], textarea, select')) return;
        if (e.key.toLowerCase() === 'h') {
            const panel = document.querySelector('.controls-panel');
            if (panel) {
                panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
            }
        }
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
