// Rates, timecards, expenses and the budget without a screen: what each state is called, a day drawn as a clip on a clock, and the words
// around the numbers. The maths itself is the server's own file, so an estimate here is the figure the producer sees.
import { computeDay, DEFAULT_RULES, fmtMoney, parseMoney } from '../../../worker/src/pay.js';
import { clock } from './calls.js';
import { todayIs } from './dates.js';
import { span } from './schedule.js';

export { addDays, BUDGET_CATEGORIES, computeDay, DEFAULT_RULES, payForDay, weekStart } from '../../../worker/src/pay.js';
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** "$1,200" for whole dollars, "$86.40" otherwise. */
export const cash = (cents) => fmtMoney(cents).replace(/\.00$/, '');
export const boxed = (cents) => (cents ? (cents / 100).toFixed(2) : '');
/** Hours as payroll writes them: 570 minutes is "9.5 h". */
export const hrs = (min) => `${Number(((min || 0) / 60).toFixed(2))}\u00a0h`; // a space that never breaks across lines

export const CARD_STATE = { draft: ['Draft', ''], submitted: ['Waiting', 'warn'], dept_approved: ['Department approved', 'info'], approved: ['Approved', 'ok'], rejected: ['Sent back', 'bad'] };
export const EXPENSE_STATE = { submitted: ['Waiting', 'warn'], approved: ['Approved', 'ok'], rejected: ['Sent back', 'bad'], reimbursed: ['Paid back', 'ok'] };
export const FILTERS = [['waiting', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Sent back'], ['all', 'All']];
const IN = { waiting: ['submitted', 'dept_approved'], approved: ['approved', 'reimbursed'], rejected: ['rejected'] };
export const only = (list, filter) => (filter === 'all' ? list : list.filter((x) => IN[filter].includes(x.status)));
export const isWaiting = (x) => IN.waiting.includes(x.status);
export const PAID_WITH = [['petty_cash', 'Petty cash'], ['company_card', 'Company card'], ['own_money', 'Own money']];
export const paidWith = (e) => `${PAID_WITH.find(([k]) => k === e.paidWith)?.[1] ?? ''}${e.holderName ? `, ${e.holderName}` : ''}`;
const UNIT = { hour: 'an hour', day: 'a day', week: 'a week', flat: 'flat, once' };
export const RATE_UNITS = [['hour', 'Per hour'], ['day', 'Per day'], ['week', 'Per week (5 days)'], ['flat', 'Flat fee for the job']];
export const KIT_UNITS = [['day', 'Per day used'], ['week', 'Per week (5 days)'], ['flat', 'Flat, once']];
export function rateLine(r) { return !r ? '' : r.deferred ? 'No cash rate (deferred)' : `${cash(r.rateCents)} ${UNIT[r.rateUnit]}`; }
export const kitLine = (r) => (r?.kitCents ? `${cash(r.kitCents)} ${UNIT[r.kitUnit]}` : '');
export const rateDates = (r) => (r?.startDate && r.endDate ? span(r.startDate, r.endDate) : r?.startDate ? `From ${span(r.startDate)}` : r?.endDate ? `Until ${span(r.endDate)}` : '');
export const rateState = (p) => (!p.rate ? ['Not set', ''] : p.rate.accepted ? ['Accepted', 'ok'] : [p.linked ? 'Waiting for them' : 'They haven\'t joined yet', 'warn']);
export const jobOf = (p) => p.role || (p.kind === 'actor' ? 'Cast' : 'Crew');

const roll = (t, call) => (t == null ? null : t < call ? t + 1440 : t);
/** One day's hours as clips from call to wrap: regular time, then time and a half, then double time, with a gap for each meal. */
export function clipsOf(card) {
  if (!card.hours) return [];
  const { call } = card; const end = roll(card.wrap, call); const meals = [[card.meal1Out, card.meal1In], [card.meal2Out, card.meal2In]].filter(([a]) => a != null).map(([a, b]) => [roll(a, call), roll(b, call)]);
  const runs = []; let at = call; for (const [a, b] of meals) { runs.push(['work', at, a], ['meal', a, b]); at = b; } runs.push(['work', at, end]);
  const bands = [['regular', card.hours.regularMin], ['half', card.hours.ot15Min], ['double', card.hours.ot2Min]]; const out = []; let b = 0; let left = bands[0][1];
  for (const [kind, from, to] of runs) {
    if (kind === 'meal') { out.push({ kind, from, to }); continue; }
    for (let t = from; t < to;) { while (left <= 0 && b < 2) left = bands[++b][1]; const stop = b === 2 ? to : Math.min(to, t + left); out.push({ kind: bands[b][0], from: t, to: stop }); left -= stop - t; t = stop; }
  }
  return out;
}
/** One clock for every day in a list, so a long day looks longer than a short one. Marks every three hours, or six when it runs long. */
export function axisOf(cards) {
  const all = cards.flatMap(clipsOf); if (!all.length) return null;
  const from = Math.floor(Math.min(...all.map((x) => x.from)) / 180) * 180; const to = Math.ceil(Math.max(...all.map((x) => x.to)) / 180) * 180; const step = to - from > 1080 ? 360 : 180; const marks = [];
  for (let t = Math.ceil(from / step) * step; t < to; t += step) marks.push({ at: (t - from) / (to - from), label: clock(t).replace(':00', '') });
  return { from, to, marks };
}
export const place = (clip, axis) => ({ left: (clip.from - axis.from) / (axis.to - axis.from), width: (clip.to - clip.from) / (axis.to - axis.from) });
export function dayLine(card) {
  const h = card.hours; if (!h) return card.problem || '';
  return [`${clock(card.call)} to ${clock(card.wrap)}`, `${hrs(h.workedMin)} worked`, h.ot15Min + h.ot2Min > 0 && `${hrs(h.ot15Min + h.ot2Min)} overtime`, h.mealPenalties > 0 && many(h.mealPenalties, 'meal penalty', 'meal penalties')].filter(Boolean).join(', ');
}
/** Newest day first, each with its people. */
export function byDay(cards) { const days = [...new Set(cards.map((c) => c.workDate))].sort().reverse(); return days.map((d) => [d, cards.filter((c) => c.workDate === d)]); }
export const weekName = (w, addDays) => span(w, addDays(w, 6));

export function cardsLine(cards, canApprove) {
  const w = cards.filter(isWaiting); if (!cards.length) return 'No timecards yet. Cast and crew enter their hours on their own My work page, once they\'ve signed.';
  if (!w.length) return 'Every timecard has been answered.';
  return `${many(w.length, 'timecard is', 'timecards are')} waiting${canApprove ? ` for you, about ${cash(w.reduce((t, c) => t + (c.pay?.grossCents ?? 0), 0))} in all` : ''}.`;
}
export function ratesLine(people) {
  const none = people.filter((p) => !p.rate).length; const wait = people.filter((p) => p.rate && !p.rate.accepted).length; if (!people.length) return 'Add your cast and crew first, then set their rates here.';
  return [none && `${many(none, 'person has', 'people have')} no rate yet`, wait && `${many(wait, 'person hasn\'t', 'people haven\'t')} accepted theirs`].filter(Boolean).join(', and ').concat('.').replace(/^\.$/, 'Every rate is set and accepted.');
}
export function expensesLine({ totals, expenses, canApprove }) {
  if (!expenses.length) return 'Nothing spent yet.';
  const w = expenses.filter((e) => e.status === 'submitted').length; const parts = [w ? `${many(w, 'expense is', 'expenses are')} waiting${canApprove ? ' for you' : ' for approval'}, ${cash(totals.waitingCents)} in all` : 'Nothing is waiting', totals.toReimburseCents > 0 && `${cash(totals.toReimburseCents)} ${canApprove ? 'to pay back' : 'coming back to you'}`].filter(Boolean);
  return `${parts.join('. ')}.`;
}
export function budgetLine({ totals: t }) {
  if (!t.plannedCents && !t.actualCents) return 'No budget yet. Start with the few things you know will cost money.';
  if (!t.plannedCents) return `${cash(t.actualCents)} spent, and nothing planned yet.`;
  return `${cash(t.actualCents)} spent of ${cash(t.plannedCents)} planned. ${t.remainingCents < 0 ? `${cash(-t.remainingCents)} over.` : `${cash(t.remainingCents)} left.`}`;
}
/** How a budget bar is cut up, against the longest one on the screen: the plan, what's spent inside it, and what ran past it. */
export function barOf(x, scale) { const of = (n) => (scale > 0 ? Math.max(0, n) / scale : 0); return { plan: of(x.plannedCents), spent: of(Math.min(x.actualCents, x.plannedCents)), over: of(x.actualCents - x.plannedCents) }; }
export const scaleOf = (categories) => Math.max(0, ...categories.map((c) => Math.max(c.plannedCents, c.actualCents)));
export function floatParts(b) { const out = b.issuedCents || 1; return [['spent', b.spentCents], ['waiting', b.pendingCents], ['back', b.returnedCents], ['left', Math.max(0, b.balanceCents - b.pendingCents)]].map(([k, n]) => [k, n, Math.min(1, n / out)]); }

// The boxes on each form, empty or filled from what's saved.
export const rateDraft = (r) => ({ deferred: r?.deferred ?? false, rate: r && !r.deferred ? boxed(r.rateCents) : '', rateUnit: r?.rateUnit ?? 'day', kit: boxed(r?.kitCents), kitUnit: r?.kitUnit ?? 'day', startDate: r?.startDate ?? '', endDate: r?.endDate ?? '', note: r?.note ?? '', budgetLineId: r?.budgetLineId ?? '' });
export const expenseDraft = (e, start = {}) => (e ? { spentOn: e.spentOn, vendor: e.vendor, amount: boxed(e.amountCents), category: e.category, budgetLineId: e.budgetLineId ?? '', paidWith: e.paidWith, holder: e.holderKey ?? '', receiptUrl: e.receiptUrl, noReceipt: !e.receiptUrl, noReceiptReason: e.noReceiptReason, tags: e.tags.join(', '), description: e.description }
  : { spentOn: todayIs(), vendor: '', amount: '', category: 'Other', budgetLineId: '', paidWith: 'company_card', holder: '', receiptUrl: '', noReceipt: false, noReceiptReason: '', tags: '', description: '', ...start });
export const expenseBody = (f) => ({ ...f, receiptUrl: f.noReceipt ? '' : f.receiptUrl.trim(), noReceiptReason: f.noReceipt ? f.noReceiptReason : '' });
/** What an expense still needs before it can go, in the order the form asks for it. */
export const expenseNeeds = (f, picksHolder) => (!(parseMoney(f.amount) > 0) ? 'the amount' : f.vendor.trim().length < 2 ? 'where you spent it' : picksHolder && f.paidWith === 'petty_cash' && !f.holder ? 'whose petty cash it was' : f.noReceipt ? (f.noReceiptReason.trim().length < 3 ? 'why there\'s no receipt' : '') : /^https:\/\/\S+\.\S+/.test(f.receiptUrl.trim()) ? '' : 'a link to the receipt');
const TIMES = ['call', 'meal1Out', 'meal1In', 'meal2Out', 'meal2In', 'wrap'];
export const hoursDraft = (card) => ({ workDate: card?.workDate ?? todayIs(), ...Object.fromEntries(TIMES.map((k) => [k, card ? roll(card[k], card.call) : null])), second: card?.meal2Out != null, kitUsed: card?.kitUsed ?? false, note: card?.note ?? '' });
/** A day's hours the way the server reads them: minutes on a 24-hour clock, and no second meal unless there was one. */
export const hoursOf = (f) => Object.fromEntries(TIMES.map((k) => [k, f[k] == null || (!f.second && k.startsWith('meal2')) ? null : ((f[k] % 1440) + 1440) % 1440]));
export function hoursNow(f, rules = DEFAULT_RULES) { const t = hoursOf(f); if (t.call === null || t.wrap === null) return null; const calc = computeDay(t, rules); return calc.error ? { error: calc.error } : { calc, card: { ...t, hours: calc } }; }
export const rulesDraft = (r) => ({ ot1: String(r.ot1AfterMin / 60), ot2: String(r.ot2AfterMin / 60), meal: String(r.mealAfterMin / 60), penalty: (r.mealPenaltyCents / 100).toFixed(2) });
export const rulesBody = (f) => ({ ot1AfterMin: Math.round(Number(f.ot1) * 60), ot2AfterMin: Math.round(Number(f.ot2) * 60), mealAfterMin: Math.round(Number(f.meal) * 60), mealPenalty: f.penalty });
