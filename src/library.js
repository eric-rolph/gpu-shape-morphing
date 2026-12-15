import { measure, preparePair, framePair } from './specimens.js';
import { specimens, specimenMasters, featureNames } from './collection.js';
import { glyphPath } from './glyph-io.js';
import { applyMorphFrame } from './morph.js';

const byId = name => document.getElementById(name);
const el = (tag, text = '') => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
};
const SVG = 'http://www.w3.org/2000/svg';
const storageKey = 'typemorph.saved';
const all = 'All specimens';
const saved = 'Saved';

function bounds(a, b) {
    const source = measure(a), target = measure(b);
    return { width: Math.max(source.width, target.width), height: Math.max(source.height, target.height) };
}

export function thumbnail({ points, curves }, size = measure(points)) {
    const svg = document.createElementNS(SVG, 'svg');
    const { width, height } = size;
    svg.setAttribute('viewBox', `${-width / 2} ${-height / 2} ${width} ${height}`);
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', glyphPath(points, curves));
    path.setAttribute('transform', 'scale(1 -1)');
    svg.append(path);
    return svg;
}

function drawFrame(pair, t) {
    pair = framePair(pair, t);
    const points = applyMorphFrame({
        basePoints: pair.points, targetPoints: pair.targetPoints, curves: pair.curves, params: { glyphBlend: t }
    });
    return { points, curves: pair.curves };
}

export function settingsName(settings = {}) {
    return [
        settings.kerning === false ? 'Kern off' : settings.kerning ? 'Kern on' : '',
        settings.ligatures === false ? 'Liga off' : settings.ligatures ? 'Liga on' : '',
        settings.tracking != null ? `Track ${settings.tracking}` : '',
        settings.feature === '' ? 'Default' : featureNames[settings.feature]
    ].filter(Boolean).join(' · ');
}

function pairCaption([a, b]) {
    if (a.face === b.face) {
        if (a.text !== b.text) return `${a.face.name} · ${a.text} → ${b.text}`;
        return `${a.face.name} · ${settingsName(a.settings)} → ${settingsName(b.settings)}`;
    }
    if (a.face.name === b.face.name) return `${a.face.name} · ${a.face.style} → ${b.face.style}`;
    return `${a.face.name} → ${b.face.name}`;
}

function cardColor(node, item) {
    node.style.backgroundColor = item.paper;
    node.style.color = item.ink;
}

function savedItems() {
    try {
        return new Set(JSON.parse(localStorage.getItem(storageKey) || '[]'));
    } catch {
        return new Set();
    }
}

function searchTerms(item) {
    const codes = [...item.source.text, ...item.target.text].map(char =>
        'U+' + char.codePointAt(0).toString(16).padStart(4, '0'));
    return [item.title, item.note, item.category, item.source.text, item.target.text, ...codes,
        ...item.masters.flatMap(({ face, settings }) =>
            [face.name, face.style, face.designer, settingsName(settings), settings.feature])].join(' ').toLowerCase();
}

function matches(item, query) {
    const text = [item.source.text, item.target.text];
    if (query.length === 1) return text.some(value => value.includes(query));
    return query.toLowerCase().split(/\s+/).every(word => item.terms.includes(word));
}

// Both the five-step view and its vector download use the same paths. Use
// a common scale across all five columns so changes in the side spacing show.
function proofSheet(item, choose) {
    const steps = byId('proof').querySelector('.steps');
    steps.replaceChildren();
    cardColor(steps, item);
    const sheet = document.createElementNS(SVG, 'svg');
    sheet.setAttribute('viewBox', '0 0 1600 600');
    sheet.setAttribute('width', 1600);
    sheet.setAttribute('height', 600);
    const add = (name, attrs, text) => {
        const node = document.createElementNS(SVG, name);
        for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
        if (text) node.textContent = text;
        sheet.append(node);
    };
    const attrs = { 'font-family': 'sans-serif', fill: item.ink };
    add('title', {}, item.title + ' · ' + item.caption);
    add('rect', { width: 1600, height: 600, fill: item.paper });
    add('text', { ...attrs, x: 40, y: 55, 'font-size': 32 }, item.title);
    add('text', { ...attrs, x: 1560, y: 55, 'font-size': 22, 'text-anchor': 'end' }, item.caption);
    const scale = Math.min(270 / item.size.width, 245 / item.size.height);
    for (const percent of [0, 25, 50, 75, 100]) {
        const frame = drawFrame(item.pair, percent / 100);
        const button = el('button');
        const svg = thumbnail(frame, item.size);
        button.append(svg, el('span', percent + '%'));
        button.title = 'Set morph to ' + percent + '%';
        button.onclick = () => choose(percent / 100);
        steps.append(button);
        const x = 160 + percent * 12.8;
        add('path', {
            d: svg.firstElementChild.getAttribute('d'),
            fill: item.ink, transform: `translate(${x} 226) scale(${scale} ${-scale})`
        });
        add('text', { ...attrs, x, y: 413, 'text-anchor': 'middle', 'font-size': 22 }, percent + '%');
    }
    add('line', { x1: 40, y1: 447, x2: 1560, y2: 447, stroke: item.ink, opacity: .4 });
    add('text', { ...attrs, x: 40, y: 485, 'font-size': 20 }, item.note);
    for (const [i, { face, settings }] of item.masters.entries()) {
        const column = { ...attrs, x: i ? 1560 : 40, 'text-anchor': i ? 'end' : 'start' };
        const label = [face.name, face.style, settingsName(settings)].filter(Boolean).join(' · ');
        add('text', { ...column, y: 537, 'font-size': 22, 'font-weight': 600 }, label);
        add('text', { ...column, y: 565, 'font-size': 18 }, face.designer);
    }
    return sheet;
}

export function mountLibrary(faces, { load, selectBlend, notify, download }) {
    const library = byId('library');
    const proof = byId('proof');
    const grid = byId('catalog-grid');
    const shelf = byId('shelf');
    const list = byId('specimens');
    const filter = byId('mobile-filter');
    const search = byId('search');
    const scrub = byId('scrubber');
    const bookmarks = savedItems();
    let active, visibleShelf = [];
    const items = [];
    for (const record of specimens) {
        const masters = specimenMasters(record, faces);
        if (masters.some(m => !m.face)) continue;
        const item = { ...record, masters, caption: pairCaption(masters) };
        item.terms = searchTerms(item);
        items.push(item);
    }
    if (!items.length) throw new Error('No specimens could load. Refresh the page to try again.');
    const categories = [...new Set(items.map(item => item.category))];
    const group = category => items.filter(item => item.category === category);
    const prepare = item => {
        item.pair ??= preparePair(item.masters);
        item.size ??= bounds(item.pair.points, item.pair.targetPoints);
        return item;
    };
    function loadStudy(item, blend = 0) {
        load(prepare(item), blend);
        active = item;
        byId('study').querySelector('span').textContent = item.title;
        byId('study').setAttribute('aria-label', item.title + ' · Notes and proof');
        byId('study').parentElement.hidden = false;
        if (!visibleShelf.includes(item)) showShelf(group(item.category));
        for (const button of list.children) button.setAttribute('aria-pressed', button.dataset.id === item.id);
        const tile = list.children[visibleShelf.indexOf(item)];
        list.scrollLeft = tile.offsetLeft - list.offsetLeft - (list.clientWidth - tile.offsetWidth) / 2;
        if (location.hash !== '#' + item.id) history.replaceState(null, '', '#' + item.id);
    }
    function showShelf(entries, shuffled = false) {
        visibleShelf = entries;
        list.replaceChildren();
        shelf.value = shuffled ? '' : entries[0].category;
        shelf.parentElement.querySelector('span').textContent = shuffled ? 'Shuffled' : shelf.value;
        for (const item of entries) {
            const button = el('button');
            button.className = 'specimen';
            button.dataset.id = item.id;
            button.dataset.letter = item.source.text;
            cardColor(button, item);
            const label = `${item.source.text} · ${item.title} · ${item.caption}`;
            button.title = label;
            button.setAttribute('aria-label', label);
            button.append(thumbnail(framePair(prepare(item).pair, 0)));
            button.onclick = () => loadStudy(item);
            list.append(button);
        }
    }
    const jump = direction => {
        const sequence = shelf.value ? items : visibleShelf;
        const index = sequence.indexOf(active);
        return sequence[(index + direction + sequence.length) % sequence.length];
    };
    const mixed = new Option('Shuffled', '');
    mixed.hidden = true;
    shelf.add(mixed);
    for (const category of categories) shelf.add(new Option(category));
    shelf.onchange = () => {
        showShelf(group(shelf.value));
        loadStudy(visibleShelf[0]);
    };
    byId('previous').onclick = () => loadStudy(jump(-1));
    byId('next').onclick = () => loadStudy(jump(1));
    byId('shuffle').onclick = () => {
        const remaining = items.filter(item => !visibleShelf.includes(item));
        const shuffled = [];
        while (remaining.length && shuffled.length < 8) {
            const [item] = remaining.splice(Math.floor(Math.random() * remaining.length), 1);
            shuffled.push(item);
        }
        if (shuffled.length) {
            showShelf(shuffled, true);
            loadStudy(shuffled[0]);
        }
    };

    const inCategory = (item, name) => name === all || (name === saved ? bookmarks.has(item.id) : item.category === name);
    function updateFilters() {
        for (const button of library.querySelectorAll('nav button')) {
            const category = button.dataset.category;
            button.setAttribute('aria-pressed', category === filter.value);
            button.lastChild.textContent = items.filter(item => inCategory(item, category)).length;
        }
    }
    for (const category of [all, saved, ...categories]) {
        const button = el('button', category);
        button.dataset.category = category;
        button.append(el('span'));
        filter.add(new Option(category));
        button.onclick = () => {
            filter.value = category;
            search.value = '';
            showResults();
        };
        library.querySelector('nav').append(button);
    }

    function setBookmark(button, item) {
        const marked = bookmarks.has(item.id);
        button.setAttribute('aria-pressed', marked);
        const label = marked ? 'Saved' : 'Save';
        button.setAttribute('aria-label', label + ' · ' + item.title);
        button.title = marked ? 'Remove from saved' : 'Save specimen';
        button.querySelector('span').textContent = label;
        button.onclick = () => {
            if (marked) bookmarks.delete(item.id);
            else bookmarks.add(item.id);
            try {
                localStorage.setItem(storageKey, JSON.stringify([...bookmarks]));
            } catch {
                notify('Saved for this session only.');
            }
            setBookmark(button, item);
            updateFilters();
            if (library.open && filter.value === saved) showResults();
        };
    }

    // Only update visible cards during scrubbing. Offscreen cards catch up
    // when they enter the scroll viewport.
    const cards = new Map();
    const visible = new Set();
    function drawPreview(button) {
        const item = cards.get(button);
        if (!item) return;
        const t = scrub.valueAsNumber / 100;
        const frame = drawFrame(prepare(item).pair, t);
        button.firstElementChild.replaceChildren(thumbnail(frame, item.size));
    }
    const observer = new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
            if (isIntersecting && cards.has(target)) {
                visible.add(target);
                drawPreview(target);
            } else visible.delete(target);
        }
    }, { root: library.querySelector('.results'), rootMargin: '280px 0px' });
    function clearGrid() {
        observer.disconnect();
        visible.clear();
        cards.clear();
        grid.replaceChildren();
    }
    function showResults() {
        const query = search.value.trim();
        const results = items.filter(item => inCategory(item, filter.value) && matches(item, query));
        updateFilters();
        clearGrid();
        library.querySelector('.results').scrollTop = 0;
        byId('current-filter').textContent = `${filter.value} (${results.length})`;
        byId('no-results').textContent = results.length ? '' : !query && filter.value === saved
            ? 'Save a specimen with its bookmark to keep it here on this device.'
            : 'No matches in this collection. Try another glyph or choose All specimens.';
        for (const item of results) {
            const entry = el('article');
            const button = el('button');
            button.className = 'catalog-item';
            const art = el('span');
            art.className = 'preview';
            cardColor(art, item);
            button.append(art, el('strong', item.title), el('small', item.caption));
            button.setAttribute('aria-pressed', item === active);
            button.onclick = () => {
                loadStudy(item, scrub.valueAsNumber / 100);
                library.close();
            };
            cards.set(button, item);
            const star = proof.querySelector('.save').cloneNode(true);
            setBookmark(star, item);
            entry.append(button, star);
            grid.append(entry);
            observer.observe(button);
        }
    }
    byId('browse').querySelector('span').textContent = 'Browse all ' + items.length;
    function showLibrary() {
        library.showModal();
        showResults();
    }
    byId('browse').onclick = showLibrary;
    library.onclose = clearGrid;
    filter.onchange = () => {
        search.value = '';
        showResults();
    };
    search.oninput = showResults;
    let pending = false;
    scrub.oninput = () => {
        scrub.nextElementSibling.value = scrub.value + '%';
        if (pending) return;
        pending = true;
        requestAnimationFrame(() => {
            pending = false;
            visible.forEach(drawPreview);
        });
    };

    function showProof() {
        if (!active) return;
        byId('proof-title').textContent = active.title;
        proof.querySelector('.study-note').textContent = active.note;
        const sheet = proofSheet(active, value => {
            selectBlend(value);
            proof.close();
        });
        const credits = proof.querySelector('.credits');
        credits.replaceChildren();
        for (const { face, settings } of active.masters) {
            const column = el('div');
            const name = [face.name, face.style, settingsName(settings)].filter(Boolean).join(' · ');
            column.append(el('strong', name), el('small', face.designer));
            credits.append(column);
        }
        setBookmark(proof.querySelector('.save'), active);
        byId('save-sheet').onclick = () => download(
            new Blob([new XMLSerializer().serializeToString(sheet)], { type: 'image/svg+xml' }),
            `typemorph-${active.id}.svg`
        );
        if (!proof.open) proof.showModal();
    }
    byId('study').onclick = showProof;
    byId('proof-back').onclick = () => { loadStudy(jump(-1)); showProof(); };
    byId('proof-next').onclick = () => { loadStudy(jump(1)); showProof(); };
    for (const dialog of [proof, library]) {
        dialog.querySelector('.dismiss').onclick = () => dialog.close();
        dialog.onclick = event => {
            const box = dialog.getBoundingClientRect();
            if (event.target === dialog && (event.clientX < box.left || event.clientX > box.right ||
                event.clientY < box.top || event.clientY > box.bottom)) dialog.close();
        };
    }

    function fromLink() {
        const id = location.hash.slice(1);
        if (proof.open) proof.close();
        if (library.open) library.close();
        loadStudy(items.find(item => item.id === id) || items[0]);
        if (id === 'library') showLibrary();
    }
    window.addEventListener('hashchange', fromLink);
    fromLink();
    return {
        detach() {
            active = null;
            for (const button of list.children) button.setAttribute('aria-pressed', 'false');
            byId('study').parentElement.hidden = true;
            history.replaceState(null, '', location.pathname + location.search);
        }
    };
}
