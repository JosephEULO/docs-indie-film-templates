// The click-through preview: the real screens, with the web preview's invented production answering instead of the server.
if (!window.location.hash || window.location.hash === '#') window.location.hash = '#/';
const query = window.location.search;
const start = window.location.hash.slice(1) || '/';
window.IFC_NATIVE = true;
require('../../preview/shim.js');
// The app reads its page from the address path; a single file opened from anywhere has no such path, so the part after # stands in.
const real = { push: window.history.pushState.bind(window.history), replace: window.history.replaceState.bind(window.history) };
for (const k of ['push', 'replace']) window.history[`${k}State`] = (s, t, u) => { try { real[k](s, t, u); } catch { try { real[k](s, t); } catch { /* a frame that keeps its address */ } } };
window.history.replaceState(null, '', start);
// ?pick=1 stands in for the file window, which a page can't open by itself: a photo-sized picture made here, and a file that isn't one.
if (query.includes('pick=1')) {
  HTMLInputElement.prototype.click = function click() {
    const c = document.createElement('canvas'); c.width = 3000; c.height = 2000; const x = c.getContext('2d'); const f = x.createLinearGradient(0, 0, 0, 2000); f.addColorStop(0, '#12344a'); f.addColorStop(0.6, '#c96f3b'); f.addColorStop(1, '#1a1512'); x.fillStyle = f; x.fillRect(0, 0, 3000, 2000);
    for (let i = 0; i < 90000; i++) { x.fillStyle = `rgba(${i % 255},${(i * 7) % 255},${(i * 13) % 255},.35)`; x.fillRect((i * 7919) % 3000, (i * 104729) % 2000, 9, 9); }
    c.toBlob((b) => { const files = [new File([b], 'big.jpg', { type: 'image/jpeg' }), new File(['not a picture'], 'notes.heic', { type: 'image/heic' })]; Object.defineProperty(this, 'files', { value: files }); this.onchange(); }, 'image/jpeg', 0.95);
  };
}
