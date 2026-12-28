// The two budgets as they're worked on (module 'two_budgets'): the draft the screen and its panel share, and the words for a line. The
// rules and the adding up are in web/src/lib/twoBudgets.js, shared with the server.
import * as T from '../../../web/src/lib/twoBudgets.js';
import { parseMoney } from '../../../worker/src/pay.js';
import { cash } from './money.js';
import { makeShared } from './plan.js';

const KEPT = { part: 'budget', clean: T.cleanBudget, changes: T.changesIn, merge: T.mergeBudgets };
/** `api` is { get, put }, handed in so it can be tested without a server. */
export function makeBudgets(projectId, { get, put, ...timers }) { const at = `/api/projects/${projectId}/budgets`; return makeShared(KEPT, { load: () => get(at), send: (b) => put(at, b), ...timers }); }

const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** What's in a price box. An empty box is a price nobody knows yet, and 0 is a price. */
export const priceIn = (t) => { const v = String(t).trim(); if (!v) return null; const n = parseMoney(v); return n === null || n < 0 ? undefined : n; };
export const priceBox = (cents) => (cents === null ? '' : (cents / 100).toFixed(2).replace(/\.00$/, ''));
/** How many days, in halves. Empty means it follows the schedule. */
export const timesIn = (t) => { const v = String(t).trim(); if (!v) return null; const n = Number(v); return Number.isFinite(n) && n > 0 && n <= 999 ? Math.round(n * 2) / 2 : undefined; };
export const countIn = (t) => { const n = Number(String(t).trim()); return Number.isInteger(n) && n >= 1 && n <= 999 ? n : undefined; };

/** "2 people, 3 days at $250", "4 weeks at $900", "Once, $400" */
export function mathOf(l, shoot) {
  if (l.rate === 0) return 'No charge'; const n = T.timesOf(l, shoot); const each = l.count > 1 ? `${l.count} of them` : '';
  const run = l.unit === 'flat' ? '' : many(n, l.unit); const at = l.rate === null ? '' : cash(l.rate); const what = [each, run].filter(Boolean).join(', ');
  return at ? (what ? `${what} at ${at}` : at) : what || 'Paid once';
}
export const basis = (shoot) => ({ schedule: `Priced for ${many(shoot.days, 'shoot day')}, from the schedule.`, dates: `Priced for ${many(shoot.days, 'shoot day')}, from the shoot dates. Once the schedule is laid out, each person and place is priced for the days they're needed.`, guess: `Priced for ${many(shoot.days, 'shoot day')}, guessed from the length of the script. Lay out the schedule and it follows that instead.` })[shoot.from];
/** Said once at the top, so an unfinished budget is never read as a finished one. */
export function stateLine(t, n) {
  if (!n) return ''; const bits = [t.noPrice && `${many(t.noPrice, 'line')} ${t.noPrice === 1 ? 'needs' : 'need'} a full price`, t.open && `${many(t.open, 'line')} ${t.open === 1 ? 'needs' : 'need'} an answer for the B budget`].filter(Boolean);
  return bits.length ? `Not finished: ${bits.join(', and ')}.` : 'Every line has a price and an answer.';
}
/** The answers a line can have. Work is paid or not paid, and that isn't said the way having a lamp is. */
export const answersFor = (l) => (T.isWork(l) ? [['full', 'Full price'], ['price', 'A lower rate'], ['have', 'No cash'], ['without', 'Do without']] : [['full', 'Full price'], ['price', 'Our price'], ['have', 'We have it'], ['without', 'Do without']]);
export function answerLine(l) {
  if (T.isOpen(l) || l.rate === 0) return ''; if (l.b === 'full') return 'Full price'; if (l.b === 'without') return 'Doing without'; if (l.b === 'price') return `${T.isWork(l) ? 'Working for' : 'Paying'} ${cash(l.ours)}${l.unit === 'flat' ? '' : ` ${T.UNITS[l.unit]}`}`;
  return T.isWork(l) ? `No cash${l.have ? `: ${l.have}` : ''}` : l.have ? `You have it: ${l.have}` : 'You have it';
}
/** The next line somebody still has to look at, after this one and then from the top. */
export function nextOpen(now, id) { const list = T.CATEGORIES.flatMap((k) => now.lines.filter((l) => l.cat === k)); const at = list.findIndex((l) => l.id === id); return [...list.slice(at + 1), ...list.slice(0, Math.max(0, at))].find((l) => l.rate === null || T.isOpen(l)) ?? null; }
