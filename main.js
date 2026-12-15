import { typefaces, preparePair, readFile, loadFont } from './src/specimens.js';
import { featureNames } from './src/collection.js';
import { mountLibrary, settingsName, thumbnail } from './src/library.js';
import { startRenderer } from './src/renderer.js';

const byId = id => document.getElementById(id);
const dialog = byId('dialog');
const stage = document.querySelector('.stage');
const inputs = [byId('live-text'), byId('morph-target')];
const pickers = [byId('source-face'), byId('target-face')];
const axes = [...document.querySelectorAll('.axes input')];
const blend = byId('glyph-blend');
const styles = byId('styles');
const styleButton = byId('effect-button');
const echoSettings = [...styles.querySelectorAll('input')];
const mode = byId('render-mode');
const ink = byId('ink');
const paper = byId('paper');
const play = byId('play');
const faces = new Map();
let masters = [];
let effect = 'echo';
let playing = false;
let direction = 1;
let lastTime;
let imported = 0;
let collection;
let timer;

function notify(message) {
    clearTimeout(timer);
    byId('status').textContent = message;
    timer = setTimeout(() => { byId('status').textContent = ''; }, 3600);
}

function setBlend(t) {
    blend.value = t;
    const value = Math.round(blend.valueAsNumber * 100) + '%';
    byId('glyph-blend-val').value = value;
    blend.setAttribute('aria-valuetext', value);
}

function readControls(now) {
    if (playing) {
        const dt = Math.min(100, Math.max(0, now - lastTime));
        const value = blend.valueAsNumber + direction * dt / 3500;
        setBlend(value);
        if (value >= 1 || value <= 0) direction = value >= 1 ? -1 : 1;
        lastTime = now;
    }
    return {
        glyphBlend: blend.valueAsNumber, playing, time: now / 1800,
        weightX: byId('weight-x').valueAsNumber, weightY: byId('weight-y').valueAsNumber,
        tension: byId('tension').valueAsNumber, slant: Math.tan(byId('slant').valueAsNumber * Math.PI / 180),
        isBreathing: byId('breathing').checked, skeleton: byId('show-skeleton').checked,
        guides: byId('guides').checked, flaws: byId('show-flaws').checked, mode: Number(mode.value),
        effect, ink: ink.value, paper: paper.value,
        copies: byId('copies').valueAsNumber, spread: byId('spread').valueAsNumber / 100,
        angle: byId('angle').valueAsNumber * Math.PI / 180
    };
}

function updateStyle() {
    mode.parentElement.dataset.label = mode.selectedOptions[0].text;
    byId('style-icon').setAttribute('href', '#' + effect);
    for (const button of styles.querySelectorAll('button')) {
        const selected = effect === button.dataset.style;
        button.setAttribute('aria-pressed', selected);
        if (selected) styleButton.querySelector('span').textContent = button.textContent;
    }
    byId('echo-settings').hidden = effect !== 'echo';
    stage.style.setProperty('--paper', paper.value);
    const [r, g, b] = paper.value.match(/[0-9a-f]{2}/gi).map(x => parseInt(x, 16));
    stage.style.color = .2126 * r + .7152 * g + .0722 * b > 142 ? '#111111' : 'white';
    renderer.invalidate();
}

const renderer = startRenderer(readControls);
function setPlaying(enabled) {
    playing = enabled;
    lastTime = performance.now();
    if (blend.valueAsNumber === 1) direction = -1;
    if (blend.valueAsNumber === 0) direction = 1;
    play.querySelector('use').setAttribute('href', enabled ? '#pause' : '#play-icon');
    const label = enabled ? 'Pause morph' : 'Play morph';
    play.setAttribute('aria-label', label);
    play.title = label + ' (Space)';
    renderer.invalidate();
}

play.onclick = () => setPlaying(!playing);
blend.oninput = () => {
    setPlaying(false);
    setBlend(blend.value);
};
function updateAxis(axis) {
    const angle = axis.id === 'slant';
    const value = angle ? axis.value + '°' : Math.round(axis.valueAsNumber * (axis.id === 'tension' ? 100 : 1000));
    byId(axis.id + '-val').value = value;
    axis.setAttribute('aria-valuetext', value);
    renderer.invalidate();
}
function resetAxis(axis) {
    axis.value = 0;
    updateAxis(axis);
}
for (const axis of axes) {
    axis.oninput = () => updateAxis(axis);
    axis.ondblclick = () => resetAxis(axis);
}
byId('reset').onclick = () => axes.forEach(resetAxis);
for (const input of document.querySelectorAll('aside input[type=checkbox]')) input.onchange = renderer.invalidate;

mode.onchange = () => {
    if (mode.value === '3' || (mode.value !== '0' && effect === 'outline')) effect = 'solid';
    updateStyle();
};
function showStyles(show) {
    styles.hidden = !show;
    styleButton.setAttribute('aria-expanded', show);
}
styleButton.onclick = () => showStyles(styles.hidden);
for (const button of styles.querySelectorAll('button')) {
    button.onclick = () => {
        effect = button.dataset.style;
        if (effect === 'outline' || mode.value === '3') mode.value = '0';
        updateStyle();
        if (effect !== 'echo') {
            showStyles(false);
            styleButton.focus();
        }
    };
}
window.addEventListener('pointerdown', event => {
    if (!event.target.closest('.style-menu')) showStyles(false);
});
document.querySelector('.style-menu').addEventListener('focusout', event => {
    if (event.relatedTarget && !event.relatedTarget.closest('.style-menu')) showStyles(false);
});
for (const input of echoSettings) {
    input.oninput = () => {
        const unit = { spread: '%', angle: '°', copies: '' }[input.id];
        input.parentElement.querySelector('output').value = input.value + unit;
        renderer.invalidate();
    };
    input.ondblclick = () => {
        input.value = input.defaultValue;
        input.oninput();
    };
}
ink.oninput = paper.oninput = updateStyle;
byId('invert').onclick = () => {
    [ink.value, paper.value] = [paper.value, ink.value];
    updateStyle();
};

function showDialog(title, panel) {
    byId('dialog-title').textContent = title;
    byId('error').textContent = '';
    for (const id of ['about-panel', 'import-panel', 'export-panel', 'faces']) byId(id).hidden = id !== panel;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
}
byId('close').onclick = () => dialog.close();
byId('about').onclick = () => showDialog('About TypeMorph', 'about-panel');
dialog.onclick = event => {
    const box = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom)) dialog.close();
};

function download(blob, filename) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

const optionPanel = byId('type-options');
const optionsButton = byId('settings');
optionsButton.onclick = () => {
    optionPanel.hidden = !optionPanel.hidden;
    optionsButton.setAttribute('aria-expanded', !optionPanel.hidden);
};
const settingsControls = ['kerning', 'ligatures', 'tracking', 'feature'].map((key, row) => {
    const cells = optionPanel.querySelector('tbody').rows[row].cells;
    const inputs = [0, 1].map(i => {
        const control = document.createElement(key === 'feature' ? 'select' : 'input');
        const name = cells[0].textContent.toLowerCase();
        control.setAttribute('aria-label', (i ? 'Target ' : 'Source ') + name);
        if (key === 'feature') {
            control.add(new Option('Default', ''));
            for (const [tag, label] of Object.entries(featureNames)) control.add(new Option(label, tag));
        } else if (key === 'tracking') {
            control.type = 'number';
            control.min = -200;
            control.max = 500;
            control.step = 1;
        } else {
            control.type = 'checkbox';
        }
        control.onchange = () => {
            const value = key === 'tracking' ? Math.round(Math.min(500, Math.max(-200, control.valueAsNumber || 0))) :
                key === 'feature' ? control.value : control.checked;
            try {
                editMaster(i, { settings: { ...masters[i].settings, [key]: value } });
            } catch (err) {
                syncSettings();
                byId('invalid').textContent = err.message;
            }
        };
        cells[i + 1].append(control);
        return control;
    });
    return { key, inputs };
});
function syncSettings() {
    for (const { key, inputs } of settingsControls) {
        inputs.forEach((control, i) => {
            const { face, settings = {} } = masters[i];
            control.disabled = !!face.geometry;
            if (key === 'feature') {
                const tags = face.font?.tables.gsub?.features.map(f => f.tag) || [];
                for (const option of control.options) option.disabled = !!option.value && !tags.includes(option.value);
                control.value = settings.feature || '';
            } else if (key === 'tracking') control.value = settings.tracking || 0;
            else control.checked = settings[key] !== false;
        });
    }
}

// Replace both masters transactionally. An unsupported character or overly
// complex pair never corrupts the last successfully compiled outline.
function applyPair(next, compiled = preparePair(next)) {
    masters = next;
    byId('webgl-canvas').setAttribute('aria-label', masters.map(m =>
        (m.face.geometry ? '' : m.text + ' in ') + m.face.name).join(' morphing into '));
    renderer.setPair(compiled);
    byId('invalid').textContent = '';
    syncSettings();
    const guides = byId('guides');
    guides.disabled = !compiled.metrics.every(Boolean);
    if (guides.disabled) guides.checked = false;
    for (const [i, { face, text, settings = {} }] of masters.entries()) {
        const input = inputs[i];
        input.disabled = !!face.geometry;
        input.hidden = input.disabled;
        input.parentElement.querySelector(':scope > svg')?.remove();
        if (face.geometry) input.after(thumbnail(face.geometry));
        const value = text;
        if (input.value !== value) input.value = value;
        input.style.setProperty('--face', face.family || 'inherit');
        input.style.fontKerning = settings.kerning === false ? 'none' : 'normal';
        input.style.fontVariantLigatures = settings.ligatures === false ? 'none' : 'common-ligatures';
        input.style.fontFeatureSettings = settings.feature ? `"${settings.feature}"` : 'normal';
        input.style.letterSpacing = ((settings.tracking || 0) / 1000) + 'em';
        const metrics = compiled.metrics[i];
        byId('advances').cells[i + 1].textContent = metrics ? Math.round(metrics.advance) : '—';
        const advance = metrics ? Math.max(.5, (metrics.advance + (settings.tracking || 0)) / 1000) : 1;
        input.style.setProperty('--size', Math.max(10, 54 / advance) + 'px');
        input.removeAttribute('aria-invalid');
        pickers[i].querySelector('strong').textContent = face.name;
        pickers[i].querySelector('small').textContent = [face.style, settingsName(settings)].filter(Boolean).join(' · ');
    }
}

function editMaster(index, replacement) {
    const next = masters.slice();
    next[index] = { ...masters[index], ...replacement };
    applyPair(next);
    collection.detach();
    setPlaying(false);
    setBlend(index);
}

function openPicker(index) {
    const list = byId('faces');
    list.replaceChildren();
    for (const face of faces.values()) {
        const item = document.createElement('button');
        item.setAttribute('aria-pressed', face === masters[index]?.face);
        const sample = document.createElement('span');
        sample.className = 'sample';
        sample.setAttribute('aria-hidden', 'true');
        sample.style.fontFamily = face.family || 'inherit';
        if (face.geometry) sample.append(thumbnail(face.geometry));
        else sample.textContent = 'Aa';
        const label = document.createElement('span');
        label.textContent = face.name;
        const style = document.createElement('small');
        style.textContent = face.style;
        label.append(style);
        item.append(sample, label);
        item.onclick = () => {
            try {
                editMaster(index, { face, settings: {} });
                dialog.close();
            } catch (err) {
                byId('error').textContent = err.message;
                byId('error').scrollIntoView({ block: 'nearest' });
            }
        };
        list.append(item);
    }
    showDialog(index ? 'Target typeface' : 'Source typeface', 'faces');
}

inputs.forEach((input, i) => {
    pickers[i].onclick = () => openPicker(i);
    input.onfocus = () => input.select();
    input.oninput = () => {
        try {
            editMaster(i, { text: input.value });
        } catch (err) {
            input.setAttribute('aria-invalid', 'true');
            byId('invalid').textContent = err.message;
        }
    };
    input.onblur = () => {
        if (!input.hasAttribute('aria-invalid')) return;
        input.value = masters[i].text;
        input.removeAttribute('aria-invalid');
        byId('invalid').textContent = '';
    };
});
byId('swap').onclick = () => {
    applyPair([...masters].reverse());
    collection.detach();
};

function loadPreset(item, blend) {
    applyPair(item.masters, item.pair);
    setPlaying(false);
    setBlend(blend);
    axes.forEach(resetAxis);
    for (const box of document.querySelectorAll('.display input[type=checkbox]')) box.checked = false;
    ink.value = item.ink;
    paper.value = item.paper;
    mode.value = '0';
    effect = item.effect;
    echoSettings.forEach(input => input.ondblclick());
    updateStyle();
}

byId('import').onclick = () => {
    byId('destination').value = '0';
    showDialog('Import font or glyph', 'import-panel');
};
async function importFile(file) {
    if (!file || !masters.length) return;
    const destination = dialog.open && !byId('import-panel').hidden ? byId('destination').value : '0';
    try {
        const face = await readFile(file, 'import-' + (++imported));
        const next = masters.map((master, i) => {
            if (destination !== 'both' && Number(destination) !== i) return master;
            let text = master.text;
            if (!face.geometry && ![...text].every(ch => face.font.charToGlyphIndex(ch))) {
                const fallback = ['A', 'a', '0'].find(ch => face.font.charToGlyphIndex(ch));
                const code = Object.keys(face.font.tables.cmap.glyphIndexMap).find(c => Number(c) > 32);
                if (!fallback && !code) throw new Error('No supported characters found in the font.');
                text = fallback || String.fromCodePoint(Number(code));
            }
            return { face, text };
        });
        applyPair(next);
        faces.set(face.id, face);
        collection.detach();
        setPlaying(false);
        setBlend(destination === '1' ? 1 : 0);
        dialog.close();
        notify(`Loaded ${face.name}`);
    } catch (err) {
        showDialog('Import font or glyph', 'import-panel');
        byId('error').textContent = err.message;
    }
}
byId('font-file').onchange = event => {
    importFile(event.target.files[0]);
    event.target.value = '';
};
const dropZone = byId('drop-zone');
window.addEventListener('dragover', event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    if (!dialog.open) dropZone.hidden = false;
});
window.addEventListener('dragleave', event => {
    if (!event.relatedTarget) dropZone.hidden = true;
});
window.addEventListener('drop', event => {
    event.preventDefault();
    dropZone.hidden = true;
    importFile(event.dataTransfer.files[0]);
});

byId('export').onclick = () => {
    setPlaying(false);
    byId('paper-option').hidden = mode.value === '3';
    showDialog('Export specimen', 'export-panel');
};
for (const [id, format] of [['btn-export', 'glif'], ['btn-export-svg', 'svg'], ['btn-export-png', 'png']]) {
    byId(id).onclick = async () => {
        try {
            const paperEnabled = byId('include-paper').checked || mode.value === '3';
            const blob = await renderer.exportFile(format, paperEnabled);
            download(blob, `typemorph-${Math.round(blend.valueAsNumber * 100)}.${format}`);
            dialog.close();
        } catch (err) {
            byId('error').textContent = err.message;
        }
    };
}

const expand = byId('expand');
expand.onclick = () => {
    const expanded = document.body.classList.toggle('expanded');
    const label = expanded ? 'Restore controls' : 'Expand preview';
    expand.querySelector('use').setAttribute('href', expanded ? '#restore' : '#expand-icon');
    expand.setAttribute('aria-pressed', expanded);
    expand.setAttribute('aria-label', label);
    expand.title = label + ' (H)';
};
window.addEventListener('keydown', event => {
    if (document.querySelector('dialog[open]') || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
    if (event.key === 'Escape' && !styles.hidden) {
        showStyles(false);
        return styleButton.focus();
    }
    if (event.key === 'Escape' && document.body.classList.contains('expanded')) return expand.click();
    if (event.target.matches('input, select, textarea')) return;
    if (event.key.toLowerCase() === 'h') expand.click();
    if (event.code === 'Space' && !event.target.closest('button')) {
        event.preventDefault();
        play.click();
    }
});

async function initialize() {
    const controls = document.querySelectorAll('aside input, aside button, #shuffle, #browse, #shelf, #export, #import');
    controls.forEach(control => { control.disabled = true; });
    axes.forEach(updateAxis);
    updateStyle();
    const loaded = await Promise.allSettled(typefaces.map(async entry => {
        const response = await fetch(`./src/fonts/${entry.id}.woff`);
        if (!response.ok) throw new Error(entry.name);
        return loadFont(entry, await response.arrayBuffer());
    }));
    for (const result of loaded) {
        if (result.status === 'fulfilled') faces.set(result.value.id, result.value);
    }
    collection = mountLibrary(faces, {
        load: loadPreset, notify, download,
        selectBlend(value) {
            setPlaying(false);
            setBlend(value);
        }
    });
    controls.forEach(control => { control.disabled = false; });
    byId('show-flaws').disabled = mode.disabled;
    if (faces.size !== typefaces.length) notify('Some typefaces could not load.');
}

initialize().catch(err => { byId('status').textContent = err.message; });

// Keep analytics confined to the public demo.
if (location.hostname === 'eric-rolph.github.io') {
    const beacon = document.createElement('script');
    beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    beacon.dataset.cfBeacon = JSON.stringify({ token: 'cff9f5872e544bc196bd422e80367df6' });
    document.head.append(beacon);
}
