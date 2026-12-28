// The dates board without a screen: what each card says, which lane it's in, how long is left, and post-production as a timeline.
import { POST_STEPS, STATES } from '../../../web/src/lib/datesBoard.js';
import { many } from './calls.js';
import { cash } from './money.js';
import { day } from './schedule.js';

const at = (d) => Date.parse(`${d}T00:00:00Z`); const DAY = 86400000;
export const daysLeft = (due, today) => Math.round((at(due) - at(today)) / DAY);
const list = (names, n) => (n > names.length ? `${names.join(', ')} and ${n - names.length} more` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);

/** Its name, and one line on what it is. A card the app reads from somewhere else says where that is. */
export function titleOf(d) {
  if (!d.auto) return d.title;
  if (d.auto === 'deliver') return d.what === 'offer' ? `Answer ${d.name || 'the offer'}` : d.name;
  if (d.auto === 'money') return d.what === 'pay' ? 'Pay the shares that are due' : `Send ${d.name || 'somebody'} their money report`;
  if (d.auto === 'send') return `Send the film to ${d.name}`;
  if (d.auto === 'festival') return { deadline: `Submit to ${d.name}`, hears: `${d.name} answers`, show: `Screening at ${d.name}`, ask: `${d.ask || 'Something they asked for'}, for ${d.name}` }[d.what];
  return { prep: 'Prep starts', shoot_start: 'First shoot day', shoot_end: 'Last shoot day', lock: 'Picture lock', release: 'Release', sheet: `Send the call sheet for day ${d.n}`, right: `${d.name} runs out`,
    copies: d.state === 'done' ? (d.what === 'scenes' ? 'Scenes sent to the cast' : `Copies sent to the ${d.crew ? 'crew' : 'cast'}`) : `Send ${list(d.names ?? [], d.n)} ${d.what === 'scenes' ? 'their scenes' : d.n > 1 ? 'their copies' : 'their copy'}` }[d.auto] ?? 'A date';
}
export function aboutOf(d) {
  if (!d.auto) return d.step ? 'A step of post-production.' : '';
  if (d.auto === 'sheet') return `Day ${d.n} shoots on ${day(d.on)}. It's off the board once the sheet goes out.`;
  if (d.auto === 'right') return 'From Chain of Title. Renew it there, and the day here moves with it.';
  if (d.auto === 'copies') return d.waits ? `Counted ${many(d.waits.days, 'day')} from ${d.waits.from === 'their scenes are cut' ? 'the day their scenes are cut' : d.waits.from}.${d.waits.maybe ? ` That's ${day(d.waits.maybe)} if the plan holds.` : ''}` : 'What their agreement promises. It\'s done here once the copies are sent from Cast & Crew.';
  if (d.auto === 'festival') return { deadline: `${d.fee ? `It costs ${cash(d.fee)} until this day. ` : ''}It's done here once you say it's sent, in Festivals.`, hears: 'The day they said they\'d answer.', show: `${[d.at, d.venue].filter(Boolean).join(', ')}${d.at || d.venue ? '. ' : ''}From Festivals.`, ask: 'They asked for it when they said yes. Tick it off in Festivals.' }[d.what];
  if (d.auto === 'deliver') return d.what === 'offer' ? 'This is the day they need to hear back about their offer. Only producers see it.' : 'From the checklist in Distribution. It\'s done here once it\'s done there.';
  if (d.auto === 'money') return d.what === 'pay' ? 'Their deal memos say shares are paid by this day. It comes off here once the payments are written down in Cash in, cash out.' : 'You promised this report. Say it\'s sent in Cash in, cash out, and the next one shows up here.';
  if (d.auto === 'send') return 'The day you picked in Send it out. It\'s done here once the film has gone.';
  if (d.auto === 'lock') return 'Copies owed to the cast can count from this day. It\'s done here once picture lock is logged in Cast & Crew.';
  if (d.auto === 'release') return 'It\'s done here once the release is logged in Cast & Crew.';
  return 'One of the project\'s own days.';
}
/** The short line under a card with no day: what it's waiting for. */
export const waitsOf = (d) => (d.waits ? (d.waits.maybe ? `About ${day(d.waits.maybe)}` : `${many(d.waits.days, 'day')} after ${d.waits.from === 'their scenes are cut' ? 'their scenes are cut' : d.waits.from}`) : 'No day yet');

/** A day that only arrives is done once it's behind us. */
export const isDone = (d, today) => d.state === 'done' || Boolean(d.passes && d.due < today);
export function countdown(d, today) {
  if (isDone(d, today)) return [d.doneOn ? `Done ${day(d.doneOn).replace(/, \d+$/, '')}` : 'Behind you', 'ok'];
  if (!d.due) return [waitsOf(d), 'quiet']; const n = daysLeft(d.due, today);
  if (n < 0) return [d.auto === 'right' ? `Ran out ${many(-n, 'day')} ago` : `${many(-n, 'day')} late`, 'bad'];
  const word = n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 70 ? `In ${n} days` : n < 730 ? `In ${Math.round(n / 7)} weeks` : `In ${Math.round(n / 365)} years`;
  return [word, n <= 3 ? 'warn' : n <= (d.remind ?? 7) ? 'soon' : 'quiet'];
}

const byDue = (a, b) => (a.due ?? '9').localeCompare(b.due ?? '9') || titleOf(a).localeCompare(titleOf(b));
const byDone = (a, b) => (b.doneOn ?? b.due ?? '').localeCompare(a.doneOn ?? a.due ?? '');
/** The lanes, left to right. By day, a card moves toward the left by itself as its day gets closer. */
export function lanesOf(cards, by, today) {
  const done = cards.filter((d) => isDone(d, today)).sort(byDone); const open = cards.filter((d) => !isDone(d, today)).sort(byDue); const left = (d) => (d.due ? daysLeft(d.due, today) : null);
  const lane = (id, name, test) => ({ id, name, cards: open.filter(test) }); const last = { id: 'done', name: STATES.done, cards: done };
  if (by === 'progress') return [lane('todo', STATES.todo, (d) => d.state !== 'doing'), lane('doing', STATES.doing, (d) => d.state === 'doing'), last];
  const late = lane('late', 'Late', (d) => d.due && left(d) < 0); const none = lane('none', 'No day yet', (d) => !d.due);
  return [...(late.cards.length ? [late] : []), lane('week', 'Next 7 days', (d) => d.due && left(d) >= 0 && left(d) <= 7), lane('month', 'Next 30 days', (d) => d.due && left(d) > 7 && left(d) <= 30), lane('later', 'Later', (d) => d.due && left(d) > 30), ...(none.cards.length ? [none] : []), last];
}
/** What letting a card go in a lane does: a change to save, `open` when it needs a day picked, or null when nothing would change. */
export function dropOn(d, lane, today) {
  if (d.auto) return null; const done = isDone(d, today);
  if (lane === 'done') return done ? null : { state: 'done' };
  if (lane === 'todo' || lane === 'doing') return !done && (d.state === 'doing') === (lane === 'doing') ? null : { state: lane };
  if (done) return { state: 'todo' };
  const now = lanesOf([d], 'day', today).find((l) => l.cards.length)?.id; return now === lane ? null : lane === 'none' ? { due: '' } : lane === 'late' ? null : { open: true };
}

/** The line at the top: what's late, then what's close, then the next one there is. */
export function leadOf(cards, today) {
  const open = cards.filter((d) => !isDone(d, today) && d.due).sort(byDue); const late = open.filter((d) => d.due < today); const soon = open.filter((d) => d.due >= today && daysLeft(d.due, today) <= 7);
  const cap = (n, w) => (n === 1 ? `One ${w}` : `${n} ${w}s`);
  if (late.length) return `${cap(late.length, 'date')} ${late.length === 1 ? 'is' : 'are'} late${soon.length ? `, and ${soon.length === 1 ? 'one more comes' : `${soon.length} more come`} in the next 7 days` : ''}.`;
  if (soon.length) return `${cap(soon.length, 'date')} ${soon.length === 1 ? 'comes' : 'come'} in the next 7 days. ${soon[0].due === today ? 'The first is today.' : ''}`.trim();
  return open.length ? `Nothing in the next 7 days. Next is ${titleOf(open[0])}, ${day(open[0].due)}.` : cards.length ? 'Nothing with a day is coming up.' : '';
}

/** Every open date by month, with today's place marked. Finished ones stay in their month, so the whole run can be read. */
export function monthsOf(cards, today) {
  const when = (d) => (isDone(d, today) ? d.doneOn ?? d.due : d.due); const out = [];
  for (const d of cards.filter(when).sort((a, b) => when(a).localeCompare(when(b)) || byDue(a, b))) { const k = when(d).slice(0, 7); if (out.at(-1)?.key !== k) out.push({ key: k, rows: [] }); out.at(-1).rows.push({ d, on: when(d) }); }
  let marked = false; for (const m of out) for (const r of m.rows) if (!marked && r.on >= today) { r.today = true; marked = true; }
  return out;
}

/** Post-production as clips: each step runs from the end of the one before it to its own day. */
export function postOf(cards, days = {}) {
  const day0 = days.shootEnd || days.shootStart || null; const steps = POST_STEPS.map(([id, name]) => { const d = cards.find((x) => (id === 'lock' ? x.auto === 'lock' : x.step === id)); return { id, name, card: d ?? null, due: d?.due ?? null }; });
  let from = day0 ? at(day0) + DAY : null; let last = null; const rows = []; const mixed = [];
  for (const s of steps) {
    if (!s.due) { rows.push({ ...s, clip: null }); continue; } const to = at(s.due) + DAY; if (last && s.due < last.due) mixed.push(`${s.name} is before ${last.name.toLowerCase()}`);
    rows.push({ ...s, clip: { from: from !== null && from < to ? from : to - DAY, to } }); from = to; if (!last || s.due >= last.due) last = s;
  }
  return { rows, set: steps.filter((s) => s.id !== 'lock' && s.due).length, mixed };
}
export const draftOf = (d, page) => ({ title: d?.title ?? '', due: d?.due ?? '', page: d?.page || page || 'prep', note: d?.note ?? '', who: d?.who ?? '', remind: d?.remind ?? 7, state: d?.state ?? 'todo' });
