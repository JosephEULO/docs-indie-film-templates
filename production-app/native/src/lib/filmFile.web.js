// Picks the finished film in the browser and reads what it says about itself. Nothing is sent from here.
import { ENDS } from '../../../web/src/lib/sendOut.js';
import { printOf, readFacts } from './clipFile';

export const CAN_SEND = true;
export function pickFilm() {
  return new Promise((done) => {
    const box = document.createElement('input'); box.type = 'file'; box.accept = ENDS; box.style.display = 'none'; const end = (f) => { box.remove(); done(f); };
    box.onchange = async () => { const [file] = box.files; if (!file) return end(null); const read = async (from, length) => new Uint8Array(await file.slice(from, from + length).arrayBuffer()); const [facts, print] = await Promise.all([readFacts(read, file.size).catch(() => null), printOf(read, file.size, (b) => crypto.subtle.digest('SHA-256', b)).catch(() => '')]); return end({ file, name: file.name, size: file.size, facts: facts ?? { audio: -1 }, print }); };
    box.oncancel = () => end(null); document.body.appendChild(box); box.click();
  });
}
/** While a film is going up, closing the page asks first. */
const ask = (e) => { e.preventDefault(); e.returnValue = ''; };
export function holdPage(on) { window.removeEventListener('beforeunload', ask); if (on) window.addEventListener('beforeunload', ask); }
