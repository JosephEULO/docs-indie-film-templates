// The sample's vision book. The reference pictures are drawn here, in code, for this made-up film; none of them come from anywhere else.
import { cleanBook, EMPTY, isJpeg, LIMITS, tooLong } from '../web/src/lib/visionBook.js';

export const seeded = (n) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
export const times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
export const art = (w, h, body, defs = '') => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs>${defs}<filter id="b"><feGaussianBlur stdDeviation="${w / 60}"/></filter><filter id="s"><feGaussianBlur stdDeviation="${w / 260}"/></filter><filter id="g"><feTurbulence baseFrequency=".9" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .5 -.12"/></filter></defs>${body}<rect width="${w}" height="${h}" filter="url(#g)" opacity=".22"/></svg>`)}`;
export const fade = (id, ...stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
export const glow = (id, c) => `<radialGradient id="${id}"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;

function city() {
  const r = seeded(7); let x = -10; let b = '';
  while (x < 900) { const w = 46 + r() * 70; const top = 130 + r() * 190; b += `<rect x="${x}" y="${top}" width="${w}" height="500" fill="#0a1020"/>`; for (let y = top + 14; y < 500; y += 19) for (let k = x + 8; k < x + w - 9; k += 13) if (r() > 0.7) b += `<rect x="${k}" y="${y}" width="6" height="9" fill="${r() > 0.8 ? '#8fb3c9' : '#e2a24a'}" opacity="${(0.45 + r() * 0.55).toFixed(2)}"/>`; x += w + 2; }
  return art(900, 500, `<rect width="900" height="500" fill="url(#a)"/><circle cx="640" cy="330" r="260" fill="url(#h)"/>${b}<rect y="446" width="900" height="54" fill="#05070d"/><path d="M196 446v-58q0-14 13-14t13 14v58z" fill="#05070d"/><circle cx="209" cy="362" r="12" fill="#05070d"/>`, fade('a', [0, '#0d1730'], [0.6, '#23365a'], [1, '#6a5560']) + glow('h', '#b0743a'));
}
function diner() {
  return art(720, 900, `<rect width="720" height="900" fill="#2a1413"/><rect width="720" height="360" fill="url(#a)"/><rect x="60" y="90" width="600" height="230" fill="#0c1424"/><g filter="url(#b)"><circle cx="160" cy="200" r="34" fill="#c9423a"/><circle cx="420" cy="170" r="24" fill="#e2a24a"/><circle cx="540" cy="230" r="30" fill="#4d7480"/></g><path d="M90 120h170" stroke="#ff5a4a" stroke-width="12" stroke-linecap="round" filter="url(#s)"/><rect y="520" width="720" height="60" fill="#e8d9ba"/><rect y="580" width="720" height="320" fill="#7c211d"/>${times(4, (i) => `<rect x="${70 + i * 170}" y="640" width="96" height="20" rx="10" fill="#d23c31"/><rect x="${110 + i * 170}" y="660" width="16" height="240" fill="#b9a98a"/>`)}<ellipse cx="360" cy="420" rx="330" ry="150" fill="url(#h)"/><path d="M330 470q0-54 44-54t44 54v50h-88z" fill="#f3ead2"/>`, fade('a', [0, '#4a1c18'], [1, '#2a1413']) + glow('h', '#e9a559'));
}
function stop() {
  return art(900, 600, `<rect width="900" height="600" fill="url(#a)"/><ellipse cx="450" cy="300" rx="420" ry="260" fill="url(#h)"/><rect y="470" width="900" height="130" fill="#141b20"/><rect x="250" y="180" width="400" height="16" fill="#e9f3ee"/><rect x="250" y="196" width="400" height="260" fill="#9fc2bd" opacity=".2"/>${times(5, (i) => `<rect x="${250 + i * 98}" y="190" width="7" height="282" fill="#22303a"/>`)}<rect x="310" y="404" width="220" height="10" fill="#22303a"/><path d="M392 470v-86q-4-40 22-40t22 40v86z" fill="#0d1316"/><circle cx="414" cy="328" r="15" fill="#0d1316"/><rect y="470" width="900" height="3" fill="#7fa39f" opacity=".5"/>`, fade('a', [0, '#10181d'], [1, '#2c3d43']) + glow('h', '#a9cfc6'));
}
function dawn() {
  return art(640, 860, `<rect width="640" height="860" fill="#6f6863"/><rect width="640" height="860" fill="url(#a)"/><rect x="170" y="110" width="300" height="430" fill="#f6dcc8"/><rect x="170" y="110" width="300" height="430" fill="url(#w)"/><path d="M320 110v430M170 325h300" stroke="#54483f" stroke-width="12"/><rect x="164" y="104" width="312" height="442" fill="none" stroke="#54483f" stroke-width="14"/><path d="M120 860 230 590h270l90 270z" fill="#f0c9ae" opacity=".55"/><rect x="60" y="700" width="170" height="110" rx="12" fill="#3d4a52"/><path d="M112 700q0-34 33-34t33 34" fill="none" stroke="#3d4a52" stroke-width="10"/>`, fade('a', [0, '#4e4a4b'], [1, '#8b7a6d']) + fade('w', [0, '#b9c6d6'], [0.7, '#f3c9ac'], [1, '#f1a97c']));
}
function lamp() {
  return art(900, 420, `<rect width="900" height="420" fill="#0b101b"/><path d="M640 60 400 420h480z" fill="url(#a)" opacity=".75"/><circle cx="640" cy="60" r="70" fill="url(#h)"/><rect x="634" y="58" width="10" height="362" fill="#060910"/>${times(26, (i) => `<rect x="${(i * 71) % 900}" y="${330 + ((i * 37) % 80)}" width="${30 + ((i * 13) % 50)}" height="2" fill="#e2a24a" opacity=".35"/>`)}`, fade('a', [0, '#f2b45c'], [1, '#3a2a20']) + glow('h', '#ffe2ab'));
}
const pic = (id, w, h, colors, note, from, uri) => ({ ref: { id, note, from, w, h, colors }, uri });
export const PICS = [
  pic('p1', 900, 500, ['#0a1020', '#23365a', '#6a5560', '#8fb3c9', '#e2a24a'], 'From the roof: every window is somebody else\'s night.', 'Drawn for this sample', city()),
  pic('p2', 720, 900, ['#2a1413', '#7c211d', '#d23c31', '#e9a559', '#e8d9ba'], 'Red and cream, and the street almost black behind the glass.', 'Drawn for this sample', diner()),
  pic('p3', 900, 600, ['#10181d', '#22303a', '#2c3d43', '#7fa39f', '#e9f3ee'], '', 'Drawn for this sample', stop()),
  pic('p4', 640, 860, ['#3d4a52', '#54483f', '#8b7a6d', '#f1a97c', '#f6dcc8'], 'The first daylight in the film. Hold it.', 'Drawn for this sample', dawn()),
  pic('p5', 900, 420, ['#060910', '#0b101b', '#3a2a20', '#f2b45c', '#ffe2ab'], '', 'Drawn for this sample', lamp()),
];
const BLOOM = {
  ...EMPTY, feel: 'Like being the only one awake.',
  statement: 'I want this to feel like the hour after everyone you know has gone to bed. Rhea isn\'t lonely when we meet her. She\'s keeping watch.\n\nThe city should be beautiful and a long way off until she goes down into it. Then the light gets close: a diner, a bus shelter, a face. By the end I want us to miss the roof the way she does.',
  looks: [
    { id: 'l1', name: 'The city at night', feel: 'Far away, and a little too beautiful', colors: ['#0a1020', '#23365a', '#4d6f8a', '#e2a24a'], light: 'Only what\'s already there: windows, street lamps, the bus shelter. Let her face go dark.', camera: 'Long lens, locked off. We never move until she does.', pics: ['p1', 'p5', 'p3'] },
    { id: 'l2', name: 'The diner', feel: 'Warm, and closer than she\'d like', colors: ['#2a1413', '#7c211d', '#d23c31', '#e9a559', '#e8d9ba'], light: 'One warm lamp low over the counter, neon from the window.', camera: 'Handheld, 35mm, near enough to touch.', pics: ['p2'] },
    { id: 'l3', name: 'Morning', feel: 'Plain daylight, nowhere to hide', colors: ['#54483f', '#8b7a6d', '#f1a97c', '#f6dcc8'], light: '', camera: '', pics: ['p4'] },
  ],
  refs: [...PICS.map((x) => x.ref), { id: 'k1', note: 'Night exteriors with one warm source. Look at how little is lit.', url: 'https://shotdeck.com/' }],
  scenes: [{ id: '1', look: 'l1', head: 'EXT. ROOFTOP - DUSK' }, { id: '2', look: 'l2', head: 'INT. ALL-NIGHT DINER - NIGHT' }, { id: '3', look: 'l1', head: 'EXT. BUS STOP - NIGHT' }],
};

export function makeVisions({ rec, items, studio, ok, copy, start }) {
  const books = new Map(); const large = new Map(PICS.map((x) => [x.ref.id, x.uri])); let n = 0; const on = (id) => rec[`/api/projects/${id}`]?.modules.find((m) => m.id === 'vision_book')?.on;
  for (const k of Object.keys(rec)) if (/^\/api\/projects\/[^/]+$/.test(k) && rec[k].modules) { const list = rec[k].modules; const at = Math.max(...['script_registry', 'review_lock', 'beat_script', 'story_board', 'story_plan', 'story_guide'].map((id) => list.findIndex((m) => m.id === id))); list.splice(at + 1, 0, { id: 'vision_book', label: 'Director\'s vision book', phase: 'phase2', appOn: true, on: true }); }
  for (const i of items.values()) if (i.title === 'Static Bloom') books.set(i.id, { ...copy(BLOOM), version: 1 });
  const view = (i) => ({ ...copy(EMPTY), version: 0, updatedAt: null, updatedByName: '', ...copy(books.get(i.id) ?? {}) });
  const one = (i) => { const p = i.project && rec[`/api/projects/${i.project.id}`]?.project; const script = p && rec[`/api/projects/${p.id}`].modules.some((m) => m.id === 'script' && m.on);
    return ok({ item: { id: i.id, kind: i.kind, title: i.title, body: i.body, filename: i.filename, away: i.away }, project: p ? { id: p.id, title: p.title } : null, studio: { id: studio, name: 'Lantern Street Films' }, book: view(i), scenes: script ? copy(rec[`/api/projects/${p.id}/script`]?.scenes ?? []).map(({ number, heading, eighths }) => ({ number, heading, eighths })) : null, canEdit: true, pagesOn: true, listOn: true }); };
  const storyOf = (id) => [...items.values()].find((x) => x.project?.id === id && !x.away);
  return {
    on(method, path, b) {
      const s = /^\/api\/story\/([^/]+)\/vision(?:\/pictures(?:\/([^/]+))?)?$/.exec(path); const p = /^\/api\/projects\/([^/]+)\/vision$/.exec(path); const read = /^\/api\/projects\/([^/]+)\/(script|shots)$/.exec(path);
      if (s) {
        const i = items.get(s[1]); if (!i) return ok({ error: 'That idea does not exist.' }, 404);
        if (s[2]) return large.has(s[2]) ? ok({ picture: large.get(s[2]) }) : ok({ error: 'That picture isn\'t here any more.' }, 404);
        if (path.endsWith('/pictures')) { if (method === 'GET') return ok({ pictures: Object.fromEntries(large) }); if (!isJpeg(b.small, LIMITS.small) || !isJpeg(b.large, LIMITS.large)) return ok({ error: 'That picture couldn\'t be read. Try saving it as a JPEG or PNG first.' }, 400); const id = `up${++n}`; large.set(id, `data:image/jpeg;base64,${b.large}`); return ok({ id }); }
        if (method === 'GET') return one(i); const { baseVersion, ...f } = b; if (tooLong(f)) return ok({ error: 'That is more than it can hold.' }, 413);
        books.set(i.id, { ...view(i), ...cleanBook(f), version: (books.get(i.id)?.version ?? 0) + 1, updatedAt: new Date().toISOString(), updatedByName: 'Sam Rivera' }); return ok({ ok: true, book: view(i) });
      }
      if (p) { let i = storyOf(p[1]); if (!i && method === 'GET') return ok({ item: null, canEdit: true }); if (!i) { start(p[1]); i = storyOf(p[1]); } return one(i); }
      if (read && method === 'GET' && rec[path] && on(read[1])) { const i = storyOf(read[1]); const book = i && books.get(i.id); return ok({ ...copy(rec[path]), looks: book?.looks.length ? { looks: copy(book.looks), scenes: Object.fromEntries(book.scenes.map((x) => [x.id, x.look])) } : null }); }
      return null;
    },
  };
}
