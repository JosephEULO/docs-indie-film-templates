// The rules for the dates board (module 'dates_board'), shared by the server and the app: what a date can hold, and the steps of
// post-production in the order the work happens, from the assembly cut to the final lock.
export const STATES = { todo: 'To do', doing: 'Under way', done: 'Done' };
export const PAGE_IDS = ['story', 'prep', 'shoot', 'post', 'delivery'];
export const REMIND = [[0, 'On the day'], [1, 'The day before'], [3, '3 days before'], [7, 'A week before'], [14, '2 weeks before'], [30, '30 days before']];
/** Picture lock is one of the project's own days, so it's kept there and only shown between these. */
export const POST_STEPS = [['assembly', 'Assembly cut'], ['edit', 'Last edit pass'], ['lock', 'Picture lock'], ['effects', 'Effects and titles'], ['color', 'Color'], ['sound', 'Sound'], ['final', 'Final lock']];
export const PROJECT_DAYS = [['prep', 'Prep starts'], ['shootStart', 'First shoot day'], ['shootEnd', 'Last shoot day'], ['lock', 'Picture lock'], ['release', 'Release']];

/** A real day on the calendar, as 2027-02-28. */
export const isDay = (d) => { if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false; const t = new Date(`${d}T00:00:00Z`); return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d; };
const line = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** What someone sent, cleaned, and only the parts they sent. Throws the sentence to show them. */
export function cleanDate(b) {
  const out = {};
  if ('title' in b) { out.title = line(b.title, 120); if (!out.title) throw new Error('Say what\'s due, like "Send the rough cut to the composer".'); }
  if ('due' in b) { if (b.due && !isDay(b.due)) throw new Error('That isn\'t a day on the calendar.'); out.due = b.due || null; }
  if (PAGE_IDS.includes(b.page)) out.page = b.page;
  if ('note' in b) out.note = String(b.note ?? '').trim().slice(0, 1000);
  if ('who' in b) out.who = b.who ? String(b.who) : null;
  if (REMIND.some(([n]) => n === b.remind)) out.remind = b.remind;
  if (b.state in STATES) out.state = b.state;
  return out;
}
/** The post-production steps someone sent days for: '' takes a day away. */
export function cleanSteps(days) {
  const out = {};
  for (const [k, label] of POST_STEPS) if (days && k in days) { if (days[k] && !isDay(days[k])) throw new Error(`${label} isn't on a day that exists.`); out[k] = days[k] || null; }
  return out;
}
