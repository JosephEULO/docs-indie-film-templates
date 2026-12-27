// The activity log without a screen: the entries under the day they happened, with a run of the same thing by the same person as one line.
import { baseOf } from '../../../web/src/lib/activity.js';
import { MONTHS, todayIs } from './dates.js';

const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const like = (a, b) => a.actor_id === b.actor_id && a.project_id === b.project_id && a.studio_id === b.studio_id && baseOf(a.action) === baseOf(b.action);
/** Newest first, as they came. Each run is a list, so the ones under the first can be opened. */
export function foldRows(rows) { const out = []; for (const r of rows) { const last = out.at(-1); if (last && like(last[0], r)) last.push(r); else out.push([r]); } return out; }
export function byDay(rows, now = new Date()) {
  const today = todayIs(now); const before = todayIs(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)); const days = [];
  for (const r of rows) {
    const d = new Date(r.at); const key = todayIs(d); let last = days.at(-1);
    if (last?.key !== key) { last = { key, rows: [], name: key === today ? 'Today' : key === before ? 'Yesterday' : `${WEEK[d.getDay()]}, ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}${d.getFullYear() === now.getFullYear() ? '' : `, ${d.getFullYear()}`}` }; days.push(last); }
    last.rows.push(r);
  }
  return days.map(({ key, name, rows: r }) => ({ key, name, runs: foldRows(r) }));
}
