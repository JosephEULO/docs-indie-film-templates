// The schedule strip: a project's own dates laid out like clips on a timeline. Nothing here is guessed. A track with no dates
// stays empty, and a project with no shoot dates has no strip at all.
const DAY = 86400000;
const at = (d) => { const t = Date.parse(String(d).slice(0, 10) + 'T00:00:00Z'); return Number.isNaN(t) ? null : t; };
const plus = (t, days) => t + days * DAY;

/** What a project's dates come to as clips, or none when it has no shoot dates. */
function clipsOf(project) {
  const { prep, shootStart, shootEnd, lock } = project?.dates ?? {};
  const start = at(shootStart); if (start === null) return [];
  const end = at(shootEnd) ?? start; const locked = at(lock); const made = at(prep) ?? at(project.created_at);   // prep starts the day they said, or the day the project was made
  const clips = [];
  if (made !== null && made < start) clips.push({ track: 'prep', label: 'Prep', from: made, to: start });
  clips.push({ track: 'shoot', label: 'Shoot', from: start, to: plus(end, 1) });
  if (locked !== null && locked > end) clips.push({ track: 'post', label: 'Edit to picture lock', from: plus(end, 1), to: locked });
  const owed = project.settings?.delivery?.actor;
  if (locked !== null && owed?.fullTrigger === 'picture_lock' && Number(owed.fullDays) > 0) clips.push({ track: 'delivery', label: 'Copies due to actors', from: locked, to: plus(locked, Number(owed.fullDays)) });
  return clips;
}
/** The strip these clips fit on: its months, today, and where each clip sits. Anything before `since` runs off its left edge. */
function strip(clips, now, since = -Infinity) {
  const today = at(new Date(now).toISOString());
  const lo = Math.max(since, Math.min(...clips.map((c) => c.from))); const hi = Math.max(...clips.map((c) => c.to));
  const pad = Math.max(3 * DAY, (hi - lo) * 0.04); const from = lo - pad; const to = hi + pad;
  const x = (t) => (t - from) / (to - from);
  return {
    place: (c) => { const a = Math.max(from, c.from); return { ...c, x: x(a), w: x(c.to) - x(a), days: Math.round((c.to - c.from) / DAY) }; },
    ticks: months(from, to).map((t) => ({ ...t, x: x(t.at) })), today: today >= from && today <= to ? x(today) : null,
  };
}
export function scheduleOf(project, now = Date.now()) {
  const clips = clipsOf(project); if (!clips.length) return null;
  const s = strip(clips, now); return { clips: clips.map(s.place), ticks: s.ticks, today: s.today };
}
/** Every project on one strip, a line each, the next to shoot first. A project that's over drops off, and a long run up starts a few weeks back. */
export function scheduleAll(projects, now = Date.now()) {
  const since = now - 30 * DAY;
  const rows = projects.map((p) => ({ key: p.id, name: p.title, clips: clipsOf(p).filter((c) => c.to > since) })).filter((r) => r.clips.some((c) => c.to > since)); if (!rows.length) return null;
  const s = strip(rows.flatMap((r) => r.clips), now, since); const shoot = (r) => { const c = r.clips.find((k) => k.track === 'shoot'); return c && c.to > now ? c.from : Infinity; };
  return { rows: rows.sort((a, b) => (shoot(a) === shoot(b) ? (a.name < b.name ? -1 : 1) : shoot(a) - shoot(b))).map((r) => ({ ...r, clips: r.clips.map(s.place) })), ticks: s.ticks, today: s.today };
}

/** Any rows of clips on a strip of their own. A row can be empty. Today is kept in view when it's near. */
export function scheduleRows(rows, now = Date.now()) {
  const clips = rows.flatMap((r) => r.clips); if (!clips.length) return null; const s = strip(clips, now); return { rows: rows.map((r) => ({ ...r, clips: r.clips.map(s.place) })), ticks: s.ticks, today: s.today };
}

function months(from, to) {
  const out = []; const d = new Date(from); d.setUTCDate(1);
  for (d.setUTCMonth(d.getUTCMonth() + 1); d.getTime() <= to; d.setUTCMonth(d.getUTCMonth() + 1)) out.push({ at: d.getTime(), label: MON[d.getUTCMonth()] + (d.getUTCMonth() === 0 ? ` ${d.getUTCFullYear()}` : '') });
  return out;
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Jan 15, 2027", from the date alone, so it never slips a day in another time zone. */
export function day(d) { const t = at(d); if (t === null) return ''; const x = new Date(t); return `${MON[x.getUTCMonth()]} ${x.getUTCDate()}, ${x.getUTCFullYear()}`; }

/** A first and last day said once: "Jan 15 to 17, 2027". */
export function span(a, b) {
  if (!b || day(a) === day(b)) return day(a);
  const x = new Date(at(a)); const y = new Date(at(b));
  if (x.getUTCFullYear() !== y.getUTCFullYear()) return `${day(a)} to ${day(b)}`;
  return `${MON[x.getUTCMonth()]} ${x.getUTCDate()} to ${x.getUTCMonth() === y.getUTCMonth() ? '' : `${MON[y.getUTCMonth()]} `}${y.getUTCDate()}, ${y.getUTCFullYear()}`;
}
