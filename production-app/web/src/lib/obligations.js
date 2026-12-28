// Cash in, cash out, and who is owed (module 'obligations'), shared by the server, the app and the preview. It writes down what a film earned,
// what it cost and what was paid, and works out who the next dollar belongs to. The order comes from the words of the two agreements:
//   1  what it cost to make comes back first
//   2  then the investment option (what they put in and 30%), "first monies paid after production costs have been recouped"
//   3  then deferred pay, "payable upon recoupment of production costs"
//   4  then "marketing, and distribution expenses are deducted"
//   5  then shares of the net profit that's left
// It's a guide. The papers people signed decide, and nobody has confirmed the order for a film yet. Nothing here moves money.
import { linkOf } from './casting.js';
import { newId } from './marketing.js';
import { mergeFields, same } from './storyPlan.js';

export { linkOf };
export const LIMITS = { came: 500, went: 500, paid: 2000, held: 400, reports: 60, sent: 80, name: 120, line: 200, link: 500, note: 2000, money: 100000000000 };
const line = (v, max = LIMITS.line) => String(v ?? '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); const words = (v, max = LIMITS.note) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').slice(0, max);
const one = (v, l) => (l.some(([k]) => k === v) ? v : ''); const idOf = (v) => String(v ?? '').replace(/[^\w-]/g, '').slice(0, 60); const day = (v) => { const t = String(v ?? ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return ''; const d = new Date(`${t}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t ? t : ''; };
const whole = (v, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0; }; const pct = (v) => { const n = Math.round(Number(v) * 100) / 100; return Number.isFinite(n) && n > 0 ? Math.min(n, 100) : 0; };
const rows = (v, max, make, k) => { const ids = new Set(); return v.slice(0, max).filter((x) => x && typeof x === 'object').map((x) => { let id = idOf(x.id) || newId(k); while (ids.has(id)) id = `${id}x`; ids.add(id); return { id, ...make(x) }; }); };

/** `earned` is money the film made. The rest is money somebody gave it, which isn't profit and isn't shared. */
export const FROM = [['deal', 'A distributor or sales agent', true], ['platform', 'Streaming, downloads or ads', true], ['screening', 'Tickets and screenings', true], ['license', 'Television, a school or an airline', true], ['prize', 'A prize', true], ['other', 'Something else the film earned', true], ['invested', 'Put in, to be paid back', false], ['gift', 'A grant, a gift or crowdfunding', false]];
export const FOR = [['make', 'Making the film'], ['release', 'Marketing and distribution']];
export const HOW = [['', 'Not said'], ['bank', 'Bank transfer'], ['check', 'Check'], ['app', 'A payment app'], ['cash', 'Cash'], ['payroll', 'Through payroll'], ['work', 'In work, not money']];
export const EVERY = [['once', 'Once'], ['quarterly', 'Every three months'], ['semi-annually', 'Twice a year'], ['annually', 'Once a year']];
export const STEPS = [
  { id: 'costs', name: 'What it cost to make', short: 'Costs back', say: 'This comes back before anyone is paid from what the film earns.' },
  { id: 'first', name: 'People who invested', short: 'Investors', say: 'What they put in and what was promised on top. Cast and crew who took the investment option are here too.' },
  { id: 'deferred', name: 'Deferred pay', short: 'Deferred', say: 'Pay people agreed to wait for.' },
  { id: 'release', name: 'Marketing and distribution', short: 'Marketing', say: 'What was spent getting the film seen comes off before the profit is shared.' },
  { id: 'share', name: 'Shares of the profit', short: 'Profit', say: 'What\'s left, split by the percentages in each deal memo.' },
];
const PAYS = [['costs'], ['first'], ['deferred'], ['share'], ['work']];

export const EMPTY = { came: [], went: [], paid: [], held: [], reports: [] }; export const FIELDS = Object.keys(EMPTY);
export const NAMES = { came: 'the money in', went: 'the money out', paid: 'the payments', held: 'who\'s left out of the count', reports: 'the reports' };
const cleanCame = (m) => { const from = one(m.from, FROM) || 'other'; const back = from === 'invested'; return { on: day(m.on), who: line(m.who, LIMITS.name), from, offer: idOf(m.offer), cents: whole(m.cents, LIMITS.money), more: back ? pct(m.more) : 0, share: back ? pct(m.share) : 0, link: line(m.link, LIMITS.link), note: words(m.note) }; };
const cleanWent = (m) => ({ on: day(m.on), who: line(m.who, LIMITS.name), what: line(m.what), for: one(m.for, FOR) || 'make', cents: whole(m.cents, LIMITS.money), link: line(m.link, LIMITS.link), note: words(m.note) });
const cleanPaid = (m) => ({ on: day(m.on), who: idOf(m.who), name: line(m.name, LIMITS.name), step: one(m.step, PAYS) || 'share', cents: whole(m.cents, LIMITS.money), how: one(m.how, HOW), link: line(m.link, LIMITS.link), note: words(m.note), got: day(m.got) });
const cleanHeld = (m) => ({ note: words(m.note, 600) });
const cleanReport = (m) => ({ who: line(m.who, LIMITS.name), every: one(m.every, EVERY) || 'quarterly', next: day(m.next), note: words(m.note, 600), sent: rows(Array.isArray(m.sent) ? m.sent : [], LIMITS.sent, (s) => ({ on: day(s.on), upTo: day(s.upTo) }), 's') });
const MAKE = { came: [cleanCame, 'm'], went: [cleanWent, 'w'], paid: [cleanPaid, 'p'], held: [cleanHeld, 'h'], reports: [cleanReport, 'r'] };
export function cleanMoney(b) {
  const out = {};
  for (const k of FIELDS) if (k in b) { if (!Array.isArray(b[k])) throw new Error('That isn\'t a list this can keep.'); if (b[k].length > LIMITS[k]) throw new Error(`There's room for ${LIMITS[k]} here.`); out[k] = rows(b[k], LIMITS[k], ...MAKE[k]); }
  return out;
}
/** "I got it" comes from the person who was paid and nobody else. Changing the payment takes it back. */
export const keepGot = (paid, was) => { const had = new Map(was.map((p) => [p.id, p])); return paid.map((p) => { const o = had.get(p.id); return { ...p, got: o && o.cents === p.cents && o.who === p.who && o.step === p.step && o.on === p.on ? o.got : '' }; }); };
export const changesIn = (from, to) => Object.fromEntries(FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]]));
export const mergeMoney = (from, mine, theirs) => mergeFields({ fields: FIELDS, byId: FIELDS }, from, mine, theirs);
export const blank = (part, more = {}) => { const [make, k] = MAKE[part]; return { id: newId(k), ...make(more) }; };
export const setIn = (now, part, id, more) => ({ [part]: now[part].map((x) => (x.id === id ? { ...x, ...more } : x)) }); export const dropIn = (now, part, id) => ({ [part]: now[part].filter((x) => x.id !== id) });
export const word = (l, v) => l.find(([k]) => k === v)?.[1] ?? '';
export const earned = (m) => Boolean(FROM.find(([k]) => k === m.from)?.[2]);

// --- what somebody was promised ---------------------------------------------------------------------------------------------------------------
const cents = (dollars) => whole(Number(dollars) * 100, LIMITS.money); const pctWord = (n) => `${Number(n.toFixed(2))}%`;
/** What one deal memo promises in money or work, in the words of its agreement. A day rate is paid through Rates & Timecards. */
export function promisesOf(kind, deal = {}) {
  const has = (k) => (deal.compensation ?? []).includes(k); const out = []; const late = cents(deal.deferredAmount);
  if (has('investment')) { const put = kind === 'crew' ? cents(deal.totalContribution) : late; out.push({ step: 'first', cents: Math.round(put * 1.3), put, more: 30 }); }
  if (has('deferred') && !(kind !== 'crew' && has('investment'))) out.push({ step: 'deferred', cents: late });   // for an actor the investment is the deferred pay, so it's counted once
  if (has('ownership_equity')) out.push({ step: 'share', pct: pct(deal.equityPct), as: 'own' });
  if (has('profit')) out.push({ step: 'share', pct: pct(deal.profitPct), as: 'profit' });
  if (has('work_exchange')) out.push({ step: 'work', what: line(deal.workExchange, 400) });
  return out;
}
export const promiseWord = (p, cash) => ({
  first: () => (p.top ? `${cash(p.cents)} on top (${pctWord(p.more)})` : p.put ? `${cash(p.cents)}: the ${cash(p.put)} they put in${p.more ? ` and ${pctWord(p.more)} on top` : ''}` : 'An investment, with no amount in the deal memo yet'), costs: () => `${cash(p.cents)} to pay back`,
  deferred: () => (p.cents ? `${cash(p.cents)} deferred` : 'Deferred pay, with no amount in the deal memo yet'), share: () => (p.pct ? `${pctWord(p.pct)} ${p.as === 'own' ? 'ownership' : 'of the profit'}` : 'A share, with no percentage in the deal memo yet'),
  work: () => (p.what ? `Work in return: ${p.what}` : 'Work in return'),
}[p.step])();
/** The same promise, said to the person it was made to. */
export const promiseToYou = (p, cash) => ({
  first: () => (p.put ? `${cash(p.cents)}. That's the ${cash(p.put)} you put in, with ${pctWord(p.more)} on top. It's paid first, once the film has earned back what it cost to make.` : 'An investment in the film. Your deal memo has no amount yet.'),
  deferred: () => (p.cents ? `${cash(p.cents)} deferred. It's paid once the film has earned back what it cost to make.` : 'Deferred pay. Your deal memo has no amount yet.'),
  share: () => (p.pct ? `${pctWord(p.pct)} ${p.as === 'own' ? 'ownership of the film' : 'of the film\'s profit'}. It's paid from what's left once the costs and deferred pay are covered.` : 'A share of the film. Your deal memo has no percentage yet.'),
  work: () => `Work in return${p.what ? `: ${p.what}` : ''}.`,
}[p.step])();

// --- who the next dollar belongs to -------------------------------------------------------------------------------------------------------------
/** Splits `pot` over amounts by their size, to the cent, so the parts always add up. */
export function shareOut(pot, amounts) {
  const all = amounts.reduce((t, n) => t + n, 0); if (!all) return amounts.map(() => 0); if (pot >= all) return [...amounts];
  const raw = amounts.map((n) => (pot * n) / all); const out = raw.map(Math.floor); let left = pot - out.reduce((t, n) => t + n, 0);
  for (const i of raw.map((n, k) => [n - out[k], k]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(([, k]) => k)) { if (left <= 0) break; out[i] += 1; left -= 1; } return out;
}
const sum = (l, of) => l.reduce((t, x) => t + of(x), 0);
/** Everybody who was promised something: signed cast and crew from their deal memos, and whoever put money in. */
export function owedPeople(now, found) {
  const held = new Map(now.held.map((h) => [h.id, h])); const list = found.people.map((p) => ({ id: p.id, name: p.name, job: p.job, kind: p.kind, signed: p.signed, schedule: p.schedule ?? '', promises: p.promises })).filter((p) => p.promises.length);
  for (const m of now.came) if (m.from === 'invested') list.push({ id: m.id, name: m.who || 'Somebody without a name', job: 'Put money in', kind: 'investor', signed: true, schedule: '', promises: [{ step: 'costs', cents: m.cents }, ...(m.more ? [{ step: 'first', cents: Math.round((m.cents * m.more) / 100), put: 0, more: m.more, top: true }] : []), ...(m.share ? [{ step: 'share', pct: m.share, as: 'profit' }] : [])] });
  return list.map((p) => ({ ...p, held: held.get(p.id) ?? null, counts: p.signed && !held.has(p.id) }));
}
/**
 * Runs what the film earned down the five steps. `earnedCents` tries another number without writing anything down.
 * When a step can't be paid in full, everybody in it gets the same part of what they're owed. The papers don't say, so that's a guess too.
 */
export function split(now, found, earnedCents = null) {
  const came = sum(now.came.filter(earned), (m) => m.cents); const gifts = sum(now.came.filter((m) => m.from === 'gift'), (m) => m.cents); const put = sum(now.came.filter((m) => m.from === 'invested'), (m) => m.cents);
  const own = (k) => sum(now.went.filter((m) => m.for === k), (m) => m.cents); const make = own('make') + (found.spent?.make ?? 0); const release = own('release') + (found.spent?.release ?? 0);
  const people = owedPeople(now, found); const on = people.filter((p) => p.counts); const lines = on.flatMap((p) => p.promises.filter((q) => q.step !== 'work').map((q) => ({ ...q, who: p.id, now: 0 })));
  let pot = earnedCents ?? came; const steps = [];
  for (const s of STEPS) {
    const mine = lines.filter((l) => l.step === s.id); let need; let got;
    if (s.id === 'costs') { need = Math.max(make - gifts, put, 0); got = Math.min(pot, need); shareOut(Math.min(got, put ? Math.round((got * put) / need) : 0), mine.map((l) => l.cents)).forEach((n, i) => { mine[i].now = n; }); }
    else if (s.id === 'release') { need = release; got = Math.min(pot, need); }
    else if (s.id === 'share') { const all = sum(mine, (l) => l.pct); need = pot; got = pot; const over = Math.max(100, all); mine.forEach((l) => { l.now = Math.floor((pot * l.pct) / over); }); steps.push({ ...s, need, got, pct: Math.round(all * 100) / 100, people: mine.length, kept: pot - sum(mine, (l) => l.now), over: all > 100 }); continue; }
    else { need = sum(mine, (l) => l.cents); got = Math.min(pot, need); shareOut(got, mine.map((l) => l.cents)).forEach((n, i) => { mine[i].now = n; }); }
    steps.push({ ...s, need, got, people: mine.length }); pot -= got;
  }
  const gave = (id, step) => sum(now.paid.filter((p) => p.who === id && p.step === step), (p) => p.cents); const seen = new Set();
  const who = people.map((p) => { const by = p.promises.map((q) => { const l = lines.find((x) => x.who === p.id && x.step === q.step && x.as === q.as); const key = `${p.id} ${q.step}`; const paid = seen.has(key) ? 0 : gave(p.id, q.step); seen.add(key); return { ...q, now: l?.now ?? 0, paid }; }); return { ...p, promises: by, due: sum(by, (q) => q.now), paid: sum(now.paid.filter((x) => x.who === p.id), (x) => x.cents), done: by.some((q) => q.step === 'work') && now.paid.some((x) => x.who === p.id && x.step === 'work') }; })
    .map((p) => { const steps5 = STEPS.map((s) => Math.max(0, sum(p.promises.filter((q) => q.step === s.id), (q) => q.now) - sum(p.promises.filter((q) => q.step === s.id), (q) => q.paid))); return { ...p, owed: sum(steps5, (n) => n) }; });
  const inAll = sum(now.came, (m) => m.cents); const paidOut = sum(now.paid.filter((p) => p.step !== 'work'), (p) => p.cents); const outAll = make + release + paidOut;
  return { earned: came, gifts, put, make, release, inAll, outAll, paidOut, bank: inAll - outAll, steps, who, owed: sum(who, (p) => p.owed), at: steps.find((s) => s.id !== 'share' && s.got < s.need)?.id ?? 'share' };
}
/** What somebody was paid whose name isn't on the list any more, so a payment never disappears from the count. */
export const paidElsewhere = (now, list) => now.paid.filter((p) => !list.some((x) => x.id === p.who));
const leftIn = (p, step) => { const l = p.promises.filter((q) => q.step === step); return sum(l, (q) => q.now) - sum(l, (q) => q.paid); };
export const suggest = (p) => { const s = STEPS.find((x) => leftIn(p, x.id) > 0); return s ? { step: s.id, cents: leftIn(p, s.id) } : { step: p.promises[0]?.step ?? 'share', cents: 0 }; };

/** What a payment was for, in a few words. */
export const paidFor = (step) => (step === 'work' ? 'Work in return' : step === 'costs' ? 'Money they put in' : STEPS.find((s) => s.id === step)?.name ?? '');
/** What to know before paying anyone, plainly. */
export function headsUp(now, found, s) {
  const out = []; const late = s.who.filter((p) => p.owed > 0 && p.kind !== 'investor').length; const share = s.steps.find((q) => q.id === 'share');
  if (share.over) out.push([`The shares add up to ${pctWord(share.pct)}. A film only has 100% to give, so each one is counted smaller here. Settle it with a lawyer before you pay anyone.`, 'bad']);
  else if (share.pct > 50) out.push([`You've given away ${pctWord(share.pct)} of the profit.`, 'warn']);
  if (s.owed > Math.max(0, s.bank) && s.owed > 0 && late) out.push(['There\'s more owed than there is left. Check that everything that came in is written down.', 'warn']);
  if (!found.spent) out.push(['Expenses and Timecards are off for this project, so type in what the film cost.', '']);
  const blankOnes = s.who.filter((p) => p.kind !== 'investor' && p.promises.some((q) => ('cents' in q && !q.cents) || ('pct' in q && !q.pct))); if (blankOnes.length) out.push([`${blankOnes.length === 1 ? `${blankOnes[0].name}'s deal memo` : `${blankOnes.length} deal memos`} ${blankOnes.length === 1 ? 'has' : 'have'} a promise with no number in it.`, 'warn']);
  return out;
}

// --- the days ---------------------------------------------------------------------------------------------------------------------------------
const ENDS = { quarterly: ['03-31', '06-30', '09-30', '12-31'], 'semi-annually': ['06-30', '12-31'], annually: ['12-31'] };
/** The end of the stretch a day falls in, which is when a share that's paid by the quarter, half or year comes up. */
export const endOf = (schedule, on) => { if (!ENDS[schedule] || !on) return ''; const y = on.slice(0, 4); return `${y}-${ENDS[schedule].find((e) => e >= on.slice(5))}`; };
export function after(every, on) { const m = { quarterly: 3, 'semi-annually': 6, annually: 12 }[every]; if (!m || !on) return ''; const [y, mo, d] = on.split('-').map(Number); const last = new Date(Date.UTC(y, mo - 1 + m + 1, 0)).getUTCDate(); const end = new Date(Date.UTC(y, mo, 0)).getUTCDate() === d; const t = new Date(Date.UTC(y, mo - 1 + m, end ? last : Math.min(d, last))); return t.toISOString().slice(0, 10); }
export const SENT = (r, on, upTo) => ({ sent: [{ id: newId('s'), on, upTo }, ...r.sent].slice(0, LIMITS.sent), next: after(r.every, r.next || on) });
/** Reports to send, and the day shares come up, for the dates board and the dashboard. */
export function daysOf(now, found) {
  const out = now.reports.filter((r) => r.next).map((r) => ({ key: r.id, on: r.next, what: 'report', name: r.who })); const last = now.came.filter((m) => earned(m) && m.on).map((m) => m.on).sort().at(-1); if (!last) return out;
  const s = split(now, found); const by = new Map(); for (const p of s.who) if (p.schedule && leftIn(p, 'share') > 0) by.set(p.schedule, (by.get(p.schedule) ?? 0) + 1);
  for (const [k, n] of by) out.push({ key: `pay-${k}`, on: endOf(k, last), what: 'pay', name: '', n }); return out;
}

// --- reports ----------------------------------------------------------------------------------------------------------------------------------
/** Everything between two days. What the deal memos promise has no day, so where the steps stand is always as of today. */
export function between(now, from, to) { const on = (l) => l.filter((m) => (!from || m.on >= from) && (!to || (m.on && m.on <= to))).sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : 0)); return { came: on(now.came), went: on(now.went), paid: on(now.paid) }; }
const cell = (v) => { const t = String(v ?? ''); const safe = /^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t) ? `'${t}` : t; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; }; const sheet = (r) => `\ufeff${r.map((x) => x.map(cell).join(',')).join('\r\n')}\r\n`; const plain = (n) => (n / 100).toFixed(2);
/** Every line as a spreadsheet, for whoever does the books. */
export const ledger = (now, found) => sheet([['Day', 'In or out', 'Who', 'What for', 'In', 'Out', 'How', 'Paper', 'Note'],
  ...[...now.came.map((m) => [m.on, 'In', m.who, word(FROM, m.from), plain(m.cents), '', '', m.link, m.note]), ...now.went.map((m) => [m.on, 'Out', m.who, [word(FOR, m.for), m.what].filter(Boolean).join(': '), '', plain(m.cents), '', m.link, m.note]), ...now.paid.filter((m) => m.step !== 'work').map((m) => [m.on, 'Out', m.name, `Paid: ${paidFor(m.step)}`, '', plain(m.cents), word(HOW, m.how && m.how), m.link, m.note])].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)),
  ...(found?.spent ? [['', 'Out', 'Expenses and Timecards', 'Making the film, approved so far', '', plain(found.spent.make), '', '', ''], ...(found.spent.release ? [['', 'Out', 'Expenses and Timecards', 'Marketing, approved so far', '', plain(found.spent.release), '', '', '']] : [])] : [])]);

/** What the rest of the app knows. `report` is the budget report's own answer, and it's left out when Expenses and Timecards are off. */
export function foundFrom({ people = [], report = null, offers = null, back = 0 }) {
  const release = report?.categories.find((k) => k.category === 'Marketing & Festivals')?.actualCents ?? 0;
  return { people: people.map((p) => ({ id: p.id, name: p.name, job: p.kind === 'actor' ? (p.role ? `Plays ${p.role}` : 'Cast') : p.role || 'Crew', kind: p.kind, signed: p.signed, schedule: (p.deal?.compensation ?? []).includes('profit') ? p.deal.payoutSchedule || '' : '', promises: promisesOf(p.kind, p.deal) })),
    spent: report && (report.sources.expenses || report.sources.timecards) ? { make: report.totals.actualCents - release, release } : null, back, offers: offers ? offers.filter((o) => o.state === 'signed' || o.state === 'offer').map((o) => ({ id: o.id, who: o.who })) : [] };
}
/** One person's own page: what they were promised and what they were paid. Never what the film earned, or anybody else's. */
export function mineFrom(now, person) {
  const paid = now.paid.filter((p) => p.who === person.id && p.on).sort((a, b) => (a.on < b.on ? 1 : -1)); const by = (step) => sum(paid.filter((p) => p.step === step), (p) => p.cents);
  return { promises: promisesOf(person.kind, person.deal).map((q) => ({ ...q, paid: by(q.step) })), schedule: (person.deal?.compensation ?? []).includes('profit') ? person.deal.payoutSchedule || '' : '', payments: paid.map(({ id, on, cents: n, how, step, got }) => ({ id, on, cents: n, how, step, got })) };
}
