// The rules for the director's vision book (module 'vision_book'), shared by the server and the app: what's kept, how two people's
// changes go together, and which scene has which look. Nothing here is required, and it can be opened at any point in a film's life.
import { idOf, line, listOf, mergeFields, same, text } from './storyPlan.js';

export const LIMITS = { feel: 200, statement: 12000, looks: 24, refs: 60, colors: 8, name: 60, note: 1000, words: 2000, from: 200, url: 600, scenes: 2000, number: 12, head: 200, small: 140_000, large: 900_000 };
export const FIELDS = ['feel', 'statement', 'looks', 'refs', 'scenes'];
export const LISTS = ['looks', 'refs', 'scenes'];
export const EMPTY = { feel: '', statement: '', looks: [], refs: [], scenes: [] };
export const NAMES = { feel: 'feeling', statement: 'statement', looks: 'looks', refs: 'references', scenes: 'looks for each scene' };
export const SHOTDECK = 'https://shotdeck.com';

/** "#1a2B3c", "1a2b3c" or "abc" as #rrggbb, or '' when it isn't a color. */
export function hexOf(v) { const t = String(v ?? '').trim().replace(/^#/, '').toLowerCase(); return /^[0-9a-f]{6}$/.test(t) ? `#${t}` : /^[0-9a-f]{3}$/.test(t) ? `#${[...t].map((x) => x + x).join('')}` : ''; }
/** Only a web address, with https put in front when someone leaves it off. */
export function linkOf(v) {
  const t = String(v ?? '').trim(); if (!t || /\s/.test(t) || t.length > LIMITS.url) return '';
  try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') && !u.username && !u.password ? u.href : ''; } catch { return ''; }
}
export const siteOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

const colors = (v) => [...new Set((Array.isArray(v) ? v : []).map(hexOf).filter(Boolean))].slice(0, LIMITS.colors);
const size = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(10000, n) : 0; };
export const numberOf = (v) => String(v ?? '').replace(/[^\w.-]/g, '').slice(0, LIMITS.number);
const cleanLook = (x, id) => ({ id, name: line(x.name, LIMITS.name), feel: line(x.feel, LIMITS.feel), colors: colors(x.colors), light: text(x.light, LIMITS.words), camera: text(x.camera, LIMITS.words), pics: [...new Set((Array.isArray(x.pics) ? x.pics : []).map(idOf).filter(Boolean))].slice(0, LIMITS.refs) });
function cleanRef(x, id) {
  const o = { id, note: text(x.note, LIMITS.note) };
  if (x.url !== undefined) { const url = linkOf(x.url); return url ? { ...o, url } : null; }
  return { ...o, from: line(x.from, LIMITS.from), w: size(x.w) || 3, h: size(x.h) || 2, colors: colors(x.colors) };
}
/** Takes only the fields that were sent. */
export function cleanBook(b) {
  const o = {};
  if ('feel' in b) o.feel = text(b.feel, LIMITS.feel);
  if ('statement' in b) o.statement = text(b.statement, LIMITS.statement);
  if ('looks' in b) o.looks = listOf(b.looks, LIMITS.looks, cleanLook);
  if ('refs' in b) o.refs = listOf(b.refs, LIMITS.refs, cleanRef);
  if ('scenes' in b) { const seen = new Set(); o.scenes = []; for (const s of (Array.isArray(b.scenes) ? b.scenes : []).slice(0, LIMITS.scenes)) { const id = numberOf(s?.id); const look = idOf(s?.look); if (id && look && !seen.has(id)) { seen.add(id); o.scenes.push({ id, look, head: line(s.head, LIMITS.head) }); } } }
  return o;
}
/** The first part that holds more than there is room for, or null. Nothing is ever cut short without saying so. */
export function tooLong(b) {
  for (const k of ['feel', 'statement']) if (String(b[k] ?? '').length > LIMITS[k]) return k;
  for (const k of LISTS) if (Array.isArray(b[k]) && b[k].length > LIMITS[k]) return k;
  if (Array.isArray(b.looks) && b.looks.some((x) => ['light', 'camera'].some((k) => String(x?.[k] ?? '').length > LIMITS.words))) return 'looks';
  if (Array.isArray(b.refs) && b.refs.some((x) => String(x?.note ?? '').length > LIMITS.note)) return 'refs';
  return null;
}
export const changesIn = (from, to) => Object.fromEntries(FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]]));
export const mergeBooks = (from, mine, theirs) => mergeFields({ fields: FIELDS, byId: LISTS }, from, mine, theirs);

/** A picture is a JPEG in base64 and nothing else, so what comes back out can only ever be a picture. */
export const isJpeg = (b64, max) => typeof b64 === 'string' && b64.length > 100 && b64.length <= max && b64.startsWith('/9j/') && /^[A-Za-z0-9+/]+={0,2}$/.test(b64);

/* Reading it. */
export const isLink = (ref) => ref.url !== undefined;
export const picsOf = (book, look) => look.pics.map((id) => book.refs.find((r) => r.id === id)).filter((r) => r && !isLink(r));
export const looksOfRef = (book, id) => book.looks.filter((l) => l.pics.includes(id));
/** Every scene of the draft in order, with its look. `moved` means the scene at that number isn't the one the look was given to. */
export function withLooks(book, scenes) {
  const by = new Map(book.scenes.map((s) => [s.id, s])); const looks = new Map(book.looks.map((l) => [l.id, l])); const plain = (t) => String(t ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return scenes.map((s) => { const g = by.get(numberOf(s.number)); const look = g ? looks.get(g.look) ?? null : null; return { ...s, look, moved: Boolean(look && g.head && plain(g.head) !== plain(s.heading)) }; });
}
export const scenesWith = (book, scenes, lookId) => withLooks(book, scenes).filter((s) => s.look?.id === lookId);

/* Changes. Each gives back only the parts that are different, so a change is one step to undo. */
let made = 0;
export const newId = (k = 'v') => `${k}${Date.now().toString(36)}${(made += 1).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
export function addLook(book, more = {}) { const look = { id: newId('k'), name: '', feel: '', colors: [], light: '', camera: '', pics: [], ...more }; return { id: look.id, change: { looks: [...book.looks, look] } }; }
export const editLook = (book, id, more) => ({ looks: book.looks.map((l) => (l.id === id ? { ...l, ...(typeof more === 'function' ? more(l) : more) } : l)) });
export const dropLook = (book, id) => ({ looks: book.looks.filter((l) => l.id !== id), scenes: book.scenes.filter((s) => s.look !== id) });
export const editRef = (book, id, more) => ({ refs: book.refs.map((r) => (r.id === id ? { ...r, ...more } : r)) });
export const dropRef = (book, id) => ({ refs: book.refs.filter((r) => r.id !== id), looks: book.looks.map((l) => (l.pics.includes(id) ? { ...l, pics: l.pics.filter((p) => p !== id) } : l)) });
/** Gives a scene a look, or takes it away when `look` is ''. */
export function giveLook(book, scene, look) { const id = numberOf(scene.number); const rest = book.scenes.filter((s) => s.id !== id); return { scenes: look ? [...rest, { id, look, head: scene.heading ?? '' }] : rest }; }
export const addColors = (look, more) => ({ colors: [...new Set([...look.colors, ...more])].slice(0, LIMITS.colors) });

/* Colors. */
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const toHex = (r, g, b) => `#${[r, g, b].map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('')}`;
export const lightness = (hex) => { const [r, g, b] = rgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
/** The colors that make a picture what it is, dark to light. `data` is its pixels as red, green, blue, alpha; a tiny copy is plenty. */
export function paletteOf(data, n = 5) {
  const bins = new Map();
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3] < 128) continue; const [r, g, b] = [data[i], data[i + 1], data[i + 2]]; const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const x = bins.get(k) ?? { r: 0, g: 0, b: 0, n: 0 }; x.r += r; x.g += g; x.b += b; x.n += 1; bins.set(k, x);
  }
  const all = [...bins.values()].map((x) => { const c = [x.r / x.n, x.g / x.n, x.b / x.n]; return { c, n: x.n, vivid: (Math.max(...c) - Math.min(...c)) / 255 }; }); if (!all.length) return [];
  const far = (a, b) => Math.sqrt(2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2) / 765; const picked = [all.reduce((a, b) => (b.n > a.n ? b : a))];
  while (picked.length < n) {   // each next one is common, strong, and unlike the ones before it
    let best = null; let top = 0; for (const x of all) { const d = Math.min(...picked.map((p) => far(p.c, x.c))); if (d < 0.07) continue; const score = d * x.n ** 0.45 * (0.5 + x.vivid); if (score > top) { top = score; best = x; } }
    if (!best) break; picked.push(best);
  }
  return picked.map((x) => toHex(...x.c)).sort((a, b) => lightness(a) - lightness(b));
}
/** A small chart to pick a color from: a row of greys, then each hue from dark to light. */
export function chart(across = 10) {
  const hsl = (h, s, l) => { const f = (n) => { const k = (n + h / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return toHex(f(0) * 255, f(8) * 255, f(4) * 255); };
  const greys = Array.from({ length: across }, (_, i) => hsl(40, 0.06, 0.04 + (0.92 * i) / (across - 1)));
  return [greys, ...[0.16, 0.3, 0.46, 0.64, 0.82].map((l) => Array.from({ length: across }, (_, i) => hsl((i * 360) / across, l > 0.7 ? 0.45 : 0.55, l)))];
}
