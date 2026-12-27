// The click-through preview: the real screens, with the web preview's invented production answering instead of the server.
if (!window.location.hash || window.location.hash === '#') window.location.hash = '#/';
const start = window.location.hash.slice(1) || '/';
window.IFC_NATIVE = true;
require('../../preview/shim.js');
// The app reads its page from the address path; a single file opened from anywhere has no such path, so the part after # stands in.
const real = { push: window.history.pushState.bind(window.history), replace: window.history.replaceState.bind(window.history) };
for (const k of ['push', 'replace']) window.history[`${k}State`] = (s, t, u) => { try { real[k](s, t, u); } catch { try { real[k](s, t); } catch { /* a frame that keeps its address */ } } };
window.history.replaceState(null, '', start);
