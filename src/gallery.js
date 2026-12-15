import { createEngine } from './engine.js';
import { scenes, outlineFor, rgb } from './scenes.js';
import { typefaces, loadFont, readFile, specimens } from './specimens.js';
import { platesFor } from './plates.js';
import { drawProof } from './proof.js';
import { createInstrument } from './score.js';
import { cardSVG } from './kinegram.js';
import { plotSVG } from './lathe.js';

const $ = id => document.getElementById(id);
const canvas = $('art');
const stage = $('screen');
const poster = $('poster');
const controls = $('controls');
const word = $('word');
const other = $('other');
const sound = $('sound');
const cut = $('cut');
const message = $('gpu-message');
const rail = $('experiments');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const faces = new Map();
const choices = new Map();
const selected = new Map();
const plates = $('plates');
const faceById = new Map(typefaces.map(face => [face.id, face]));
let plate;
const query = new URLSearchParams(location.search);
let scene, state, shape, engine, gl, ready = false;
let playing = !reduce.matches, request = 0, last = 0, pointerId = null, sequence = 0;
let pointer = [0, 0], hover = false;
let imported = 0, instrument, photoTicket = 0;

function setSound(enabled) {
    instrument?.dispose();
    instrument = null;
    if (enabled) {
        try { instrument = createInstrument(); }
        catch { warn('Audio is unavailable in this browser.'); }
    }
    sound.setAttribute('aria-pressed', !!instrument);
    sound.title = instrument ? 'Mute sound' : 'Enable sound';
    sound.querySelector('use').setAttribute('href', instrument ? '#audible' : '#speaker');
    sound.querySelector('span').textContent = instrument ? 'Sound on' : 'Sound off';
    sound.setAttribute('aria-label', sound.querySelector('span').textContent);
    invalidate();
}
sound.onclick = () => setSound(!instrument);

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
        const entry = faceById.get(id);
        const read = () => fetch(`./src/fonts/${id}.woff`);
        const promise = read().catch(read).then(async response => {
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
    stage.style.setProperty('--ui', light > .18 ? '#080808' : '#ffffff');
    stage.style.setProperty('--base', state.paper);
    invalidate();
}

function fail(error) {
    ready = false;
    if (instrument) setSound(false);
    sound.hidden = true;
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

// Reserve room for the controls, including on a short landscape canvas.
// The output remains a single, full-bleed render with no UI composited in.
function margin(height) {
    return Math.min(height * .19, Math.max(0, 90 - height * .055));
}

function draw(now) {
    request = 0;
    if (!ready || (wall.open && !record.classList.contains('recording'))) return;
    const dt = last ? Math.max(0, now - last) * .001 : 0;
    last = now;
    if (playing) {
        const speed = Number($('tempo').value);
        state.time += Math.min(dt, .1) * speed;
        if (scene.id === 'clock') state.clock = speed === 1 ? localTime() : state.clock + dt * speed;
    }
    const budget = scene.id === 'janus' ? 1750000 : 3600000;
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(budget / Math.max(1, canvas.clientWidth * canvas.clientHeight)));
    const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    try {
        const frame = {
            width, height, margin: margin(canvas.clientHeight) * ratio, time: state.time, clock: state.clock, pointer, hover, down: pointerId !== null,
            drag: state.drag, params: state.params, ink: rgb(state.ink), paper: rgb(state.paper), image: state.image
        };
        engine.render(frame);
        if (instrument && !document.querySelector('#gallery dialog[open]')) instrument.render(shape, frame, playing);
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
    instrument?.silence();
    if (!document.hidden) {
        if (playing && scene.id === 'clock' && $('tempo').value === '1') state.clock = localTime();
        invalidate();
    }
});
new ResizeObserver(invalidate).observe(canvas);

async function typeset(id, text, second) {
    const ticket = ++sequence;
    instrument?.silence();
    if (!text.trim() || (scene.dual && !second?.trim())) {
        $('bad-word').textContent = scene.dual ? 'Fill both text fields to preview.' : 'Enter text to preview.';
        return;
    }
    let face, next;
    try {
        face = await fetchFace(id);
        if (ticket !== sequence) return;
        next = outlineFor(scene, face, text, second);
    } catch (error) {
        if (ticket !== sequence) return;
        if (!ready) fail(error.message);
        $('bad-word').textContent = error.message;
        cut.value = state.font;
        return;
    }
    if (!engine) {
        shape = next;
        return fail('WebGL 2 is unavailable.');
    }
    try {
        engine.setScene(scene, next);
    } catch (error) {
        console.error(error);
        return fail('This effect could not start.');
    }
    state.font = id;
    state.text = text;
    state.other = second;
    credit(face);
    shape = next;
    cut.value = id;
    $('bad-word').textContent = '';
    canvas.setAttribute('aria-label', scene.title + ' · ' + sample(scene, state) + ' in ' + face.name);
    message.hidden = true;
    $('transport').hidden = $('output').hidden = $('hint').parentElement.hidden = false;
    $('customize').disabled = $('open-atlas').disabled = false;
    canvas.hidden = false;
    sound.hidden = scene.id !== 'score';
    ready = true;
    invalidate();
}

function localTime() {
    const t = new Date();
    return 3600 * t.getHours() + 60 * t.getMinutes() + t.getSeconds() + .001 * t.getMilliseconds();
}

function credit(face) {
    $('plate-face').textContent = face.name + ' ' + face.style;
}

function sample(item, preset) {
    if (item.id === 'clock') return 'Time';
    return item.dual ? preset.text + ' / ' + preset.other : preset.text;
}

// Skip identical sources on a plate switch. A transient network failure
// gets one retry, including for static previews on non-WebGL devices.
function preview(image, url) {
    if (image.getAttribute('src') === url && image.naturalWidth) return;
    image.onerror = () => {
        image.onerror = null;
        image.src = url;
    };
    image.src = url;
}

function showPlates(item, variations) {
    // Reuse the four buttons so switching plates keeps keyboard focus.
    for (const [i, preset] of variations.entries()) {
        let button = plates.children[i];
        if (!button) {
            button = document.createElement('button');
            const image = document.createElement('img');
            image.alt = '';
            button.append(image);
            plates.append(button);
        }
        const face = faceById.get(preset.font);
        button.title = sample(item, preset) + ' · ' + face.name + ' ' + face.style;
        button.setAttribute('aria-label', `Variation ${i + 1} of ${variations.length}, ${button.title}`);
        button.setAttribute('aria-pressed', preset === plate);
        preview(button.firstChild, preset.poster);
        button.onclick = () => openScene(item, preset.id);
    }
}

function openScene(item, plateId = selected.get(item.id)) {
    photoTicket++;
    if (instrument) {
        if (item.id === 'score') instrument.silence();
        else setSound(false);
    }
    if (pointerId !== null && canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
    pointerId = null;
    pointer = [0, 0];
    hover = false;
    stage.classList.remove('touched');
    scene = item;
    const variations = platesFor(item);
    plate = variations.find(p => p.id === plateId) ?? variations[0];
    selected.set(item.id, plate.id);
    if (!choices.has(plate.id)) {
        choices.set(plate.id, {
            text: plate.text, other: plate.other, font: plate.font, paper: plate.paper, ink: plate.ink,
            time: 0, drag: [0, 0], params: [...plate.params]
        });
    }
    state = choices.get(plate.id);
    showPlates(item, variations);
    credit(faceById.get(state.font));
    state.clock = localTime();
    shape = null;
    ready = false;
    last = 0;
    stage.dataset.scene = item.id;
    preview(poster, plate.poster);
    poster.alt = item.title + ' · ' + sample(item, plate) + ' in ' + faceById.get(plate.font).name;
    message.hidden = true;
    poster.hidden = false;
    canvas.hidden = true;
    $('scene-title').textContent = scene.title;
    $('hint').textContent = scene.hint;
    $('word-label').hidden = scene.id === 'clock';
    $('other-label').hidden = !scene.dual;
    $('print-tools').hidden = scene.id !== 'kinegram';
    $('pen-tools').hidden = scene.id !== 'lathe';
    $('photo-tools').hidden = scene.id !== 'mosaic';
    sound.hidden = true;
    other.value = state.other ?? '';
    word.maxLength = scene.maxLength ?? 12;
    if (scene.id === 'mosaic') showPhoto();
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
        input.ondblclick = () => { input.value = plate.params[i]; input.oninput(); };
        input.oninput();
        label.append(spec.label, output, input);
        $('params').append(label);
    }
    for (const button of rail.children) button.setAttribute('aria-pressed', button.dataset.id === item.id);
    const current = rail.children[scenes.indexOf(item)];
    preview(current.firstChild, plate.poster);
    revealScene();
    const url = new URL(location.href);
    url.searchParams.set('demo', scene.id);
    if (plate === variations[0]) url.searchParams.delete('plate');
    else url.searchParams.set('plate', plate.id);
    history.replaceState(null, '', url);
    typeset(state.font, state.text, state.other);
}

// Keep the current spread still as the user tries adjacent experiments.
function updateArrows() {
    $('backward').disabled = rail.scrollLeft < 2;
    $('forward').disabled = rail.scrollWidth - rail.clientWidth - rail.scrollLeft < 2;
}
function revealScene() {
    const current = rail.children[scenes.indexOf(scene)];
    if (!current || !rail.clientWidth) return;
    const left = current.offsetLeft - rail.offsetLeft - 6;
    const right = left + current.offsetWidth + 12;
    if (left < rail.scrollLeft - 1) rail.scrollLeft = left;
    if (right > rail.scrollLeft + rail.clientWidth + 1) rail.scrollLeft = right - rail.clientWidth;
    updateArrows();
}
function pageRail(direction) {
    const step = rail.children[1].offsetLeft - rail.children[0].offsetLeft;
    const count = Number(getComputedStyle(rail).getPropertyValue('--visible'));
    rail.scrollBy({ left: direction * step * count, behavior: reduce.matches ? 'instant' : 'smooth' });
}
$('forward').onclick = () => pageRail(1);
$('backward').onclick = () => pageRail(-1);
rail.onscroll = updateArrows;
new ResizeObserver(revealScene).observe(rail);

for (const item of scenes) {
    const button = document.createElement('button');
    const img = document.createElement('img');
    preview(img, `./src/previews/${item.id}.webp`);
    img.alt = '';
    button.dataset.id = item.id;
    button.append(img, item.title);
    button.onclick = () => openScene(item);
    rail.append(button);
}

const wall = $('print-wall');
function printWall() {
    const grid = $('prints');
    const entries = scenes.flatMap(item => platesFor(item).map(preset => ({
        item, preset, face: faceById.get(preset.font)
    })));
    const byFace = $('sort-prints').value === 'type';
    if (byFace) entries.sort((a, b) => a.face.name.localeCompare(b.face.name) || a.face.style.localeCompare(b.face.style));
    grid.replaceChildren();
    let section;
    for (const { item, preset, face } of entries) {
        if (!byFace && section !== item) {
            section = item;
            const heading = document.createElement('h3');
            heading.textContent = item.title;
            grid.append(heading);
        }
        const button = document.createElement('button');
        const image = document.createElement('img');
        const label = document.createElement('span');
        const sub = document.createElement('small');
        image.alt = sample(item, preset);
        image.style.background = preset.paper;
        preview(image, preset.poster);
        label.textContent = face.name;
        sub.textContent = byFace ? face.style + ' · ' + item.title : face.style;
        if (plate.id === preset.id) button.setAttribute('aria-current', 'true');
        button.append(image, label, sub);
        button.onclick = () => {
            wall.close();
            openScene(item, preset.id);
        };
        grid.append(button);
    }
    wall.scrollTop = 0;
}
$('all-plates').onclick = () => {
    printWall();
    wall.showModal();
    const url = new URL(location.href);
    url.searchParams.set('view', 'prints');
    history.replaceState(null, '', url);
};
wall.addEventListener('close', () => {
    last = 0;
    invalidate();
    const url = new URL(location.href);
    url.searchParams.delete('view');
    history.replaceState(null, '', url);
});
$('sort-prints').onchange = printWall;

function toggleMotion(play) {
    playing = play;
    if (!play) instrument?.silence();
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
    const unit = b.height - 2 * margin(b.height);
    return [(e.clientX - b.left - b.width / 2) / unit, (b.height / 2 - e.clientY + b.top) / unit];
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
        if (scene.id === 'score') state.drag[1] = Math.max(-.75, Math.min(.75, state.drag[1]));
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
    const name = 'gpu-font-' + scene.id + '-' + plate.id + '.png';
    canvas.toBlob(blob => download(blob, name));
};
// Capture only the artwork, plus the harp mix if already enabled.
// Clone its track so ending the video won't mute the instrument.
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
        const name = 'gpu-font-' + scene.id + '-' + plate.id + (mimeType.includes('mp4') ? '.mp4' : '.webm');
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
            const audio = instrument?.stream?.getAudioTracks()[0];
            if (audio) stream.addTrack(audio.clone());
            const format = audio ? mimeType.split(';')[0] : mimeType;
            recorder = new MediaRecorder(stream, { mimeType: format, videoBitsPerSecond: 12000000 });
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
    choices.delete(plate.id);
    $('tempo').value = '1';
    openScene(scene);
};
function updateText() {
    typeset(cut.value, scene.id === 'clock' ? scene.text : word.value, scene.dual ? other.value : undefined);
}
word.oninput = other.oninput = updateText;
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
        faceById.set(face.id, face);
        if (scene === editing) {
            cut.value = face.id;
            updateText();
        }
    } catch (error) { $('bad-word').textContent = error.message; }
};
const photoHint = $('photo-name').textContent;
function showPhoto() {
    $('clear-photo').hidden = !state.image;
    $('photo-name').textContent = state.imageName || photoHint;
    invalidate();
}
function setTilt(value) {
    const tilt = $('params').querySelectorAll('input')[2];
    tilt.value = value;
    tilt.oninput();
}
$('choose-photo').onclick = () => $('photo-file').click();
$('clear-photo').onclick = () => {
    photoTicket++;
    state.image = state.imageName = null;
    setTilt(state.oldTilt ?? plate.params[2]);
    showPhoto();
};
$('photo-file').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';
    const ticket = ++photoTicket;
    let bitmap;
    try {
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error();
        bitmap = await createImageBitmap(file);
        if (ticket !== photoTicket) return;
        // Keep a bounded, local source for context restoration and plate changes.
        const image = document.createElement('canvas');
        const scale = Math.min(1, 1536 / Math.max(bitmap.width, bitmap.height));
        image.width = Math.max(1, Math.round(bitmap.width * scale));
        image.height = Math.max(1, Math.round(bitmap.height * scale));
        image.getContext('2d').drawImage(bitmap, 0, 0, image.width, image.height);
        if (!state.image) state.oldTilt = state.params[2];
        state.image = image;
        state.imageName = file.name;
        setTilt(0);
        showPhoto();
    } catch {
        if (ticket === photoTicket) $('photo-name').textContent = 'Could not read this photo. Try a PNG, JPEG or WebP.';
    } finally { bitmap?.close(); }
};

for (const id of ['card', 'mask', 'plot']) {
    $(id).onclick = () => {
        if (!ready || !shape || $('bad-word').textContent) return warn('Check the text before saving.');
        const svg = id === 'plot' ? plotSVG(shape, state) : cardSVG(shape, state, id === 'mask');
        download(new Blob([svg], { type: 'image/svg+xml' }), `gpu-font-${plate.id}-${id}.svg`);
    };
}

$('color1').oninput = e => { state.ink = e.target.value; colors(); };
$('color2').oninput = e => { state.paper = e.target.value; colors(); };
$('reverse').onclick = () => {
    [state.ink, state.paper] = [state.paper, state.ink];
    $('color1').value = state.ink;
    $('color2').value = state.paper;
    colors();
};

$('proof-lines').onclick = () => {
    const button = $('proof-lines');
    const active = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', active);
    button.textContent = active ? 'Hide points' : 'Show points';
};
$('byline').onclick = $('explain').onclick = () => {
    $('explainer-title').textContent = scene.title;
    $('what').textContent = scene.what;
    $('how').textContent = scene.how;
    const face = faceById.get(state.font);
    $('current-cut').textContent = face.name + ' ' + face.style;
    $('designer').textContent = face.designer || 'Imported font';
    const original = state.font === plate.font && state.text === plate.text && state.other === plate.other && !state.image;
    $('observation').textContent = original ? plate.note : '';
    $('related').hidden = !original;
    $('related').href = '?view=type&proof=overprint#' + plate.study;
    $('related').textContent = 'Overprint · ' + specimens.find(item => item.id === plate.study).title + ' ↗';
    const drawing = $('proof-drawing');
    $('plain-proof').hidden = !shape;
    if (shape) {
        drawing.setAttribute('aria-label', sample(scene, state) + ' in ' + face.name);
        drawProof(drawing, shape);
        $('plain-proof').style.backgroundColor = state.paper;
        $('plain-proof').style.color = stage.style.getPropertyValue('--ui');
    }
    $('curve-count').textContent = shape ? shape.curves.length + (shape.other?.curves.length ?? 0) : '—';
    $('frame-size').textContent = ready ? `${canvas.width} × ${canvas.height}` : 'Still preview';
    const revision = location.hostname === 'eric-rolph.github.io' ? 'HEAD' : 'codex/type-instruments';
    $('source-file').href = `https://github.com/eric-rolph/gpu-shape-morphing/blob/${revision}/src/${scene.file}.js`;
    $('explanation').showModal();
};
for (const dialog of document.querySelectorAll('#gallery dialog')) {
    new MutationObserver(() => {
        if (dialog.open) instrument?.silence();
        else invalidate();
    }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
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
    if (['ArrowUp','ArrowDown'].includes(e.key)) {
        e.preventDefault();
        const variations = platesFor(scene);
        const i = variations.findIndex(p => p.id === plate.id);
        const next = (i + (e.key === 'ArrowUp' ? -1 : 1) + variations.length) % variations.length;
        openScene(scene, variations[next].id);
        if (plates.contains(e.target)) plates.children[next].focus({ preventScroll: true });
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
openScene(scenes.find(item => item.id === query.get('demo')) || scenes[0], query.get('plate'));
if (query.get('view') === 'prints') $('all-plates').click();
