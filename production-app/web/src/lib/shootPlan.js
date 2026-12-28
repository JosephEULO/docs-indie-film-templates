// The shooting schedule (module 'schedule'), shared by the server, the app and the preview: what a schedule holds, how the app puts scenes
// in an order to shoot, and who works on which day. Scenes are kept by their number, so a new draft of the script leaves the schedule as
// it is: a scene that's new waits to be given a day, and one that's gone just drops out.
import { isDay } from './datesBoard.js';
import { mergeFields, same } from './storyPlan.js';

export const DEFAULTS = { perDay: 32, off: [0], start: '' };   // four pages a day, Sundays off
export const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MOST_DAYS = 200; const line = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** A schedule as it's saved. A scene can only be on one day, the first one it's on. Throws the sentence to show when something can't be. */
export function cleanSchedule(b) {
  const out = {};
  if ('days' in b) {
    if (!Array.isArray(b.days)) throw new Error('That isn\'t a schedule.'); if (b.days.length > MOST_DAYS) throw new Error(`A schedule can hold ${MOST_DAYS} days.`);
    const seen = new Set(); const ids = new Set();
    out.days = b.days.map((d, i) => {
      if (d?.date && !isDay(d.date)) throw new Error('That isn\'t a day on the calendar.'); let id = line(d?.id, 40).replace(/[^\w-]/g, '') || `d${i + 1}`; while (ids.has(id)) id = `${id}x`; ids.add(id);
      return { id, date: d?.date || '', note: line(d?.note, 300), scenes: (Array.isArray(d?.scenes) ? d.scenes : []).map((n) => line(n, 12)).filter((n) => n && !seen.has(n) && seen.add(n)).slice(0, 200) };
    });
  }
  if ('perDay' in b) { const n = Math.round(Number(b.perDay)); if (!(n >= 1 && n <= 240)) throw new Error('Say how many pages you want to shoot in a day.'); out.perDay = n; }
  if ('off' in b) { const off = [...new Set((Array.isArray(b.off) ? b.off : []).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort(); if (off.length > 6) throw new Error('Leave at least one day of the week to shoot on.'); out.off = off; }
  return out;
}

/* It saves by itself, only the parts that changed, and two people's changes are put together a shoot day at a time (see storyPlan.js). */
const FIELDS = ['days', 'perDay', 'off'];
export const NAMES = { days: 'shoot days', perDay: 'pages a day', off: 'days off' };
export const changesIn = (from, to) => Object.fromEntries(FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]]));
export function mergeSchedules(from, mine, theirs) {
  const r = mergeFields({ fields: FIELDS, byId: ['days'] }, from, mine, theirs); const on = (days, n) => days.find((d) => d.scenes.includes(n))?.id; const all = r.now.days.flatMap((d) => d.scenes); const twice = new Set(all.filter((n, i) => all.indexOf(n) !== i)); if (!twice.size) return r;
  // Two people moved the same scene to different days: it goes where this person just put it, and never on both.
  return { ...r, now: { ...r.now, days: r.now.days.map((d) => ({ ...d, scenes: d.scenes.filter((n) => !twice.has(n) || d.id === on(mine.days, n)) })) } };
}

// --- what a scene asks for ---------------------------------------------------------------------------------------------------------
export const isOmitted = (s) => /^\W*omit/i.test(s.heading ?? '');
export const isOutside = ({ int_ext: w = '' }) => /ext|e\/i|i\/e/i.test(w);
/** The place a scene is shot in. Rooms of one house count as one place. */
export const placeOf = (s) => (String(s.location ?? '').split(/\s+[-–—]\s+|\s*[/,]\s*/)[0].trim() || String(s.heading ?? '').trim() || 'No place given').toUpperCase();
const LIGHT = [['dawn', /dawn|sunrise|first light/i], ['dusk', /dusk|sunset|magic|golden|twilight/i], ['night', /night|midnight|evening/i], ['day', /\b(day|morning|noon|afternoon)\b/i]];
/** The light each scene needs. "Later" or "continuous" means whatever the scene before it had. */
export function lightsOf(scenes) { let last = 'day'; return new Map(scenes.map((s) => { last = LIGHT.find(([, re]) => re.test(s.time_of_day ?? ''))?.[0] ?? last; return [s, last]; })); }
/** Only a scene outside has to wait for the dark. A night scene inside can be shot any time, with the windows covered. */
const afterDark = (s, light) => isOutside(s) && (light === 'night' || light === 'dusk');

const sum = (list) => list.reduce((n, s) => n + (s.eighths || 0), 0);
/**
 * Puts the scenes in an order to shoot and splits them into days. One place at a time, so nobody moves more than they have to. Scenes
 * outside go first, because rain can move them while there are still days left inside. Scenes that need the dark go last, together, so
 * nobody is up all night and back in the morning. It's a first pass, and everything in it can be moved.
 */
export function planDays(scenes, { perDay = DEFAULTS.perDay } = {}) {
  const real = scenes.filter((s) => !isOmitted(s)); const light = lightsOf(scenes); const at = new Map(real.map((s, i) => [s, i])); const RANK = { dawn: 0, day: 1, dusk: 2, night: 3 };
  const groups = (list) => { const by = new Map(); for (const s of list) { const k = placeOf(s); if (!by.has(k)) by.set(k, []); by.get(k).push(s); } return [...by.values()].map((g) => g.sort((a, b) => RANK[light.get(a)] - RANK[light.get(b)] || at.get(a) - at.get(b))); };
  const first = (g) => Math.min(...g.map((s) => at.get(s))); const days = []; let day = []; const close = () => { if (day.length) days.push(day); day = []; };
  const fill = (list) => {
    for (const g of list) {
      if (day.length && sum(day) + sum(g) > perDay && (sum(g) <= perDay || sum(day) >= perDay / 2)) close();   // a place that fits in one day isn't split across two
      for (const s of g) { if (day.length && sum(day) + (s.eighths || 0) > perDay) close(); day.push(s); }
    }
  };
  fill(groups(real.filter((s) => !afterDark(s, light.get(s)))).sort((a, b) => b.some(isOutside) - a.some(isOutside) || first(a) - first(b)));
  const dark = groups(real.filter((s) => afterDark(s, light.get(s)))).sort((a, b) => first(a) - first(b));
  if (dark.length && day.length && sum(day) + sum(dark[0]) > perDay) close();
  fill(dark); close();
  const used = new Set(); return days.map((d) => d.map((s) => s.number).filter((n) => !used.has(n) && used.add(n))).filter((d) => d.length);   // two scenes under one number go together
}

const DAY = 864e5; const ms = (d) => Date.parse(`${d}T00:00:00Z`); export const weekday = (d) => new Date(ms(d)).getUTCDay();
/** The next `n` days to shoot on from `start`, skipping the days of the week that are off. */
export function datesFrom(start, n, off = []) {
  if (!isDay(start)) return Array(n).fill(''); const out = []; for (let t = ms(start); out.length < n; t += DAY) { if (off.length >= 7 || !off.includes(new Date(t).getUTCDay())) out.push(new Date(t).toISOString().slice(0, 10)); } return out;
}
export const redate = (days, start, off) => { const dates = datesFrom(start, days.length, off); return days.map((d, i) => ({ ...d, date: dates[i] })); };

// --- reading it back ---------------------------------------------------------------------------------------------------------------
/** The days with their scenes in them, and the scenes nobody has given a day. */
export function laidOut(days, scenes) {
  const by = new Map(); for (const s of scenes) if (!isOmitted(s)) by.set(s.number, [...(by.get(s.number) ?? []), s]); const placed = new Set(days.flatMap((d) => d.scenes));
  return { days: days.map((d, i) => { const list = d.scenes.flatMap((n) => by.get(n) ?? []); return { ...d, n: i + 1, list, eighths: sum(list) }; }), loose: scenes.filter((s) => !isOmitted(s) && !placed.has(s.number)) };
}
export const namesIn = (list) => [...new Set(list.flatMap((s) => s.cast ?? []))];
/** What's worth a second look on each day, in plain words. None of it stops anyone. */
export function watchFor(laid, scenes, { perDay }) {
  const light = lightsOf(scenes); const night = (d) => d.list.some((s) => afterDark(s, light.get(s)) && light.get(s) === 'night'); const early = (d) => d.list.some((s) => !afterDark(s, light.get(s)) && (isOutside(s) || light.get(s) === 'dawn'));
  return new Map(laid.map((d, i) => {
    const out = []; const before = laid[i - 1]; if (d.eighths > perDay) out.push('More pages than you planned for a day');
    const places = new Set(d.list.map(placeOf)).size; if (places > 2) out.push(`${places} places in one day`);
    if (before && night(before) && early(d) && (!before.date || !d.date || ms(d.date) - ms(before.date) <= DAY)) out.push('It needs daylight right after a night shoot, so check everyone gets their rest');
    return [d.id, out];
  }));
}
/** Who works when, a row for each character: S for their first day, W working, H waiting between two of their days, F for their last. */
export function whoWorks(laid) {
  const names = []; for (const d of laid) for (const n of namesIn(d.list)) if (!names.includes(n)) names.push(n);
  return names.map((name) => {
    const on = laid.map((d) => namesIn(d.list).includes(name)); const a = on.indexOf(true); const z = on.lastIndexOf(true); const cells = on.map((w, i) => (w ? `${i === a ? 'S' : ''}W${i === z ? 'F' : ''}` : i > a && i < z ? 'H' : ''));
    return { name, cells, work: on.filter(Boolean).length, hold: cells.filter((x) => x === 'H').length };
  });
}
export const spanOf = (days) => { const d = days.map((x) => x.date).filter(Boolean).sort(); return d.length ? { start: d[0], end: d.at(-1) } : null; };

// --- moving things -----------------------------------------------------------------------------------------------------------------
/** Puts a scene on a day, before the scene that's `at` there now. No day takes it off the schedule. */
export function moveScene(days, number, dayId, at = Infinity) {
  return days.map((d) => { const was = d.scenes.indexOf(number); const rest = d.scenes.filter((n) => n !== number); if (d.id !== dayId) return was < 0 ? d : { ...d, scenes: rest }; const i = Math.max(0, Math.min(rest.length, was >= 0 && was < at ? at - 1 : at)); return { ...d, scenes: [...rest.slice(0, i), number, ...rest.slice(i)] }; });
}
/** Moves a whole day. The dates stay where they are on the calendar, and the days change places under them. */
export function moveDay(days, id, by) {
  const i = days.findIndex((d) => d.id === id); const j = i + by; if (i < 0 || j < 0 || j >= days.length) return days; const dates = days.map((d) => d.date); const out = [...days]; [out[i], out[j]] = [out[j], out[i]]; return out.map((d, k) => ({ ...d, date: dates[k] }));
}

// --- a call sheet to start from ----------------------------------------------------------------------------------------------------
/** Times to start a call sheet with: ten hours shared out by page length, and a meal no more than six hours after everyone's called. */
export function sheetFrom(list, scenes) {
  const light = lightsOf(scenes); const dark = list.length > 0 && list.every((s) => afterDark(s, light.get(s))); const general = (dark ? 16 : 7) * 60; const shooting = general + 60; const pages = Math.max(1, sum(list)); const schedule = []; let t = shooting; let ate = false;
  for (const s of list) {
    const long = Math.max(15, Math.round(((s.eighths || 0) / pages) * 570 / 15) * 15); if (!ate && t + long > general + 360 && t > shooting) { schedule.push({ time: Math.min(t, general + 360), scene: '', text: 'Meal', setups: '', meal: true }); t += 30; ate = true; }
    schedule.push({ time: t, scene: s.number, text: s.heading, setups: '', meal: false }); t += long;
  }
  return { general, shooting, wrap: t, schedule };
}
