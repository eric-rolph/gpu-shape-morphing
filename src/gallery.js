import { createEngine } from './engine.js';
import { scenes, outlineFor, rgb } from './scenes.js';
import { typefaces, loadFont, readFile } from './specimens.js';

const $ = id => document.getElementById(id);
const canvas = $('art');
const stage = $('screen');
const poster = $('poster');
const controls = $('controls');
const word = $('word');
const cut = $('cut');
const message = $('gpu-message');
const rail = $('experiments');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const faces = new Map();
const choices = new Map();
const query = new URLSearchParams(location.search);
let scene, state, shape, engine, gl, ready = false;
let playing = !reduce.matches, request = 0, last = 0, pointerId = null, sequence = 0;
let pointer = [0, 0], hover = false;
let imported = 0;

function download(blob, name) {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 15000);
}

function addFace(entry) {
    for (const picker of [cut, $('atlas-cut')]) picker.add(new Option(entry.name + ' · ' + entry.style, entry.id));
}
for (const entry of typefaces) addFace(entry);

async function fetchFace(id) {
    if (!faces.has(id)) {
        const entry = typefaces.find(item => item.id === id);
        const promise = fetch(`./src/fonts/${id}.woff`).then(async response => {
            if (!response.ok) throw new Error('Could not load ' + entry.name + '.');
            return loadFont(entry, await response.arrayBuffer());
        });
        faces.set(id, promise);
        promise.catch(() => faces.delete(id));
    }
    return faces.get(id);
}

function colors() {
    const values = rgb(state.paper);
    const light = values.reduce((value, c, i) => value + [.2126, .7152, .0722][i] *
        (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4), 0);
    stage.style.setProperty('--ui', light > .18 ? '#141412' : '#ffffff');
    stage.style.setProperty('--base', state.paper);
    invalidate();
}

function fail(error) {
    ready = false;
    canvas.hidden = true;
    poster.hidden = false;
    message.hidden = false;
    message.replaceChildren(error + ' Showing a still. ');
    const editor = document.createElement('a');
    editor.textContent = 'Open TypeMorph';
    editor.href = '?view=type';
    message.append(editor);
    $('transport').hidden = $('output').hidden = $('hint').parentElement.hidden = true;
    if (!engine) {
        controls.hidden = true;
        $('customize').setAttribute('aria-expanded', 'false');
    }
    $('customize').disabled = !engine;
    $('open-atlas').disabled = !engine;
}

function invalidate() {
    if (!request && ready && !document.hidden) request = requestAnimationFrame(draw);
}

function draw(now) {
    request = 0;
    if (!ready) return;
    const dt = last ? Math.max(0, now - last) * .001 : 0;
    last = now;
    if (playing) {
        const speed = Number($('tempo').value);
        state.time += Math.min(dt, .1) * speed;
        if (scene.id === 'clock') state.clock = speed === 1 ? localTime() : state.clock + dt * speed;
    }
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(3600000 / Math.max(1, canvas.clientWidth * canvas.clientHeight)));
    const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    try {
        engine.render({
            width, height, time: state.time, clock: state.clock, pointer, hover, down: pointerId !== null,
            drag: state.drag, params: state.params, ink: rgb(state.ink), paper: rgb(state.paper)
        });
        poster.hidden = true;
    } catch (error) {
        console.error(error);
        return fail('Rendering failed.');
    }
    if (playing) invalidate();
}

function initializeEngine() {
    gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });
    if (gl) {
        try { engine = createEngine(gl); }
        catch (error) { console.error(error); }
    }
}
initializeEngine();
canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    engine = null;
    fail('WebGL was interrupted.');
});
canvas.addEventListener('webglcontextrestored', () => {
    initializeEngine();
    openScene(scene);
});
document.addEventListener('visibilitychange', () => {
    last = 0;
    if (!document.hidden) {
        if (playing && scene.id === 'clock' && $('tempo').value === '1') state.clock = localTime();
        invalidate();
    }
});
new ResizeObserver(invalidate).observe(canvas);

async function typeset(id, text) {
    const ticket = ++sequence;
    if (!text.trim()) {
        $('bad-word').textContent = 'Enter text to preview.';
        return;
    }
    let face, next;
    try {
        face = await fetchFace(id);
        if (ticket !== sequence) return;
        next = outlineFor(scene, face, text);
    } catch (error) {
        if (ticket !== sequence) return;
        if (!ready) fail(error.message);
        $('bad-word').textContent = error.message;
        cut.value = state.font;
        return;
    }
    if (!engine) return fail('WebGL 2 is unavailable.');
    try {
        engine.setScene(scene, next);
    } catch (error) {
        console.error(error);
        return fail('This effect could not start.');
    }
    state.font = id;
    state.text = text;
    shape = next;
    cut.value = id;
    $('bad-word').textContent = '';
    canvas.setAttribute('aria-label', scene.title + ' · ' + (scene.id === 'clock' ? 'Time' : text) + ' in ' + face.name);
    message.hidden = true;
    $('transport').hidden = $('output').hidden = $('hint').parentElement.hidden = false;
    $('customize').disabled = $('open-atlas').disabled = false;
    canvas.hidden = false;
    ready = true;
    invalidate();
}

function localTime() {
    const t = new Date();
    return 3600 * t.getHours() + 60 * t.getMinutes() + t.getSeconds() + .001 * t.getMilliseconds();
}

function openScene(item) {
    if (pointerId !== null && canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
    pointerId = null;
    pointer = [0, 0];
    hover = false;
    stage.classList.remove('touched');
    scene = item;
    if (!choices.has(item.id)) {
        choices.set(item.id, {
            text: item.text, font: item.font, paper: item.paper, ink: item.ink,
            time: 0, drag: [0, 0], params: item.controls.map(c => c.value)
        });
    }
    state = choices.get(item.id);
    state.clock = localTime();
    shape = null;
    ready = false;
    last = 0;
    stage.dataset.scene = item.id;
    poster.src = `./src/previews/${item.id}.webp`;
    poster.alt = item.title;
    poster.hidden = false;
    canvas.hidden = true;
    $('scene-title').textContent = scene.title;
    $('hint').textContent = scene.hint;
    $('word-label').hidden = scene.id === 'clock';
    word.value = scene.id === 'clock' ? '' : state.text;
    cut.value = state.font;
    $('color1').value = state.ink;
    $('color2').value = state.paper;
    colors();
    $('params').replaceChildren();
    for (const [i, spec] of scene.controls.entries()) {
        const label = document.createElement('label');
        const input = document.createElement('input');
        const output = document.createElement('output');
        input.type = 'range';
        for (const key of ['min', 'max', 'step']) input[key] = spec[key];
        input.value = state.params[i];
        input.setAttribute('aria-label', spec.label);
        input.oninput = () => {
            state.params[i] = input.valueAsNumber;
            output.value = input.value + (spec.unit || '');
            input.setAttribute('aria-valuetext', output.value);
            invalidate();
        };
        input.ondblclick = () => { input.value = spec.value; input.oninput(); };
        input.oninput();
        label.append(spec.label, output, input);
        $('params').append(label);
    }
    for (const button of rail.children) button.setAttribute('aria-pressed', button.dataset.id === item.id);
    const current = rail.children[scenes.indexOf(item)];
    rail.scrollLeft = current.offsetLeft - rail.offsetLeft - (rail.clientWidth - current.offsetWidth) / 2;
    const url = new URL(location.href);
    url.searchParams.set('demo', scene.id);
    history.replaceState(null, '', url);
    typeset(state.font, state.text);
}

for (const item of scenes) {
    const button = document.createElement('button');
    const img = document.createElement('img');
    img.src = `./src/previews/${item.id}.webp`;
    img.alt = '';
    button.dataset.id = item.id;
    button.append(img, item.title);
    button.onclick = () => openScene(item);
    rail.append(button);
}

function toggleMotion(play) {
    playing = play;
    last = 0;
    const name = play ? 'Pause' : 'Play';
    $('motion').setAttribute('aria-label', name);
    $('motion').title = name + ' (Space)';
    $('motion').querySelector('use').setAttribute('href', play ? '#pause' : '#play-icon');
    invalidate();
}
$('motion').onclick = () => toggleMotion(!playing);
reduce.addEventListener('change', event => { if (event.matches) toggleMotion(false); });
$('tempo').onchange = () => {
    if (scene.id === 'clock' && $('tempo').value === '1') state.clock = localTime();
    invalidate();
};

let previous;
function point(e) {
    const b = canvas.getBoundingClientRect();
    return [(e.clientX - b.left - b.width / 2) / b.height, .5 - (e.clientY - b.top) / b.height];
}
canvas.onpointerdown = e => {
    if (e.button !== 0 || pointerId !== null) return;
    pointerId = e.pointerId;
    hover = true;
    stage.classList.add('touched');
    canvas.setPointerCapture(pointerId);
    previous = pointer = point(e);
    invalidate();
};
canvas.onpointermove = e => {
    if (pointerId !== null && pointerId !== e.pointerId) return;
    pointer = point(e);
    hover = true;
    if (pointerId !== null) {
        pointer.forEach((v, i) => { state.drag[i] += v - previous[i]; });
        if (scene.id === 'orbit') state.drag[1] = Math.max(-.43, Math.min(.65, state.drag[1]));
        previous = pointer;
    }
    invalidate();
};
canvas.onpointerleave = () => {
    hover = false;
    if (playing && scene.id !== 'lens') pointer = [0, 0];
    if (!playing && scene.id === 'lens') hover = true;
    invalidate();
};
canvas.onlostpointercapture = e => {
    if (pointerId === e.pointerId) {
        pointerId = null;
        invalidate();
    }
};
$('focus').onclick = () => {
    const focus = $('focus');
    const expanded = focus.getAttribute('aria-pressed') !== 'true';
    const name = expanded ? 'Restore gallery' : 'Expand preview';
    focus.setAttribute('aria-pressed', expanded);
    focus.setAttribute('aria-label', name);
    focus.title = name + ' (H)';
    focus.querySelector('use').setAttribute('href', expanded ? '#restore' : '#expand-icon');
};
$('capture').onclick = () => {
    if (!ready) return;
    const name = 'gpu-font-' + scene.id + '.png';
    canvas.toBlob(blob => download(blob, name));
};
// Record the drawing surface only. Controls, browser chrome and audio
// stay out of the stream. Clicking again saves early.
const record = $('record');
if (canvas.captureStream && window.MediaRecorder) {
    const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/mp4'].find(
        format => MediaRecorder.isTypeSupported(format));
    if (mimeType) record.hidden = false;
    let recorder;
    record.onclick = () => {
        if (recorder) {
            if (recorder.state === 'recording') recorder.stop();
            return;
        }
        if (!ready) return;
        const name = 'gpu-font-' + scene.id + (mimeType.includes('mp4') ? '.mp4' : '.webm');
        const chunks = [];
        let stream, progress, timer;
        const resume = playing;
        const label = record.title;
        const finish = () => {
            clearTimeout(timer);
            clearInterval(progress);
            recorder = null;
            stream?.getTracks().forEach(track => track.stop());
            record.title = label;
            record.setAttribute('aria-label', label);
            record.classList.remove('recording');
            record.querySelector('use').setAttribute('href', '#video-icon');
            record.querySelector('span').textContent = '';
            if (!resume) toggleMotion(false);
        };
        try {
            stream = canvas.captureStream(30);
            recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 12000000 });
            recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
            recorder.onstop = () => {
                finish();
                if (chunks.length) download(new Blob(chunks, { type: mimeType }), name);
                else warn('No frames recorded. Try a longer recording.');
            };
            recorder.onerror = () => warn('Recording interrupted. Try a smaller window.');
            recorder.start();
            const start = performance.now();
            record.title = 'Stop and download video';
            record.setAttribute('aria-label', record.title);
            record.classList.add('recording');
            record.querySelector('use').setAttribute('href', '#stop-icon');
            const countdown = () => {
                record.querySelector('span').textContent = Math.max(0, 12 - Math.floor((performance.now() - start) / 1000)) + 's';
            };
            countdown();
            progress = setInterval(countdown, 250);
            timer = setTimeout(() => { if (recorder?.state === 'recording') recorder.stop(); }, 12000);
            toggleMotion(true);
        } catch {
            finish();
            warn('Recording is unavailable in this browser.');
        }
    };
}
function warn(text) {
    $('status').textContent = text;
    setTimeout(() => { $('status').textContent = ''; }, 4000);
}

$('customize').onclick = () => {
    controls.hidden = !controls.hidden;
    $('customize').setAttribute('aria-expanded', !controls.hidden);
    if (!controls.hidden) {
        controls.scrollTop = 0;
        $('shut').focus({ preventScroll: true });
    }
};
$('shut').onclick = () => {
    $('customize').click();
    $('customize').focus();
};
$('restore-scene').onclick = () => {
    choices.delete(scene.id);
    $('tempo').value = '1';
    openScene(scene);
};
function updateText() {
    typeset(cut.value, scene.id === 'clock' ? scene.text : word.value);
}
word.oninput = updateText;
cut.onchange = updateText;
$('local-font').onclick = () => $('local-file').click();
$('local-file').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';
    const editing = scene;
    try {
        const face = await readFile(file, 'local-' + ++imported);
        if (!face.font) throw new Error('Choose a TTF, OTF or WOFF font.');
        addFace(face);
        faces.set(face.id, face);
        if (scene === editing) {
            cut.value = face.id;
            updateText();
        }
    } catch (error) { $('bad-word').textContent = error.message; }
};
$('color1').oninput = e => { state.ink = e.target.value; colors(); };
$('color2').oninput = e => { state.paper = e.target.value; colors(); };
$('reverse').onclick = () => {
    [state.ink, state.paper] = [state.paper, state.ink];
    $('color1').value = state.ink;
    $('color2').value = state.paper;
    colors();
};

$('explain').onclick = () => {
    $('explainer-title').textContent = scene.title;
    $('what').textContent = scene.what;
    $('how').textContent = scene.how;
    $('current-cut').textContent = [...cut.options].find(option => option.value === state.font)?.text;
    $('curve-count').textContent = shape?.curves.length ?? '—';
    $('frame-size').textContent = ready ? `${canvas.width} × ${canvas.height}` : 'Still preview';
    const revision = location.hostname === 'eric-rolph.github.io' ? 'HEAD' : 'codex/type-specimens';
    $('source-file').href = `https://github.com/eric-rolph/gpu-shape-morphing/blob/${revision}/src/${scene.file}.js`;
    $('explanation').showModal();
};
for (const dialog of document.querySelectorAll('#gallery dialog')) {
    dialog.querySelector('.dismiss').onclick = () => dialog.close();
    dialog.onclick = e => {
        const r = dialog.getBoundingClientRect();
        if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right ||
            e.clientY < r.top || e.clientY > r.bottom)) dialog.close();
    };
}
window.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') {
        if (!controls.hidden) $('shut').click();
        else if ($('focus').getAttribute('aria-pressed') === 'true') $('focus').click();
        return;
    }
    if (e.target.matches('input,select,textarea')) return;
    if (e.key.toLowerCase() === 'h') $('focus').click();
    if (e.code === 'Space' && !e.target.closest('button,a')) {
        e.preventDefault();
        $('motion').click();
    }
    if (['ArrowRight','ArrowLeft'].includes(e.key)) {
        e.preventDefault();
        const direction = e.key === 'ArrowLeft' ? -1 : 1;
        const index = (scenes.indexOf(scene) + direction + scenes.length) % scenes.length;
        openScene(scenes[index]);
        if (rail.contains(e.target)) rail.children[index].focus({ preventScroll: true });
    }
});

let atlas;
function clearAtlas() {
    atlas = null;
    $('texture').disabled = $('metrics').disabled = true;
    $('sheet-status').textContent = '';
    $('sheet').replaceChildren();
}
for (const input of [$('atlas-cut'), $('cell-size'), $('charset')]) input.oninput = clearAtlas;
$('open-atlas').onclick = () => {
    if (!atlas && !$('pack').disabled) $('atlas-cut').value = state.font;
    $('atlas').showModal();
};
$('pack').onclick = async () => {
    clearAtlas();
    $('sheet-status').textContent = 'Building the texture…';
    const id = $('atlas-cut').value;
    const text = $('charset').value;
    const size = Number($('cell-size').value);
    const inputs = [$('pack'), $('atlas-cut'), $('cell-size'), $('charset')];
    inputs.forEach(input => { input.disabled = true; });
    try {
        const { buildAtlas } = await import('./atlas.js');
        const face = await fetchFace(id);
        atlas = await buildAtlas(face, text, size);
        const { canvas, metadata } = atlas;
        $('sheet').append(canvas);
        const missing = metadata.missing.length ? ' · Missing ' + metadata.missing.join(' ') : '';
        $('sheet-status').textContent = `${metadata.glyphs.length} glyphs · ${canvas.width} × ${canvas.height} px` + missing;
        $('texture').disabled = $('metrics').disabled = false;
    } catch (err) { $('sheet-status').textContent = err.message; }
    finally { inputs.forEach(input => { input.disabled = false; }); }
};
$('texture').onclick = () => atlas.canvas.toBlob(blob => download(blob, 'sdf-atlas.png'));
$('metrics').onclick = () => download(new Blob([JSON.stringify(atlas.metadata, null, 2)],
    { type: 'application/json' }), 'sdf-atlas.json');

toggleMotion(playing);
openScene(scenes.find(item => item.id === query.get('demo')) || scenes[0]);
