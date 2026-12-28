// The rest of a call sheet (module 'cs_plus'), shared by the server, the app and the preview: one person's own times for the day, more than
// one banner, safety reminders, background, visitors, files, a hospital somebody checked, and what changed between two versions. All of it
// lives beside the sheet's own answers as `more`, so a sheet without it reads the way it always did.
import { pinOf } from './infoPage.js';

export const LIMITS = { people: 400, banners: 6, safety: 20, extras: 30, guests: 40, files: 20, help: 4, spots: 12, text: 300, line: 200, name: 120, note: 300, link: 500 };
/** What someone's day is. Everyone works unless the sheet says something else. */
export const STATUS = [['work', 'Working'], ['hold', 'On call'], ['rehearse', 'Rehearsal'], ['fitting', 'Fitting'], ['travel', 'Travel'], ['off', 'Not today']];
export const statusWord = (s) => STATUS.find(([k]) => k === s)?.[1] ?? 'Working';
export const TIMES = [['pickup', 'Pickup'], ['makeup', 'Hair, makeup and wardrobe'], ['rehearse', 'Rehearsal'], ['onset', 'On set']];
export const TONES = [['amber', 'Heads up'], ['red', 'Safety'], ['green', 'Good news'], ['blue', 'For your information']];
export const WHO = [['all', 'Everyone'], ['cast', 'Cast'], ['crew', 'Crew']];
/** Plain reminders to pick from. Written here; add your own too. */
export const SAFETY = ['Know where the exits and the fire extinguisher are.', 'Tape down every cable people walk over.', 'Two people for anything heavy or high up.', 'Drink water, and say so if you feel faint.', 'Prop weapons stay with one person. Nobody else picks them up.', 'No phones out while the camera rolls.', 'Speak up if something feels unsafe. Anyone can stop the shoot.', 'If you\'ve been awake too long to drive, tell the producer and we\'ll get you home.', 'Wear warm layers. There\'s no indoor holding.', 'Closed set. Only the people named on this sheet.'];
export const MORE = { unit: '', quote: { text: '', by: '' }, banners: [], safety: [], people: {}, extras: [], guests: [], files: [], help: [], spots: [], pin: null, er: null, sides: false };

const line = (v, max = LIMITS.line) => String(v ?? '').replace(/\s+/g, ' ').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);
const words = (v, max = LIMITS.text) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').slice(0, max);
const mins = (v) => { if (v === null || v === undefined || v === '') return null; const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(-720, Math.min(48 * 60, n)) : null; };
const count = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
const one = (v, list, or) => (list.some(([k]) => k === v) ? v : or);
const link = (v) => { const s = line(v, LIMITS.link); return /^https:\/\/\S+$/i.test(s) ? s : ''; };
let made = 0; export const newId = (k = 'm') => `${k}${Date.now().toString(36)}${(made += 1).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const rows = (v, max, make) => { const seen = new Set(); return (Array.isArray(v) ? v : []).slice(0, max).filter((x) => x && typeof x === 'object').map((x) => { let id = line(x.id, 60) || newId(); while (seen.has(id)) id = `${id}x`; seen.add(id); return { id, ...make(x) }; }); };
const ROWS = {
  banners: [LIMITS.banners, (b) => ({ text: words(b.text), tone: one(b.tone, TONES, 'amber') })],
  extras: [LIMITS.extras, (e) => ({ what: line(e.what), count: count(e.count, 5000), at: mins(e.at), ready: mins(e.ready), where: line(e.where), note: line(e.note, LIMITS.note) })],
  guests: [LIMITS.guests, (g) => ({ name: line(g.name, LIMITS.name), as: line(g.as, LIMITS.name), at: mins(g.at), note: line(g.note, LIMITS.note) })],
  files: [LIMITS.files, (f) => ({ name: line(f.name, LIMITS.name), link: line(f.link, LIMITS.link), who: one(f.who, WHO, 'all') })],
  help: [LIMITS.help, (h) => ({ name: line(h.name, LIMITS.name), as: line(h.as, LIMITS.name), phone: line(h.phone, 40) })],
};
export const blankRow = (k, more = {}) => ({ id: newId(k[0]), ...ROWS[k][1]({}), ...more });
/** `more`, as it's saved. Who checked the hospital is written only by the server, so what a browser says about it isn't read. */
export function cleanMore(b, old) {
  const was = { ...MORE, ...old }; if (!b || typeof b !== 'object') return was; const out = { ...was };
  if ('unit' in b) out.unit = line(b.unit, 40); if ('quote' in b) out.quote = { text: words(b.quote?.text), by: line(b.quote?.by, LIMITS.name) }; if ('sides' in b) out.sides = Boolean(b.sides);
  for (const [k, [max, make]] of Object.entries(ROWS)) if (k in b) out[k] = rows(b[k], max, make);
  if ('safety' in b) out.safety = [...new Set((Array.isArray(b.safety) ? b.safety : []).map((t) => line(t, LIMITS.text)).filter(Boolean))].slice(0, LIMITS.safety);
  if ('spots' in b) out.spots = [...new Set((Array.isArray(b.spots) ? b.spots : []).map((t) => line(t, 80)).filter(Boolean))].slice(0, LIMITS.spots);
  if ('pin' in b) { const p = pinOf(b.pin); out.pin = p && b.pin.for ? { ...p, for: line(b.pin.for, 400) } : null; }
  if ('er' in b && b.er === null) out.er = null;
  if (b.people && typeof b.people === 'object') out.people = Object.fromEntries(Object.entries(b.people).slice(0, LIMITS.people).map(([id, p]) => [line(id, 80), { status: one(p?.status, STATUS, 'work'), call: mins(p?.call), ...Object.fromEntries(TIMES.map(([k]) => [k, mins(p?.[k])])), note: line(p?.note, LIMITS.note) }]).filter(([id, p]) => id && (p.status !== 'work' || p.call !== null || p.note || TIMES.some(([k]) => p[k] !== null))));
  return out;
}
/** What a schedule row can also hold. Kept only when it says something, so a plain row stays as it was. */
export const ROW_TONES = [['', 'Plain'], ['move', 'Company move'], ['warn', 'Careful'], ['quiet', 'Closed set']];
export function rowMore(r) { const out = {}; const len = count(r.len, 1440); const heads = count(r.heads, 5000); const place = line(r.place); const tone = one(r.tone, ROW_TONES, ''); if (len) out.len = len; if (heads && r.meal) out.heads = heads; if (place) out.place = place; if (tone) out.tone = tone; return out; }

export const mine = (data, id) => data.more?.people?.[id] ?? null;
export const isOff = (data, id) => mine(data, id)?.status === 'off';
/** When someone is called: their own time for this day when they have one, then the crew call with their department's and their own shift. */
export const callFor = (p, data, precall = 0) => mine(data, p.id)?.call ?? data.general - precall + (p.offset || 0);

const add = (v, by) => (v === null || v === undefined ? v : Math.max(0, Math.min(48 * 60, v + by)));
/** The whole day, earlier or later. */
export function shiftDay(data, by) {
  const more = data.more ?? MORE; const move = (o, keys) => ({ ...o, ...Object.fromEntries(keys.filter((k) => o[k] !== null && o[k] !== undefined).map((k) => [k, add(o[k], by)])) });
  return { ...move(data, ['general', 'shooting', 'wrap']), schedule: data.schedule.map((r) => move(r, ['time'])), more: { ...more, people: Object.fromEntries(Object.entries(more.people ?? {}).map(([k, p]) => [k, move(p, ['call', ...TIMES.map(([t]) => t)])])), extras: (more.extras ?? []).map((e) => move(e, ['at', 'ready'])), guests: (more.guests ?? []).map((g) => move(g, ['at'])) } };
}
/** A new day from an earlier one: the times, places, layout and reminders stay. The scenes, visitors, weather and the hospital check don't. */
export function copyDay(data) {
  const more = { ...MORE, ...data.more };
  return { ...data, weather: '', sunrise: '', sunset: '', advance: '', geo: undefined, schedule: data.schedule.filter((r) => !r.scene).map((r) => ({ ...r })), more: { ...more, er: more.er ? { ...more.er, ok: null } : null, guests: [], extras: [], files: [], sides: false, people: {} } };
}

const tidy = (t) => line(t, 400).toLowerCase();
/** The spot somebody pinned, while the location still says what it said when they did. */
export const pinFor = (data) => (data.more?.pin && tidy(data.more.pin.for) === tidy(data.location) ? { lat: data.more.pin.lat, lon: data.more.pin.lon } : null);
/** Somebody looked at this hospital, for this location, as it's written now. */
export function hospitalOk(data) { const ok = data.more?.er?.ok; return Boolean(ok && data.hospital && tidy(ok.text) === tidy(data.hospital) && tidy(ok.for) === tidy(data.location)); }
/** What has to be there before a fuller sheet goes out, and what's only worth a look. */
export function missing({ sheet, data, cast = [], crew = [] }) {
  const out = []; const say = (stop, step, text) => out.push({ stop, step, text });
  if (!sheet.date) say(true, 0, 'There\'s no shoot date.'); if (!data.location) say(true, 1, 'There\'s no set location.'); if (!data.hospital) say(true, 1, 'There\'s no nearest hospital.'); else if (!hospitalOk(data)) say(true, 1, 'Nobody has checked the nearest hospital for this location.');
  if (!data.schedule.length) say(false, 0, 'The schedule is empty.'); if (!data.parking) say(false, 1, 'Nothing about parking.'); if (!cast.length && !crew.length) say(false, 2, 'No one has signed yet.');
  if (data.wrap <= data.general) say(false, 0, 'The wrap is before the crew call.'); else if (data.wrap - data.general > 12 * 60) say(false, 0, `The day is ${Math.round((data.wrap - data.general) / 6) / 10} hours long.`);
  const meals = data.schedule.filter((r) => r.meal).map((r) => r.time); if (data.schedule.length && !meals.some((t) => t - data.general <= 6 * 60)) say(false, 0, 'There\'s no meal within six hours of the crew call.');
  if ((data.more?.files ?? []).some((f) => f.link && !link(f.link))) say(false, 1, 'A file link doesn\'t start with https://, so nobody can open it.');
  return out;
}

const DAY = 1440; const clock = (m) => { const t = ((Math.round(m) % DAY) + DAY) % DAY; const h = Math.floor(t / 60); return `${h % 12 || 12}:${String(t % 60).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
const calls = (p) => new Map([...p.cast.map((x) => [x.id, { name: x.name, at: callFor(x, p.data) }]), ...p.crew.map((x) => [x.id, { name: x.name, at: callFor(x, p.data, p.data.precalls?.[x.department] || 0) }])]);
/** What's different between two sent sheets, biggest first. `who` is set when only one person needs to hear it; `big` can't be a quiet fix. */
export function whatChanged(was, now) {
  if (!was) return []; const out = []; const a = was.data; const b = now.data; const say = (big, text, who) => out.push({ big, text, ...(who && { who }) });
  if (was.sheet.date !== now.sheet.date) say(true, 'The shoot date changed.'); if (a.general !== b.general) say(true, `Crew call moved from ${clock(a.general)} to ${clock(b.general)}.`);
  if (tidy(a.location) !== tidy(b.location)) say(true, 'The set location changed.'); if (tidy(a.parking) !== tidy(b.parking)) say(true, 'Parking changed.'); if (tidy(a.hospital) !== tidy(b.hospital)) say(true, 'The nearest hospital changed.');
  const old = calls(was); const fresh = calls(now); for (const [id, x] of fresh) { const y = old.get(id); if (!y) say(true, `${x.name} is on the sheet now.`, id); else if (y.at !== x.at) say(true, `Your call moved from ${clock(y.at)} to ${clock(x.at)}.`, id); } for (const [id, y] of old) if (!fresh.has(id)) say(true, `${y.name} isn't on this day any more.`);
  if (a.shooting !== b.shooting) say(false, `First shot is ${clock(b.shooting)}.`); if (a.wrap !== b.wrap) say(false, `Estimated wrap is ${clock(b.wrap)}.`); if (JSON.stringify(a.schedule) !== JSON.stringify(b.schedule)) say(false, 'The schedule changed.');
  const m = a.more ?? MORE; const n = b.more ?? MORE; for (const [k, text] of [['banners', 'A banner changed.'], ['safety', 'The safety reminders changed.'], ['files', 'The files changed.'], ['extras', 'Background changed.'], ['guests', 'Visitors changed.']]) if (JSON.stringify(m[k] ?? []) !== JSON.stringify(n[k] ?? [])) say(false, text);
  if (a.banner !== b.banner) say(false, 'A banner changed.'); if (JSON.stringify(a.notes) !== JSON.stringify(b.notes)) say(false, 'Department notes changed.'); if (JSON.stringify(m.spots) !== JSON.stringify(n.spots)) say(false, 'A place was added or taken off.');
  return out.filter((x, i) => out.findIndex((y) => y.text === x.text) === i);
}
/** The part of it one person reads at the top of their page. */
export const changesFor = (list, id) => { const own = list.filter((x) => x.who === id).map((x) => x.text); return [...own, ...list.filter((x) => !x.who && !/isn't on this day|is on the sheet now/.test(x.text) && !(own.length && /^Crew call moved/.test(x.text))).map((x) => x.text)]; };

/** Why someone can't be reached by email, or ''. */
export const noReach = ({ email, failed }) => (!email ? 'No email address.' : !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email) ? 'The email address doesn\'t look right.' : failed ? 'The last email to them didn\'t go through.' : '');
export const filesFor = (files, kind) => (files ?? []).filter((f) => link(f.link) && (f.who === 'all' || !kind || f.who === kind));

const two = (n) => String(n).padStart(2, '0'); const esc = (t) => String(t ?? '').replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
/** One day for a phone's calendar, in the time of the place it's shot. Lines are kept short, the way calendars want them. */
export function calendarFor({ project, sheet, data }, me, address) {
  const at = (m) => { const [y, mo, d] = sheet.date.split('-').map(Number); const t = new Date(Date.UTC(y, mo - 1, d) + m * 60e3); return `${t.getUTCFullYear()}${two(t.getUTCMonth() + 1)}${two(t.getUTCDate())}T${two(t.getUTCHours())}${two(t.getUTCMinutes())}00`; };
  const fold = (l) => l.match(/[\s\S]{1,70}/g).join('\r\n ');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//indie film collective//call sheet//EN', 'BEGIN:VEVENT', `UID:${sheet.id}-${esc(me.id).replace(/\W/g, '')}@callsheet`, `SEQUENCE:${sheet.version}`, `DTSTAMP:${String(sheet.publishedAt ?? '').replace(/[-:]|\.\d+/g, '') || '20260101T000000Z'}`,
    `DTSTART:${at(me.call)}`, `DTEND:${at(Math.max(data.wrap, me.call + 60))}`, `SUMMARY:${esc(`${project.title}, day ${sheet.dayNumber}. Call ${clock(me.call)}`)}`, `LOCATION:${esc(data.location)}`, `DESCRIPTION:${esc(`Your call sheet: ${address}`)}`, 'END:VEVENT', 'END:VCALENDAR', ''].map((l) => (l ? fold(l) : l)).join('\r\n');
}
export function milesBetween(a, b) { const r = Math.PI / 180; const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2; return 2 * 3958.8 * Math.asin(Math.sqrt(h)); }
