// Cash in, cash out: the order money is paid in, what each agreement promises, who can see what, and the reports.
import { stacks } from '../native/src/lib/paperFit.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction, daysAgo } from './harness.mjs';
import * as O from '../web/src/lib/obligations.js';
import { sentence } from '../web/src/lib/activity.js';
import { autoDates } from '../worker/src/dates.js';
import { aboutOf, titleOf } from '../native/src/lib/datesBoard.js';
import { moneyPaper, owedPaper } from '../native/src/lib/binderPapers.js';
import { fill } from '../native/src/lib/binder.js';
import { cash } from '../native/src/lib/money.js';
import { standing, untilProfit } from '../native/src/lib/obligations.js';
import { openScreens } from '../native/src/lib/screens.js';

const now = (o = {}) => ({ ...structuredClone(O.EMPTY), ...O.cleanMoney(o) }); const person = (id, kind, deal, more = {}) => ({ id, name: id, kind, role: '', signed: true, deal, ...more });
const found = (people = [], o = {}) => O.foundFrom({ people, ...o }); const deal = (cents, o = {}) => ({ id: `d${cents}`, from: 'deal', cents, on: '2027-02-10', ...o }); const got = (s) => s.steps.map((q) => q.got); const need = (s) => s.steps.map((q) => q.need); const owed = (s, id) => s.who.find((p) => p.id === id)?.owed;
const CREW = person('cal', 'crew', { compensation: ['ownership_equity'], equityPct: 1.5 }); const LATE = person('rhea', 'actor', { compensation: ['deferred'], deferredAmount: 750 }); const KIT = person('sol', 'crew', { compensation: ['investment'], totalContribution: 1000 });

test('money runs down the five steps in order, and nobody is owed before their step', () => {
  const book = (cents) => now({ came: [deal(cents)], went: [{ id: 'a', for: 'make', cents: 100000 }, { id: 'b', for: 'release', cents: 20000 }] }); const f = found([CREW, LATE, KIT]);
  assert.deepEqual(got(O.split(book(60000), f)), [60000, 0, 0, 0, 0]); assert.equal(O.split(book(60000), f).owed, 0);
  const s = O.split(book(200000), f); assert.deepEqual(got(s), [100000, 100000, 0, 0, 0]); assert.deepEqual([owed(s, 'sol'), owed(s, 'rhea'), s.at], [100000, 0, 'first']);
  const all = O.split(book(425000), f); assert.deepEqual(got(all), [100000, 130000, 75000, 20000, 100000]); assert.deepEqual(['sol', 'rhea', 'cal'].map((k) => owed(all, k)), [130000, 75000, 1500]); assert.equal(all.steps[4].kept, 98500); assert.equal(untilProfit(all), 0); assert.equal(untilProfit(s), 125000);
  for (const cents of [0, 1, 99999, 100001, 333333, 999999]) assert.equal(got(O.split(book(cents), f)).reduce((t, n) => t + n, 0), cents, 'every cent lands somewhere');
});
test('when there isn\'t enough, everybody in the step gets the same part, to the cent', () => {
  assert.deepEqual(O.shareOut(100, [50, 50, 50]), [34, 33, 33]); assert.deepEqual(O.shareOut(500, [300, 100]), [300, 100]); assert.deepEqual(O.shareOut(10, []), []); assert.deepEqual(O.shareOut(10, [0, 0]), [0, 0]);
  const s = O.split(now({ came: [deal(50000)] }), found([LATE, person('leo', 'actor', { compensation: ['deferred'], deferredAmount: 250 })])); assert.deepEqual([owed(s, 'rhea'), owed(s, 'leo')], [37500, 12500]);
});
test('each kind of pay is read the way its agreement says it', () => {
  const p = (kind, d) => O.promisesOf(kind, d).map((q) => [q.step, q.cents ?? q.pct ?? q.what]);
  assert.deepEqual(p('crew', { compensation: ['investment'], totalContribution: 2000 }), [['first', 260000]]); assert.deepEqual(p('actor', { compensation: ['deferred', 'investment'], deferredAmount: 750 }), [['first', 97500]], 'an actor\'s investment is the deferred pay, counted once');
  assert.deepEqual(p('crew', { compensation: ['deferred', 'investment'], deferredAmount: 300, totalContribution: 100 }), [['first', 13000], ['deferred', 30000]]); assert.deepEqual(p('crew', { compensation: ['profit', 'work_exchange', 'day_rate', 'credit'], profitPct: 2.5, workExchange: 'Two days on your film' }), [['share', 2.5], ['work', 'Two days on your film']]); assert.deepEqual(p('crew'), []);
  for (const q of [...O.promisesOf('crew', { compensation: ['investment', 'deferred', 'profit', 'ownership_equity', 'work_exchange'] }), ...O.promisesOf('crew', { compensation: ['investment', 'deferred', 'profit', 'ownership_equity', 'work_exchange'], totalContribution: 10, deferredAmount: 5, profitPct: 1, equityPct: 1, workExchange: 'x' })]) for (const word of [O.promiseWord(q, cash), O.promiseToYou(q, cash)]) assert.ok(word && !/undefined|NaN/.test(word), word);
});
test('investors get their money back with the costs, gifts come off the costs, and unsigned or left-out people wait', () => {
  const book = now({ came: [{ id: 'dana', who: 'Dana', from: 'invested', cents: 50000, more: 10, share: 20 }, { id: 'g', from: 'gift', cents: 30000 }, deal(120000)], went: [{ id: 'a', for: 'make', cents: 80000 }] }); const s = O.split(book, found());
  assert.equal(s.earned, 120000); assert.deepEqual(need(s).slice(0, 2), [50000, 5000]); assert.equal(owed(s, 'dana'), 50000 + 5000 + 13000); assert.equal(s.bank, 200000 - 80000);
  const wait = O.split(now({ came: [deal(100000)] }), found([{ ...LATE, signed: false }])); assert.deepEqual([wait.owed, wait.steps[2].need, standing(wait.who[0])[0]], [0, 0, 'Hasn\'t signed yet']); const left = O.split(now({ came: [deal(100000)], held: [{ id: 'rhea', note: 'Left' }] }), found([LATE])); assert.deepEqual([left.owed, standing(left.who[0])[0]], [0, 'Left out for now']);
});
test('payments come off what\'s owed, and shares past 100% get a warning', () => {
  const book = now({ came: [deal(100000)], paid: [{ id: 'p', who: 'rhea', step: 'deferred', cents: 75000, on: '2027-03-01' }] }); const s = O.split(book, found([LATE])); assert.deepEqual([s.owed, s.who[0].paid, standing(s.who[0])[0]], [0, 75000, 'Paid in full']);
  const part = O.split(now({ came: [deal(100000)], paid: [{ id: 'p', who: 'rhea', step: 'deferred', cents: 5000 }] }), found([LATE])); assert.deepEqual(O.suggest(part.who[0]), { step: 'deferred', cents: 70000 });
  const f = found([person('a', 'crew', { compensation: ['profit'], profitPct: 70 }), person('b', 'crew', { compensation: ['ownership_equity'], equityPct: 70 })]); const o = O.split(now({ came: [deal(1000)] }), f); assert.deepEqual([o.steps[4].over, o.steps[4].kept, o.owed], [true, 0, 1000]); assert.ok(O.headsUp(now(), f, o).some(([t, tone]) => /140%/.test(t) && tone === 'bad'));
  const two = found([person('a', 'crew', { compensation: ['profit', 'ownership_equity'], profitPct: 10, equityPct: 10 })]); const t = O.split(now({ came: [deal(1000)], paid: [{ id: 'p', who: 'a', step: 'share', cents: 150 }] }), two); assert.deepEqual([t.owed, O.suggest(t.who[0]).cents], [50, 50], 'two shares, one payment between them');
  assert.equal(O.split(book, found([LATE]), 0).owed, 0, 'another number can be tried without writing it down');
});
test('what\'s typed is kept clean, two people can work at once, and only the person who was paid can say so', () => {
  const m = now({ came: [{ from: 'moon', cents: -5, who: ' A \n B ', more: 400, on: '2027-02-30', share: 4 }], paid: [{ id: 'p!', step: 'x', cents: 1.6, got: '2027-01-01' }], reports: [{ every: 'daily', sent: 'x' }] }); assert.deepEqual([m.came[0].from, m.came[0].cents, m.came[0].who, m.came[0].more, m.came[0].share, m.came[0].on], ['other', 0, 'A B', 0, 0, '']); assert.deepEqual([m.paid[0].id, m.paid[0].step, m.paid[0].cents, m.reports[0].every, m.reports[0].sent], ['p', 'share', 2, 'quarterly', []]);
  assert.throws(() => O.cleanMoney({ came: 'x' })); assert.throws(() => O.cleanMoney({ reports: Array(61).fill({}) })); const base = now({ went: [{ id: 'a', what: 'A' }] }); const { now: both, clashes } = O.mergeMoney(base, { ...base, went: [...base.went, { ...O.blank('went', { what: 'B' }), id: 'b' }] }, { ...base, ...O.setIn(base, 'went', 'a', { cents: 5 }) }); assert.deepEqual([both.went.map((k) => [k.id, k.cents]), clashes], [[['a', 5], ['b', 0]], []]);
  const was = [{ id: 'p', who: 'r', step: 'share', cents: 5, on: '', got: '2027-01-02' }]; assert.equal(O.keepGot([{ ...was[0], got: '' }], was)[0].got, '2027-01-02'); assert.equal(O.keepGot([{ ...was[0], cents: 6 }], was)[0].got, ''); assert.equal(O.keepGot([{ id: 'n', got: '2027-01-02' }], was)[0].got, '');
});
test('reports and shares come up on their days', () => {
  assert.deepEqual([O.endOf('quarterly', '2027-02-10'), O.endOf('semi-annually', '2027-07-01'), O.endOf('annually', '2027-12-31'), O.endOf('', '2027-01-01')], ['2027-03-31', '2027-12-31', '2027-12-31', '']); assert.deepEqual([O.after('quarterly', '2027-11-30'), O.after('quarterly', '2027-01-31'), O.after('annually', '2028-02-29'), O.after('once', '2027-01-01')], ['2028-02-29', '2027-04-30', '2029-02-28', '']);
  const book = now({ came: [deal(1000)], reports: [{ id: 'r', who: 'Dana', next: '2027-04-01' }] }); const f = found([person('a', 'crew', { compensation: ['profit'], profitPct: 10, payoutSchedule: 'quarterly' })]); const days = O.daysOf(book, f); assert.deepEqual(days.map((d) => [d.what, d.on, d.n]), [['report', '2027-04-01', undefined], ['pay', '2027-03-31', 1]]);
  const cards = autoDates({ project: { id: 'x', settings: '{}' }, dates: {}, events: [], people: [], money: days, today: '2027-03-20' }).filter((d) => d.auto === 'money'); assert.equal(cards.length, 2); for (const d of cards) { assert.ok(!/undefined/.test(titleOf(d) + aboutOf(d))); } assert.equal(titleOf(cards.find((d) => d.what === 'report')), 'Send Dana their money report');
  assert.equal(O.SENT(book.reports[0], '2027-04-03', '2027-04-03').next, '2027-07-01');
});
test('the reports say who sees what, and the spreadsheet can\'t run anything', () => {
  const c = { studio: { name: 'S' }, project: { title: 'Doors' }, today: '2027-04-01' }; const book = now({ came: [{ id: 'dana', who: 'Dana Price', from: 'invested', cents: 5000, on: '2027-01-02' }, deal(200000, { who: '=HYPERLINK("x")' })], paid: [{ id: 'p', who: 'rhea', name: 'rhea', step: 'deferred', cents: 70000, on: '2027-03-01', note: 'thanks' }] }); const f = found([LATE, CREW]);
  const full = JSON.stringify(moneyPaper(c, book, f)); assert.match(full, /rhea/); assert.match(full, /Dana Price/); const out = JSON.stringify(moneyPaper(c, book, f, { outside: true })); assert.ok(!/rhea|cal|Dana Price/.test(out.replace(/calc/g, ''))); assert.match(out, /An investor/); const mine = JSON.stringify(owedPaper(c, book, f, 'rhea')); assert.match(mine, /\$700/); assert.ok(!/cal"|Dana|2,000/.test(mine)); assert.equal(owedPaper(c, book, f, 'nobody'), null); for (const t of [full, out, mine]) assert.ok(!/undefined|NaN/.test(t));
  const csv = O.ledger(book, f); assert.match(csv, /"'=HYPERLINK\(""x""\)"/); assert.equal(csv.trim().split('\r\n').length, 4); assert.deepEqual(O.between(book, '2027-02-01', '').came.length, 1);
});

test('on a narrow page the columns stack before a word has to break', () => {
  const day = { head: ['Day', 'Who', 'What for', 'Amount'], widths: [96, 0, 0, 90] }; assert.equal(stacks(day, 274), true); assert.equal(stacks(day, 386), true); assert.equal(stacks(day, 560), false);
  assert.equal(stacks({ head: ['', 'Paid so far'], widths: [0, 100] }, 274), false); assert.equal(stacks({ head: ['Step', 'Owed', 'Covered', 'Left'], widths: [0, 90, 90, 90] }, 274), true);
});

let w; let S; let eli; const at = () => `/api/projects/${S.project}/obligations`; const on = async (m, enabled = true) => assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled }, S.dana)).status, 200, m); const put = (b, who = S.joey) => w.call('PUT', at(), b, who); const read = (who = S.joey) => w.call('GET', at(), undefined, who);
before(async () => { w = await startWorker('obligations'); S = await seedProduction(w, { modules: ['cast'] }); for (const m of ['my_dashboard', 'dates_board', 'binder']) await on(m); await w.call('POST', `/api/studios/${S.studio}/team`, { email: 'eli@example.com', role: 'editor' }, S.joey); eli = await w.emailSignIn('eli@example.com', 'Eli Park'); });
after(async () => { await w?.dispose(); });
test('one switch, off to start with, and only producers get in', async () => {
  assert.equal((await read()).data.code, 'module_off'); assert.equal((await w.db.prepare("select enabled from app_modules where id = 'obligations'").first()).enabled, 0); await on('obligations'); const r = await read(); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.money.version, 0); assert.equal(r.data.found.spent, null);
  for (const who of [eli, S.avaTok]) { assert.ok([403, 404].includes((await read(who)).status)); assert.ok([403, 404].includes((await put({ baseVersion: 0, came: [] }, who)).status)); } assert.ok(openScreens([{ id: 'obligations', on: true }], true).map((x) => x.id ?? x).includes('money')); assert.ok(!openScreens([{ id: 'obligations', on: true }], false).map((x) => x.id ?? x).includes('money'));
});
test('a signed person sees their own promise and payment, and says they got it', async () => {
  await w.db.prepare("update people set status = 'Signed', deal = ?2 where id = ?1").bind(S.ava, JSON.stringify({ compensation: ['deferred', 'credit'], deferredAmount: 750 })).run();
  const r = await put({ baseVersion: 0, came: [{ id: 'd', who: 'Copper', from: 'deal', cents: 500000, on: daysAgo(3) }], paid: [{ id: 'p1', who: S.ava, name: 'Ava', step: 'deferred', cents: 40000, on: daysAgo(1), how: 'bank', note: 'secret note', got: daysAgo(0) }], reports: [{ id: 'r', who: 'Dana', next: daysAgo(-3) }] }); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.money.paid[0].got, '', 'a producer can\'t say it for them');
  const mine = await w.call('GET', `/api/me/work/${S.ava}/obligations`, undefined, S.avaTok); assert.equal(mine.status, 200, JSON.stringify(mine.data)); assert.deepEqual([mine.data.promises[0].cents, mine.data.payments.length], [75000, 1]); assert.ok(!/500000|Copper|secret/.test(JSON.stringify(mine.data)));
  assert.notEqual((await w.call('GET', `/api/me/work/${S.ava}/obligations`, undefined, eli)).status, 200); assert.notEqual((await w.call('POST', `/api/me/work/${S.ava}/obligations/got`, { payment: 'p1' }, S.joey)).status, 200); assert.equal((await w.call('POST', `/api/me/work/${S.ava}/obligations/got`, { payment: 'nope' }, S.avaTok)).status, 404);
  assert.equal((await w.call('POST', `/api/me/work/${S.ava}/obligations/got`, { payment: 'p1' }, S.avaTok)).status, 200); const after = (await read()).data; assert.deepEqual([after.money.paid[0].got, after.money.version], [daysAgo(0), 2]); const s = O.split(after.money, after.found); assert.equal(s.who.find((p) => p.id === S.ava).owed, 35000);
  const c = await put({ baseVersion: 1, came: [] }); assert.deepEqual([c.status, c.data.code], [409, 'conflict']); const log = (await w.db.prepare("select action, detail from activity_log where action in ('money_changed', 'payment_got') order by action").all()).results; assert.deepEqual(log.map((k) => k.action), ['money_changed', 'payment_got']); for (const k of log) assert.ok(!/undefined|40000/.test(sentence({ ...k, detail: JSON.parse(k.detail), actor_name: 'A' }) + k.detail));
});
test('the days, the binder and the budget know about it, for producers only', async () => {
  const cards = async (who) => (await w.call('GET', `/api/projects/${S.project}/dates`, undefined, who)).data.cards.filter((d) => d.auto === 'money').map((d) => d.what); assert.deepEqual(await cards(S.joey), ['report']); assert.deepEqual(await cards(eli), []); const needs = async (who) => (await w.call('GET', '/api/me/home', undefined, who)).data.needs.filter((n) => n.auto === 'money').length; assert.deepEqual([await needs(S.joey), await needs(eli)], [1, 0]);
  await on('expenses'); assert.ok((await read()).data.found.spent); const has = (await w.call('GET', `/api/projects/${S.project}/binder`, undefined, S.joey)).data.has; assert.equal(has.money, 2);
  const api = { get: async (p) => { const x = await w.call('GET', p, undefined, S.joey); if (x.status !== 200) throw Object.assign(new Error('no'), { status: x.status, data: x.data }); return x.data; } }; const b = await fill({ project: { id: S.project, title: 'Doors' }, studio: { name: 'S' }, modules: [{ id: 'obligations', on: true }], today: '2027-01-10', pick: ['money'], api }); assert.deepEqual(b.left, []); assert.deepEqual(b.folders[0].files.map((k) => k.path).sort(), ['Cash in, cash out.csv', 'Cash in, cash out.pdf']);
  await on('obligations', false); assert.deepEqual(await cards(S.joey), []); assert.equal((await w.call('GET', `/api/me/work/${S.ava}/obligations`, undefined, S.avaTok)).data.code, 'module_off');
});
