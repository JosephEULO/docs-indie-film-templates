// Reads a card in the browser, on the computer its drive is plugged into. The files stay where they are and nothing is uploaded: each
// clip's facts are read, its first seconds are looked at for the slate's code, and only what was found goes to the app.
import jsQR from 'jsqr';
import { kindOf } from '../../../web/src/lib/footage.js';
import { readCode } from '../../../web/src/lib/slate.js';
import { glances, insideOf, printOf, readFacts } from './clipFile';

export const CAN_READ = true;
/** A window to pick a card's folder, or files one by one where a browser can't pick folders. */
export function pickFiles({ folder = true } = {}) {
  return new Promise((done) => {
    const box = document.createElement('input'); box.type = 'file'; box.multiple = true; box.style.display = 'none'; if (folder && 'webkitdirectory' in box) box.webkitdirectory = true;
    const end = (list) => { box.remove(); done(list); }; box.onchange = () => end([...box.files].filter((f) => kindOf(f.name)).map((file) => ({ file, ...insideOf(file.webkitRelativePath || file.name) })).sort((a, b) => a.path.localeCompare(b.path, 'en', { numeric: true }))); box.oncancel = () => end([]); document.body.appendChild(box); box.click();
  });
}
const reader = (file) => async (from, length) => new Uint8Array(await file.slice(from, from + length).arrayBuffer()); const digest = (b) => crypto.subtle.digest('SHA-256', b);
export const printFor = (file) => printOf(reader(file), file.size, digest);

const after = (el, name, ms) => new Promise((ok, no) => { const end = (f, v) => { clearTimeout(t); el.removeEventListener(name, yes); el.removeEventListener('error', bad); f(v); }; const yes = () => end(ok); const bad = () => end(no, new Error('unplayable')); const t = setTimeout(bad, ms); el.addEventListener(name, yes); el.addEventListener('error', bad); });
/**
 * Looks for the slate's code. Resolves to { code, until } where `until` is the last second it was seen, or null when there's none or this
 * browser can't play the file, as with ProRes and most cinema formats.
 */
async function slateIn(file) {
  const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.playsInline = true; const url = URL.createObjectURL(file); const c = document.createElement('canvas'); const x = c.getContext('2d', { willReadFrequently: true });
  const seen = async (t) => { const ready = after(v, 'seeked', 5000); v.currentTime = t; await ready; for (const side of [900, 1500]) { const k = Math.min(1, side / Math.max(v.videoWidth, v.videoHeight)); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k); x.drawImage(v, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height); const r = readCode(jsQR(d.data, d.width, d.height)?.data); if (r) return r; if (k === 1) break; } return null; };
  try {
    const ready = after(v, 'loadeddata', 8000); v.src = url; await ready; if (!v.videoWidth) return { played: false }; const secs = Number.isFinite(v.duration) ? v.duration : 0;
    for (const t of glances(secs)) { const code = await seen(t); if (!code) continue; let until = t; if (t < secs / 2) for (let n = t + 0.4; n < Math.min(secs, t + 20); n += 0.4) { const more = await seen(n); if (!more || more.id !== code.id) break; until = n; } else until = 0; return { played: true, code, until }; } return { played: true };
  } catch { return { played: false }; } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}
/** Everything one file says: its facts, its fingerprint, and the slate's code when it can be seen. */
export async function readClip({ file, path }) {
  const read = reader(file); const kind = kindOf(file.name); const [facts, print] = await Promise.all([readFacts(read, file.size), printFor(file).catch(() => '')]); const slate = kind === 'video' ? await slateIn(file) : null; const { said, ...f } = facts ?? { audio: -1 };
  const ended = new Date(file.lastModified - (f.secs || 0) * 1000).toISOString();   // without a date of its own, a file was started as long before it was saved as it runs
  return { clip: { file: file.name, path, bytes: file.size, print, ...f, madeAt: f.madeAt || ended, slateEnd: slate?.until ?? 0 }, said, code: slate?.code ?? null, played: slate ? slate.played : true };
}
/** Only names, sizes and fingerprints, to hold a copy against its card. */
export async function lookAt(files, step = () => {}) { const out = []; for (const f of files) { out.push({ path: f.path, bytes: f.file.size, print: await printFor(f.file).catch(() => '') }); step(out.length); } return out; }
