// Existing #library and specimen permalinks keep opening the original editor.
import { specimens } from './collection.js';

const wantsEditor = () => new URLSearchParams(location.search).get('view') === 'type' ||
    location.hash === '#library' || specimens.some(item => location.hash === '#' + item.id);
const editing = wantsEditor();
document.getElementById(editing ? 'studio' : 'gallery').hidden = false;
if (editing) document.title = 'TypeMorph — GPU Font Engine';
window.addEventListener('hashchange', () => {
    if (!editing && wantsEditor()) location.reload();
});
const app = editing ? import('../main.js') : import('./gallery.js');
app.catch(error => {
    console.error(error);
    document.getElementById('status').textContent = 'Could not load the engine. Refresh to try again.';
});

// Keep analytics confined to the public demo.
if (location.hostname === 'eric-rolph.github.io') {
    const beacon = document.createElement('script');
    beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    beacon.dataset.cfBeacon = JSON.stringify({ token: 'cff9f5872e544bc196bd422e80367df6' });
    document.head.append(beacon);
}
