// Call Sheets: the clock, who is called when, and the words the builder, the paper and the phone page share. A time is minutes after
// midnight on the shoot day, and runs past 1440 for the hours after midnight, so a 2 AM wrap still comes last.
import { callFor, mine, statusWord, TIMES } from '../../../web/src/lib/callPlus.js';
import { MONTHS } from './dates.js';
import { pagesOf } from './scenes.js';

export const STEPS = ['Day details', 'Location and notes', 'Cast and crew', 'Layout', 'Send it out'];
export const SECTIONS = ['header', 'banner', 'locations', 'schedule', 'cast', 'crew', 'notes', 'advance', 'walkie'];
export const SECTION_LABELS = { header: 'Header and call time', banner: 'Banner', locations: 'Locations, hospital, weather', schedule: 'Schedule', cast: 'Cast', crew: 'Crew by department', notes: 'Department notes', advance: 'Tomorrow', walkie: 'Walkie channels' };
export const NOTE_DEPTS = ['Camera', 'Art', 'Wardrobe', 'Hair & makeup', 'Sound', 'Grip & electric', 'Locations', 'Transport'];

const DAY = 1440; const two = (n) => String(n).padStart(2, '0');
export function clock(m) {
  const t = ((Math.round(m) % DAY) + DAY) % DAY; const h = Math.floor(t / 60);
  return `${h % 12 || 12}:${two(t % 60)} ${h >= 12 ? 'PM' : 'AM'}`;
}
/** The same time, saying so when it falls on the morning after. */
export const clockDay = (m) => (m == null ? '' : m >= DAY ? `${clock(m)}, next day` : m < 0 ? `${clock(m)}, day before` : clock(m));
/** A morning time on a day that starts in the afternoon belongs to the next morning. */
export const roll = (m, ref) => (ref != null && m < 720 && ref % DAY >= 720 ? m + DAY : m);
/** "7", "7p", "7:30 pm" and "1930" all mean what they look like. A bare hour is the next one after the crew call (`after`), or
 *  without one, takes the half of the day `near` is in. */
export function readClock(text, near = 420, after = null) {
  const m = /^\s*(\d{1,2})(?::?(\d{2}))?\s*([ap])?\.?\s*m?\.?\s*$/i.exec(String(text)); if (!m) return null;
  let h = Number(m[1]); const min = Number(m[2] ?? 0); const half = m[3]?.toLowerCase(); if (h > 23 || min > 59 || (half && (h > 12 || h < 1))) return null;
  if (half) h = (h % 12) + (half === 'p' ? 12 : 0); 
  else if (h >= 1 && h <= 12) { const am = (h % 12) * 60 + min; if (after !== null) { const from = after % DAY; return (am - from + DAY) % 720 === (am - from + DAY) % DAY ? am : am + 720; } h = h === 12 || ((near % DAY) + DAY) % DAY >= 720 ? (h % 12) + 12 : h; }
  return h * 60 + min;
}

const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function dayLong(ymd) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd || '')) return 'Date to be set'; const [y, m, d] = ymd.split('-').map(Number);
  return `${WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${MONTHS[m - 1]} ${d}, ${y}`;
}
/** When something happened, in the reader's own time: "Dec 27, 12:04 PM". */
export function when(iso) { const d = iso ? new Date(iso) : null; return !d || Number.isNaN(d.getTime()) ? '' : `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}, ${clock(d.getHours() * 60 + d.getMinutes())}`; }

export const crewCall = (p, data) => callFor(p, data, data.precalls?.[p.department] || 0);
export const castCall = (p, data) => callFor(p, data);
/** The other times somebody has of their own that day, in the order they happen: pickup, makeup, rehearsal, on set. */
export const ownTimes = (data, id) => { const m = mine(data, id); return m ? TIMES.filter(([k]) => m[k] !== null && m[k] !== undefined).map(([k, label]) => ({ k, label, at: m[k] })).sort((a, b) => a.at - b.at) : []; };
/** "On call", "Fitting"... or '' for someone who's simply working. */
export const dayIs = (data, id) => { const s = mine(data, id)?.status; return s && s !== 'work' ? statusWord(s) : ''; };
/** One person on the sheet: when they're called and what they're doing. Someone on the studio team has no line of their own. */
export function lineOf({ cast, crew, team = [], data }, id) {
  const a = cast.find((p) => p.id === id); if (a) return { id, name: a.name, as: a.character, call: castCall(a, data), character: a.character };
  const b = crew.find((p) => p.id === id); if (b) return { id, name: b.name, as: b.role, call: crewCall(b, data), department: b.department };
  const t = team.find((p) => `team:${p.id}` === id); return { id, name: t?.name ?? '', as: t?.title ?? '', call: data.general };
}
/** The schedule with the reader's own scenes marked. With no schedule written yet, the day's setups stand in for it. */
export function dayPlan({ data, setups = [], scenes = [] }, line) {
  const rows = data.schedule.length ? data.schedule : setups.map((s) => ({ time: null, scene: s.scene_number, text: s.description, setups: s.letter, meal: false }));
  const me = line?.character?.toLowerCase();
  return rows.map((r) => { const sc = scenes.find((s) => s.number === r.scene && r.scene); return { ...r, scenePages: sc?.eighths ? pagesOf(sc.eighths) : '', mine: Boolean(me && sc?.characters?.some((n) => n.toLowerCase() === me)) }; });
}
/** The few times that shape someone's day, in order, theirs lit. */
export function keyTimes({ data }, call, id) {
  const meals = data.schedule.filter((r) => r.meal).map((r) => ({ at: r.time, label: r.text || 'Meal' })); const own = id ? ownTimes(data, id).map((t) => ({ at: t.at, label: t.label, own: true })) : [];
  return [{ at: call, label: 'Your call', me: true }, ...own, ...(call === data.general ? [] : [{ at: data.general, label: 'General crew call' }]), { at: data.shooting, label: 'First shot' }, ...meals, { at: data.wrap, label: 'Estimated wrap' }]
    .map((x, i) => ({ ...x, i })).sort((a, b) => a.at - b.at || a.i - b.i).map(({ i, ...x }) => x);   // eslint-disable-line no-unused-vars
}
export const inOrder = (rows) => rows.every((r, i) => !i || rows[i - 1].time <= r.time);
export const nextTime = (data, more = 0) => (data.schedule.length ? data.schedule[data.schedule.length - 1].time : data.shooting) + more;
export const moved = (layout, i, by) => { const l = [...layout]; [l[i], l[i + by]] = [l[i + by], l[i]]; return l; };
export const deptsOf = (crew) => [...new Set(crew.map((p) => p.department))];

/** What happened to one person's copy, and the colour it's said in. */
export function gotIt(x) {
  if (!x) return null;
  if (x.confirmed_at) return ['Confirmed', 'ok']; if (x.first_viewed_at) return [x.view_count > 1 ? `Opened ${x.view_count} times` : 'Opened', 'info'];
  return [`Sent version ${x.version}`, ''];
}
/** A map search for an address, opened only when someone taps it. */
export const mapFor = (address) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
export const SCENE_STATE = [['', 'Not marked'], ['complete', 'Complete'], ['partial', 'Partial'], ['not_shot', 'Not shot']];
export const PEOPLE_STATE = [['present', 'Present'], ['late', 'Late'], ['absent', 'Absent']];
export const wordFor = (list, v) => list.find(([k]) => k === v)?.[1] ?? '';
/** "in 45 minutes", "1 h 30 min". */
export const spell = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
export const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
