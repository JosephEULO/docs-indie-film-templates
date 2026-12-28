// The shooting schedule as it's worked on (module 'schedule'): one draft the board and its side panel share, saved by itself like the
// plan, and the rules for where a strip lands when it's let go.
import { changesIn, cleanSchedule, laidOut, lightsOf, mergeSchedules, watchFor } from '../../../web/src/lib/shootPlan.js';
import { makeShared } from './plan.js';
import { many } from './calls.js';
import { pagesOf, stripOf } from './scenes.js';
import { day, span } from './schedule.js';

const RULES = { part: 'plan', clean: cleanSchedule, changes: changesIn, merge: mergeSchedules };
/** `api` is { get, put }; handed in so the rules can be tested without a server. */
export const makeShoot = (projectId, { get, put, ...timers }) => { const at = `/api/projects/${projectId}/schedule`; return makeShared(RULES, { load: () => get(at), send: (b) => put(at, b), ...timers }); };

/** Everything the board and the panel read, worked out from the schedule and the script's scenes. */
export function boardOf(now, scenes) {
  const { days, loose } = laidOut(now.days, scenes); const light = lightsOf(scenes); const names = new Map(scenes.map((s) => [s.number, s]));
  return { days, loose, watch: watchFor(days, scenes, now), tint: (s) => stripOf({ int_ext: s.int_ext, time_of_day: light.get(s) }), light, scene: (n) => names.get(n), dayWith: (n) => days.find((d) => d.scenes.includes(n)) };
}
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const dateOf = (d) => (d ? `${WD[new Date(`${d}T00:00:00Z`).getUTCDay()]}, ${day(d)}` : 'No date yet');
export const lengthOf = (e) => `${pagesOf(e)} ${e > 8 ? 'pages' : 'page'}`;
export function lineOf({ days, loose }) {
  const on = days.filter((d) => d.list.length); const dates = on.map((d) => d.date).filter(Boolean).sort(); const n = on.reduce((k, d) => k + d.list.length, 0);
  return [`${many(n, 'scene')} over ${many(on.length, 'shoot day')}${dates.length ? `, ${span(dates[0], dates.at(-1))}` : ''}.`, loose.length ? `${many(loose.length, 'scene')} still ${loose.length === 1 ? 'needs' : 'need'} a day.` : ''].filter(Boolean).join(' ');
}

/** The board as rows down the page: a bar for each day, its strips under it, and at the foot the scenes with no day. */
export function rowsFor({ days, loose }, { bar, strip, gap }) {
  const out = []; let y = 0; const add = (r, h) => { out.push({ ...r, y, h }); y += h; };
  for (const d of days) { add({ kind: 'day', id: d.id, day: d }, bar); if (!d.list.length) add({ kind: 'empty', id: `~${d.id}`, day: d }, strip); d.list.forEach((s, i) => add({ kind: 'strip', id: s.id, s, day: d, i, at: d.scenes.indexOf(s.number) }, strip)); y += gap; }
  add({ kind: 'tray', id: '~tray' }, bar); if (!loose.length) add({ kind: 'none', id: '~none' }, strip); loose.forEach((s, i) => add({ kind: 'strip', id: s.id, s, day: null, i, at: i }, strip));
  return { rows: out, high: y };
}
/** Where a strip goes when its middle is let go at `mid`: which day, before which scene, and where to draw the line. */
export function dropAt(rows, mid) {
  let last = rows[0]; for (const r of rows) if (r.y + (r.kind === 'strip' ? r.h / 2 : 0) <= mid) last = r;
  if (!last?.day) return { day: null, at: 0, y: (last ? last.y + last.h : 0) };
  return last.kind === 'strip' ? { day: last.day.id, at: last.at + 1, y: last.y + last.h } : { day: last.day.id, at: 0, y: last.kind === 'empty' ? last.y : last.y + last.h };
}
let made = 0;
export const newDayId = () => `d${Date.now().toString(36)}${(made += 1).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
