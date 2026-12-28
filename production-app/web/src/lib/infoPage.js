// The information page (module 'info_page'), shared by the server, the app and the preview: everything a film needs to know about its
// people, places, vendors and gear, in one place, so a call sheet never has to be typed twice. People come from Cast & Crew, gear from
// What You Got and Get ready to shoot. Only places and vendors are kept here.
import { mergeFields, same } from './storyPlan.js';
import { mergeRoles, splitRoles } from './studioList.js';

export const LIMITS = { places: 200, vendors: 200, name: 120, line: 200, note: 1000, link: 500, people: 300 };
export const EMPTY = { places: [], vendors: [] };
export const FIELDS = Object.keys(EMPTY);
export const NAMES = { places: 'places', vendors: 'vendors' };
export const KINDS = [['set', 'Set'], ['parking', 'Parking'], ['base', 'Basecamp'], ['holding', 'Holding'], ['hospital', 'Hospital'], ['office', 'Office'], ['other', 'Somewhere else']];
export const kindName = (k) => KINDS.find(([id]) => id === k)?.[1] ?? 'Somewhere else';

let made = 0; export const newId = (k = 'x') => `${k}${Date.now().toString(36)}${(made += 1).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const line = (v, max = LIMITS.line) => String(v ?? '').replace(/\s+/g, ' ').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);
const words = (v, max = LIMITS.note) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').slice(0, max);
/** A spot on the map, or null. */
export const pinOf = (p) => { const lat = Number(p?.lat); const lon = Number(p?.lon); return p && p.lat !== null && p.lon !== null && p.lat !== '' && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon) ? { lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6 } : null; };
const CLEAN = {
  places: (p) => ({ kind: KINDS.some(([k]) => k === p.kind) ? p.kind : 'set', name: line(p.name, LIMITS.name), address: line(p.address), contact: line(p.contact, LIMITS.name), phone: line(p.phone, 40), pin: pinOf(p.pin), note: words(p.note) }),
  vendors: (v) => ({ name: line(v.name, LIMITS.name), what: line(v.what), contact: line(v.contact, LIMITS.name), phone: line(v.phone, 40), email: line(v.email), link: line(v.link, LIMITS.link), when: line(v.when), note: words(v.note) }),
};
/** The parts that were sent, as they're saved. Throws the sentence to show when something can't be. */
export function cleanInfo(b) {
  const out = {};
  for (const k of FIELDS) {
    if (!(k in b)) continue; if (!Array.isArray(b[k])) throw new Error('That isn\'t a list this can keep.'); if (b[k].length > LIMITS[k]) throw new Error(`There's room for ${LIMITS[k]} here.`);
    const ids = new Set(); out[k] = b[k].filter((x) => x && typeof x === 'object').map((x) => { let id = String(x.id ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, 80) || newId(k[0]); while (ids.has(id)) id = `${id}x`; ids.add(id); return { id, ...CLEAN[k](x) }; });
  }
  return out;
}
export const changesIn = (from, to) => Object.fromEntries(FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]]));
export const mergeInfo = (from, mine, theirs) => mergeFields({ fields: FIELDS, byId: FIELDS }, from, mine, theirs);
export const blank = (list, more = {}) => ({ id: newId(list[0]), ...CLEAN[list]({}), ...more });
export const setIn = (now, list, id, more) => ({ [list]: now[list].map((x) => (x.id === id ? { ...x, ...more } : x)) });
export const dropIn = (now, list, id) => ({ [list]: now[list].filter((x) => x.id !== id) });

/** "40.7128, -74.0060", or a map link with the spot in it. Anything else is null. */
export function readPin(text) {
  const t = String(text ?? '').trim(); const two = '(-?\\d{1,3}(?:\\.\\d+)?)\\s*(?:,|%2C|\\s)\\s*(-?\\d{1,3}(?:\\.\\d+)?)';
  const m = new RegExp(`^${two}$`).exec(t) ?? new RegExp(`!3d(-?\\d+\\.\\d+)!4d(-?\\d+\\.\\d+)`).exec(t) ?? new RegExp(`[@]${two}`).exec(t) ?? new RegExp(`[?&](?:q|query|ll|sll|daddr|center|destination)=(?:loc:)?${two}`).exec(t);
  if (m) return pinOf({ lat: m[1], lon: m[2] }); const o = /[?&]mlat=(-?[\d.]+)&mlon=(-?[\d.]+)/.exec(t); return o ? pinOf({ lat: o[1], lon: o[2] }) : null;
}
/** The one line a call sheet shows for a place. */
export const lineFor = (p) => { const name = p.name.trim(); const at = p.address.trim(); return !at ? name : !name || at.toLowerCase().startsWith(name.toLowerCase()) ? at : `${name}, ${at}`; };
export const mapOf = (p) => (p.pin ? `https://www.google.com/maps/search/?api=1&query=${p.pin.lat},${p.pin.lon}` : lineFor(p) ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lineFor(p))}` : '');

const key = (p) => `${p.name}|${p.address}`.toLowerCase().replace(/[^a-z0-9|]/g, '');
/** Places already known somewhere else that aren't on this page yet: what Get ready to shoot has locked, then the studio's own places. */
export function toBringIn(places, { locked = [], studio = [] }) {
  const had = new Set(places.map(key)); const names = new Set(places.map((p) => p.name.toLowerCase())); const out = [];
  for (const [from, list] of [['ready', locked], ['studio', studio]]) for (const p of list) {
    const q = { ...CLEAN.places({ kind: 'set', ...p }), from, parking: line(p.parking, 300) }; if (!q.name || had.has(key(q)) || names.has(q.name.toLowerCase())) continue; had.add(key(q)); names.add(q.name.toLowerCase()); out.push(q);
  }
  return out;
}

// --- bringing in a list of people ---------------------------------------------------------------------------------------------------
/** Rows out of a spreadsheet: commas, tabs or semicolons, and quotes around anything with one inside. */
export function readRows(text) {
  const t = String(text ?? '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'); const first = t.split('\n').find((l) => l.trim()) ?? ''; const sep = ['\t', ';', ','].map((s) => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < t.length; i += 1) {
    const ch = t[i];
    if (quoted) { if (ch === '"' && t[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') quoted = false; else cell += ch; } else if (ch === '"' && !cell.trim()) { quoted = true; cell = ''; } else if (ch === sep) { row.push(cell); cell = ''; } else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch;
  }
  row.push(cell); rows.push(row); return rows.map((r) => r.map((x) => line(x, 300))).filter((r) => r.some(Boolean));
}
const HEADS = { name: /^(full |legal )?name$|^(cast|crew|contact)( name)?$/i, first: /^first( name)?$/i, last: /^(last|sur|family)( ?name)?$/i, email: /e-?mail/i, phone: /phone|mobile|cell|tel\b/i, role: /role|position|title|job|character/i, imdb: /imdb/i };
const EMAIL = /^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i; const IMDB = /^https:\/\/(www\.)?imdb\.com\//i; const PHONE = /^\+?[\d\s().-]{7,}$/;
/** People from a pasted list, with or without a line of headings, and what's wrong with the ones that can't come in. */
export function readPeople(text) {
  const rows = readRows(text); if (!rows.length) return { people: [], skipped: [] };
  const at = {}; rows[0].forEach((h, i) => { for (const [k, re] of Object.entries(HEADS)) if (!(k in at) && re.test(h)) { at[k] = i; break; } }); const headed = ('name' in at || 'first' in at) && !rows[0].some((x) => EMAIL.test(x));
  const people = []; const skipped = []; const seen = new Set();
  for (const r of headed ? rows.slice(1) : rows) {
    const p = headed ? { name: 'name' in at ? r[at.name] : [r[at.first], r[at.last]].filter(Boolean).join(' '), email: r[at.email], phone: r[at.phone], role: r[at.role], imdb: r[at.imdb] }
      : (() => { const email = r.find((x) => EMAIL.test(x)); const imdb = r.find((x) => IMDB.test(x)); const phone = r.find((x) => PHONE.test(x)); const rest = r.filter((x) => x && ![email, imdb, phone].includes(x)); return { name: rest[0], role: rest[1], email, phone, imdb }; })();
    const one = { name: line(p.name, 120), email: line(p.email).toLowerCase(), phone: line(p.phone, 40), roles: mergeRoles(splitRoles(line(p.role))), imdb: IMDB.test(p.imdb ?? '') ? line(p.imdb) : '' };
    const why = one.name.length < 2 ? 'There\'s no name.' : one.email && !EMAIL.test(one.email) ? 'The email doesn\'t look right.' : one.email && seen.has(one.email) ? 'That email is in the list twice.' : '';
    if (why) { skipped.push({ line: r.filter(Boolean).join(', ').slice(0, 120), why }); continue; } if (one.email) seen.add(one.email); people.push(one);
  }
  if (people.length > LIMITS.people) return { people: people.slice(0, LIMITS.people), skipped: [...skipped, { line: `${people.length - LIMITS.people} more`, why: `Bring in ${LIMITS.people} at a time.` }] };
  return { people, skipped };
}
