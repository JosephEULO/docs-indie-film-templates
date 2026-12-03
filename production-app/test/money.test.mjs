// Money modules end to end: Deal Memo Rates, Timecards, Expenses & Petty Cash, Live Budget Report.
// Runs the Worker locally in Miniflare with an in-memory D1 database. Nothing here touches Cloudflare.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import { weekStart, addDays } from '../worker/src/pay.js';

let w; let S;
// Monday and Tuesday of last week, so both days are in the past and in one payroll week (Sunday start).
const WEEK = weekStart(addDays(new Date().toISOString().slice(0, 10), -7));
const MON = addDays(WEEK, 1);
const TUE = addDays(WEEK, 2);
const ids = {};

before(async () => {
  w = await startWorker('money');
  S = await seedProduction(w, { modules: [] });
  S.kira = await w.community('tok-member-kira-000000000000');
  const t = await w.call('POST', `/api/studios/${S.studio}/team`, { email: 'kira@example.com', role: 'editor', title: 'Camera dept head' }, S.joey);
  assert.equal(t.status, 200, JSON.stringify(t.data));
});
after(async () => { await w?.dispose(); });

const P = () => `/api/projects/${S.project}`;

test('every money route answers module_off while its module is off', async () => {
  for (const [method, path, tok] of [
    ['GET', `${P()}/rates`, S.joey], ['GET', `${P()}/pay-rules`, S.joey], ['GET', `${P()}/timecards`, S.joey], ['GET', `${P()}/timecards.csv`, S.joey],
    ['GET', `${P()}/expenses`, S.joey], ['GET', `${P()}/budget`, S.joey], ['GET', `${P()}/budget.csv`, S.joey],
    ['PUT', `/api/people/${S.priya}/rate`, S.joey], ['POST', `/api/me/work/${S.priya}/timecards`, S.priyaTok],
    ['POST', `/api/me/work/${S.priya}/expenses`, S.priyaTok], ['GET', `/api/me/work/${S.priya}/pay`, S.priyaTok],
  ]) {
    const r = await w.call(method, path, method === 'GET' ? undefined : {}, tok);
    assert.equal(r.status, 403, `${method} ${path}: ${JSON.stringify(r.data)}`);
    assert.equal(r.data.code, 'module_off', path);
  }
});

test('switching the four modules on (they start off for the whole app)', async () => {
  const mods = (await w.call('GET', P(), undefined, S.joey)).data.modules;
  for (const m of ['rates', 'timecards', 'expenses', 'budget_report']) assert.equal(mods.find((x) => x.id === m).appOn, false, m);
  for (const m of ['rates', 'timecards', 'expenses', 'budget_report']) assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled: true }, S.dana)).status, 200);
});

test('pay rules: defaults, then the producer sets a $25 meal penalty; editors can\'t', async () => {
  const g = await w.call('GET', `${P()}/pay-rules`, undefined, S.joey);
  assert.deepEqual(g.data.rules, { ot1AfterMin: 480, ot2AfterMin: 720, mealAfterMin: 360, mealPenaltyCents: 0 });
  assert.equal((await w.call('PUT', `${P()}/pay-rules`, { mealPenalty: '25' }, S.kira)).status, 403);
  const bad = await w.call('PUT', `${P()}/pay-rules`, { ot1AfterMin: 600, ot2AfterMin: 500 }, S.joey);
  assert.equal(bad.status, 400);
  const s = await w.call('PUT', `${P()}/pay-rules`, { ot1AfterMin: 480, ot2AfterMin: 720, mealAfterMin: 360, mealPenalty: '25.00' }, S.joey);
  assert.equal(s.status, 200, JSON.stringify(s.data));
  assert.equal(s.data.rules.mealPenaltyCents, 2500);
});

test('budget lines: the producer adds lines', async () => {
  for (const [key, category, name, planned] of [['dp', 'Camera', 'DP and camera crew', '1000'], ['craft', 'Catering & Craft', 'Craft services', '100'], ['loc', 'Locations', 'Location fees', '250']]) {
    const r = await w.call('POST', `${P()}/budget/lines`, { category, name, planned }, S.joey);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    ids[key] = r.data.id;
  }
  assert.equal((await w.call('POST', `${P()}/budget/lines`, { category: 'Nope', name: 'x', planned: '1' }, S.joey)).status, 400);
  assert.equal((await w.call('POST', `${P()}/budget/lines`, { category: 'Camera', name: 'x', planned: '1' }, S.kira)).status, 403);
});

test('rates: producer sets, person accepts, accepted rates are locked and a change needs re-acceptance', async () => {
  const set = await w.call('PUT', `/api/people/${S.priya}/rate`, { rate: '400', rateUnit: 'day', kit: '50', kitUnit: 'day', startDate: MON, endDate: addDays(MON, 30), note: 'Ten day shoot', budgetLineId: ids.dp }, S.joey);
  assert.equal(set.status, 200, JSON.stringify(set.data));
  assert.equal(set.data.rate.version, 1);
  assert.equal(set.data.rate.accepted, false);
  assert.equal((await w.call('PUT', `/api/people/${S.priya}/rate`, { rate: '400' }, S.kira)).status, 403);
  assert.equal((await w.call('PUT', `/api/people/${S.ava}/rate`, { rateUnit: 'day' }, S.joey)).status, 400); // no rate and not deferred
  const ava = await w.call('PUT', `/api/people/${S.ava}/rate`, { deferred: true }, S.joey);
  assert.equal(ava.status, 200);
  assert.equal(ava.data.rate.deferred, true);

  // The person sees their own rate (and only theirs) on their page.
  const mine = await w.call('GET', `/api/me/work/${S.priya}/pay`, undefined, S.priyaTok);
  assert.equal(mine.status, 200, JSON.stringify(mine.data));
  assert.equal(mine.data.rate.rateCents, 40000);
  assert.equal(mine.data.rate.kitCents, 5000);
  assert.equal(mine.data.rate.budgetLineId, undefined);
  assert.equal((await w.call('POST', `/api/me/work/${S.priya}/rate/accept`, { version: 1 }, S.avaTok)).status, 404);
  const acc = await w.call('POST', `/api/me/work/${S.priya}/rate/accept`, { version: 1 }, S.priyaTok);
  assert.equal(acc.status, 200);
  assert.equal(acc.data.rate.accepted, true);

  // Locked: changing an accepted rate needs an explicit "yes, reset it".
  const locked = await w.call('PUT', `/api/people/${S.priya}/rate`, { rate: '450', rateUnit: 'day', kit: '50', kitUnit: 'day', startDate: MON, endDate: addDays(MON, 30), note: 'Ten day shoot', budgetLineId: ids.dp }, S.joey);
  assert.equal(locked.status, 409);
  assert.equal(locked.data.code, 'rate_accepted');
  // Changing only the budget line (not shown to them) doesn't touch acceptance.
  const same = await w.call('PUT', `/api/people/${S.priya}/rate`, { rate: '400', rateUnit: 'day', kit: '50', kitUnit: 'day', startDate: MON, endDate: addDays(MON, 30), note: 'Ten day shoot', budgetLineId: ids.dp }, S.joey);
  assert.equal(same.status, 200);
  assert.equal(same.data.rate.accepted, true);
  const reset = await w.call('PUT', `/api/people/${S.priya}/rate`, { rate: '450', rateUnit: 'day', kit: '50', kitUnit: 'day', startDate: MON, endDate: addDays(MON, 30), note: 'Ten day shoot', budgetLineId: ids.dp, confirmReset: true }, S.joey);
  assert.equal(reset.status, 200);
  assert.equal(reset.data.acceptanceReset, true);
  assert.equal(reset.data.rate.version, 2);
  assert.equal(reset.data.rate.accepted, false);
  const stale = await w.call('POST', `/api/me/work/${S.priya}/rate/accept`, { version: 1 }, S.priyaTok);
  assert.equal(stale.status, 409);
  // Back to $400 (still needs acceptance), then she accepts version 3.
  const back = await w.call('PUT', `/api/people/${S.priya}/rate`, { rate: '400', rateUnit: 'day', kit: '50', kitUnit: 'day', startDate: MON, endDate: addDays(MON, 30), note: 'Ten day shoot', budgetLineId: ids.dp }, S.joey);
  assert.equal(back.data.rate.version, 3);
  assert.equal((await w.call('POST', `/api/me/work/${S.priya}/rate/accept`, { version: 3 }, S.priyaTok)).data.rate.accepted, true);

  const list = await w.call('GET', `${P()}/rates`, undefined, S.joey);
  assert.equal(list.data.people.find((p) => p.id === S.priya).rate.accepted, true);
  assert.equal((await w.call('GET', `${P()}/rates`, undefined, S.kira)).status, 403);
  assert.equal((await w.call('GET', `${P()}/rates`, undefined, S.avaTok)).status, 404); // not on the studio team
  const log = (await w.call('GET', `${P()}/activity`, undefined, S.joey)).data.activity.map((a) => a.action);
  assert.ok(log.includes('rate_changed_reaccept'));
  assert.ok(log.includes('rate_accepted'));
});

test('timecards: hours, overtime and meal penalties from the person\'s entries', async () => {
  const bad = await w.call('POST', `/api/me/work/${S.priya}/timecards`, { workDate: MON, call: '07:00', meal1Out: '13:30', meal1In: '13:00', wrap: '22:00' }, S.priyaTok);
  assert.equal(bad.status, 400);
  assert.match(bad.data.error, /out of order/);
  const future = await w.call('POST', `/api/me/work/${S.priya}/timecards`, { workDate: addDays(MON, 60), call: '07:00', wrap: '12:00' }, S.priyaTok);
  assert.equal(future.status, 400);
  // 7a call, lunch 1:30-2, wrap 10p, kit used: 14.5h worked, 4h at 1.5x, 2.5h at 2x, 2 meal penalties.
  const a = await w.call('POST', `/api/me/work/${S.priya}/timecards`, { workDate: MON, call: '07:00', meal1Out: '13:30', meal1In: '14:00', wrap: '22:00', kitUsed: true, note: '=SUM(A1)', submit: true }, S.priyaTok);
  assert.equal(a.status, 200, JSON.stringify(a.data));
  assert.equal(a.data.status, 'submitted');
  ids.c1 = a.data.id;
  // 4p call, wrap 2a (past midnight).
  const b = await w.call('POST', `/api/me/work/${S.priya}/timecards`, { workDate: TUE, call: '16:00', meal1Out: '22:00', meal1In: '22:30', wrap: '02:00', submit: true }, S.priyaTok);
  assert.equal(b.status, 200, JSON.stringify(b.data));
  ids.c2 = b.data.id;
  const c = await w.call('POST', `/api/me/work/${S.ava}/timecards`, { workDate: MON, call: '08:00', wrap: '14:00', submit: true }, S.avaTok);
  assert.equal(c.status, 200);
  ids.c3 = c.data.id;
  const d = await w.call('POST', `/api/me/work/${S.ava}/timecards`, { workDate: TUE, call: '08:00', wrap: '12:00' }, S.avaTok); // a draft
  ids.c4 = d.data.id;
  assert.equal(d.data.status, 'draft');

  const mine = (await w.call('GET', `/api/me/work/${S.priya}/pay`, undefined, S.priyaTok)).data.timecards;
  const one = mine.find((x) => x.id === ids.c1);
  assert.equal(one.hours.workedMin, 870);
  assert.equal(one.hours.regularMin, 480);
  assert.equal(one.hours.ot15Min, 240);
  assert.equal(one.hours.ot2Min, 150);
  assert.equal(one.hours.mealPenalties, 2);
  assert.equal(one.pay.grossCents, 105000); // $400 + $550 OT + $50 kit + 2 x $25
  const two = mine.find((x) => x.id === ids.c2);
  assert.equal(two.hours.workedMin, 570);
  assert.equal(two.hours.mealPenalties, 0);
  assert.equal(two.pay.grossCents, 40000 + 11250);
  assert.equal(mine.length, 2); // only her own

  // Ava is deferred: hours only.
  const avaCards = (await w.call('GET', `/api/me/work/${S.ava}/pay`, undefined, S.avaTok)).data.timecards;
  assert.equal(avaCards.length, 2);
  assert.ok(avaCards.every((x) => x.personId === S.ava));
  assert.equal(avaCards.find((x) => x.id === ids.c3).pay.grossCents, 0);
  assert.equal(avaCards.find((x) => x.id === ids.c3).pay.rateUnit, 'deferred');
});

test('a person can\'t see or touch another person\'s pay', async () => {
  assert.equal((await w.call('GET', `/api/me/work/${S.priya}/pay`, undefined, S.avaTok)).status, 404);
  assert.equal((await w.call('PATCH', `/api/me/work/${S.priya}/timecards/${ids.c1}`, { workDate: MON, call: '08:00', wrap: '09:00' }, S.avaTok)).status, 404);
  assert.equal((await w.call('PATCH', `/api/me/work/${S.ava}/timecards/${ids.c1}`, { workDate: MON, call: '08:00', wrap: '09:00' }, S.avaTok)).status, 404);
  assert.equal((await w.call('POST', `/api/me/work/${S.priya}/expenses`, {}, S.avaTok)).status, 404);
  assert.equal((await w.call('GET', `${P()}/timecards`, undefined, S.avaTok)).status, 404);
});

test('approvals: department head first (optional), producer approves or sends back with a reason', async () => {
  // The department head sees hours but not pay.
  const k = await w.call('GET', `${P()}/timecards?week=${WEEK}`, undefined, S.kira);
  assert.equal(k.status, 200, JSON.stringify(k.data));
  assert.equal(k.data.cards.length, 3); // drafts aren't shown
  assert.ok(k.data.cards.every((x) => x.pay === undefined));
  assert.equal(k.data.totals.grossCents, undefined);
  assert.equal(k.data.canApprove, false);
  assert.equal((await w.call('POST', `/api/timecards/${ids.c1}/dept-approve`, {}, S.kira)).status, 200);
  assert.equal((await w.call('POST', `/api/timecards/${ids.c1}/approve`, {}, S.kira)).status, 403);
  assert.equal((await w.call('POST', `/api/timecards/${ids.c4}/dept-approve`, {}, S.kira)).status, 400); // a draft

  // The producer sends the second day back.
  assert.equal((await w.call('POST', `/api/timecards/${ids.c2}/reject`, { reason: '' }, S.joey)).status, 400);
  assert.equal((await w.call('POST', `/api/timecards/${ids.c2}/reject`, { reason: 'Wrap was 1 AM per the production report' }, S.joey)).status, 200);
  const sent = (await w.call('GET', `/api/me/work/${S.priya}/pay`, undefined, S.priyaTok)).data.timecards.find((x) => x.id === ids.c2);
  assert.equal(sent.status, 'rejected');
  assert.match(sent.rejectReason, /1 AM/);
  // She fixes it and sends it again.
  const fix = await w.call('PATCH', `/api/me/work/${S.priya}/timecards/${ids.c2}`, { workDate: TUE, call: '16:00', meal1Out: '22:00', meal1In: '22:30', wrap: '01:00', submit: true }, S.priyaTok);
  assert.equal(fix.status, 200, JSON.stringify(fix.data));
  assert.equal(fix.data.status, 'submitted');

  const j = await w.call('GET', `${P()}/timecards?week=${WEEK}&status=submitted`, undefined, S.joey);
  assert.deepEqual(j.data.cards.map((x) => x.id).sort(), [ids.c2, ids.c3].sort());
  assert.ok(j.data.cards.every((x) => x.pay));
  const bulk = await w.call('POST', `${P()}/timecards/approve`, { ids: [ids.c1, ids.c2, ids.c3, ids.c4] }, S.joey);
  assert.equal(bulk.status, 200, JSON.stringify(bulk.data));
  assert.equal(bulk.data.approved, 3);
  assert.equal(bulk.data.skipped, 1); // the draft
  const all = (await w.call('GET', `${P()}/timecards?week=${WEEK}`, undefined, S.joey)).data;
  assert.ok(all.cards.every((x) => x.status === 'approved'));
  assert.equal(all.cards.find((x) => x.id === ids.c1).deptApprovedBy, 'Kira Santos');
  assert.equal(all.totals.grossCents, 105000 + 43750 + 0);
  assert.equal(all.weeks[0].week, WEEK);

  // Approved is locked for the person.
  const locked = await w.call('PATCH', `/api/me/work/${S.priya}/timecards/${ids.c1}`, { workDate: MON, call: '08:00', wrap: '09:00' }, S.priyaTok);
  assert.equal(locked.status, 400);
  assert.equal((await w.call('DELETE', `/api/me/work/${S.priya}/timecards/${ids.c1}`, undefined, S.priyaTok)).status, 400);
});

test('payroll export: approved timecards only, as CSV, with formula-proof cells', async () => {
  assert.equal((await w.call('GET', `${P()}/timecards.csv?week=${WEEK}`, undefined, S.kira)).status, 403);
  const r = await w.call('GET', `${P()}/timecards.csv?week=${WEEK}`, undefined, S.joey);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /^text\/csv/);
  assert.match(r.headers.get('content-disposition'), new RegExp(`attachment; filename="timecards-static-bloom-${WEEK}-to-${addDays(WEEK, 6)}\\.csv"`));
  const lines = r.data.raw.trim().split('\r\n');
  assert.match(lines[0], /^Name,Email,Department,Role,Cast or crew,Union,Work date,Call,Meal 1 out,Meal 1 in,Meal 2 out,Meal 2 in,Wrap,/);
  assert.ok(lines[0].includes('Regular hours,OT 1.5x hours,OT 2x hours,Meal penalties,Rate,Rate unit'));
  assert.ok(lines[0].endsWith('Gross,Notes,Approved on'));
  assert.equal(lines.length, 4); // header + 3 approved cards (the draft isn't in it)
  const priyaMon = lines.find((l) => l.startsWith('Priya Raman') && l.includes(MON));
  assert.ok(priyaMon.includes('priya@example.com,Camera,Cinematographer,Crew,Non-Union'));
  assert.ok(priyaMon.includes(',07:00,13:30,14:00,,,22:00,No,14.50,8.00,4.00,2.50,2,400.00,day,Yes,50.00,day,400.00,550.00,50.00,50.00,1050.00,'));
  assert.ok(priyaMon.includes(",'=SUM(A1),"), 'the note that looks like a formula is escaped');
  const priyaTue = lines.find((l) => l.startsWith('Priya Raman') && l.includes(TUE));
  assert.ok(priyaTue.includes(',16:00,22:00,22:30,,,01:00,Yes,8.50,8.00,0.50,0.00,0,'));
  assert.ok(priyaTue.includes(',437.50,'));
  const ava = lines.find((l) => l.startsWith('Ava Lin'));
  assert.ok(ava.includes(',deferred,'));
  assert.ok(ava.includes('Deferred: hours only'));
  // Nothing outside the week.
  const empty = await w.call('GET', `${P()}/timecards.csv?week=${addDays(WEEK, -14)}`, undefined, S.joey);
  assert.equal(empty.data.raw.trim().split('\r\n').length, 1);
});

test('expenses and petty cash: submit, approve, reimburse, balances', async () => {
  // Producer issues a $200 float to Priya.
  const holders = (await w.call('GET', `${P()}/expenses`, undefined, S.joey)).data.holders;
  assert.ok(holders.some((h) => h.key === `person:${S.priya}`));
  assert.ok(holders.some((h) => h.name === 'Kira Santos'));
  assert.equal((await w.call('POST', `${P()}/petty-cash`, { holder: `person:${S.priya}`, kind: 'issue', amount: '200' }, S.kira)).status, 403);
  const iss = await w.call('POST', `${P()}/petty-cash`, { holder: `person:${S.priya}`, kind: 'issue', amount: '200', note: 'Camera float' }, S.joey);
  assert.equal(iss.status, 200, JSON.stringify(iss.data));
  assert.equal(iss.data.balance.balanceCents, 20000);

  // Priya spends $45.50 of it; a receipt link or a reason is required.
  const base = { spentOn: MON, vendor: 'B&H Photo', amount: '45.50', category: 'Camera', paidWith: 'petty_cash', tags: 'batteries, day 1' };
  assert.match((await w.call('POST', `/api/me/work/${S.priya}/expenses`, base, S.priyaTok)).data.error, /receipt/);
  assert.equal((await w.call('POST', `/api/me/work/${S.priya}/expenses`, { ...base, receiptUrl: 'http://example.com/r.jpg' }, S.priyaTok)).status, 400);
  assert.equal((await w.call('POST', `/api/me/work/${S.priya}/expenses`, { ...base, receiptUrl: 'javascript:alert(1)' }, S.priyaTok)).status, 400);
  const e1 = await w.call('POST', `/api/me/work/${S.priya}/expenses`, { ...base, receiptUrl: 'https://drive.example.com/receipt-1.jpg', holder: 'user:someone-else' }, S.priyaTok);
  assert.equal(e1.status, 200, JSON.stringify(e1.data));
  ids.e1 = e1.data.id;
  // A second one that gets rejected (doesn't count against the float).
  const e2 = await w.call('POST', `/api/me/work/${S.priya}/expenses`, { ...base, amount: '30', vendor: 'Gas station', category: 'Transportation', noReceiptReason: 'Pump receipt printer was out' }, S.priyaTok);
  ids.e2 = e2.data.id;

  // Kira (a teammate) paid $20 of her own money for craft services, on a budget line.
  const k1 = await w.call('POST', `${P()}/expenses`, { spentOn: MON, vendor: 'Corner deli', amount: '20', category: 'Other', budgetLineId: ids.craft, paidWith: 'own_money', noReceiptReason: 'Lost it' }, S.kira);
  assert.equal(k1.status, 200, JSON.stringify(k1.data));
  ids.k1 = k1.data.id;
  // Joey puts $300 on the company card (left waiting, so it isn't counted).
  const j1 = await w.call('POST', `${P()}/expenses`, { spentOn: TUE, vendor: 'Warehouse rental', amount: '300', category: 'Locations', budgetLineId: ids.loc, paidWith: 'company_card', receiptUrl: 'https://drive.example.com/r2.pdf' }, S.joey);
  assert.equal(j1.status, 200);

  // Kira sees only her own; the producer sees everything.
  const kl = (await w.call('GET', `${P()}/expenses`, undefined, S.kira)).data;
  assert.deepEqual(kl.expenses.map((e) => e.id), [ids.k1]);
  assert.equal(kl.canApprove, false);
  assert.equal((await w.call('POST', `/api/expenses/${ids.e1}/approve`, {}, S.kira)).status, 403);
  const jl = (await w.call('GET', `${P()}/expenses`, undefined, S.joey)).data;
  assert.equal(jl.expenses.length, 4);
  const pe = jl.expenses.find((e) => e.id === ids.e1);
  assert.equal(pe.holderKey, `person:${S.priya}`); // a person can only spend from their own float
  assert.deepEqual(pe.tags, ['batteries', 'day 1']);
  const kx = jl.expenses.find((e) => e.id === ids.k1);
  assert.equal(kx.category, 'Catering & Craft'); // follows its budget line

  assert.equal((await w.call('POST', `/api/expenses/${ids.e1}/approve`, {}, S.joey)).status, 200);
  assert.equal((await w.call('POST', `/api/expenses/${ids.e1}/reimbursed`, {}, S.joey)).status, 400); // petty cash, nothing to pay back
  assert.equal((await w.call('POST', `/api/expenses/${ids.e2}/reject`, { reason: 'Gas goes on the company card' }, S.joey)).status, 200);
  assert.equal((await w.call('POST', `/api/expenses/${ids.k1}/approve`, {}, S.joey)).status, 200);
  assert.equal((await w.call('POST', `/api/expenses/${ids.k1}/reimbursed`, {}, S.joey)).status, 200);

  // Balance = issued - returned - approved petty cash spending.
  let bal = (await w.call('GET', `${P()}/expenses`, undefined, S.joey)).data.balances.find((b) => b.holderKey === `person:${S.priya}`);
  assert.equal(bal.spentCents, 4550);
  assert.equal(bal.balanceCents, 15450);
  assert.equal((await w.call('POST', `${P()}/petty-cash`, { holder: `person:${S.priya}`, kind: 'return', amount: '500' }, S.joey)).status, 400);
  const ret = await w.call('POST', `${P()}/petty-cash`, { holder: `person:${S.priya}`, kind: 'return', amount: '50' }, S.joey);
  assert.equal(ret.data.balance.balanceCents, 10450);
  const mine = (await w.call('GET', `/api/me/work/${S.priya}/pay`, undefined, S.priyaTok)).data;
  assert.equal(mine.pettyCash.balanceCents, 10450);
  assert.equal(mine.expenses.length, 2);
  assert.equal(mine.expenses.find((e) => e.id === ids.e2).status, 'rejected');
  // She fixes the rejected one; it goes back to waiting.
  const fixed = await w.call('PATCH', `/api/me/work/${S.priya}/expenses/${ids.e2}`, { ...base, amount: '30', vendor: 'Gas station', category: 'Transportation', noReceiptReason: 'Pump receipt printer was out', paidWith: 'own_money' }, S.priyaTok);
  assert.equal(fixed.status, 200);
  assert.equal((await w.call('PATCH', `/api/me/work/${S.priya}/expenses/${ids.e1}`, base, S.priyaTok)).status, 400); // approved is locked
  assert.equal((await w.call('GET', `/api/me/work/${S.ava}/pay`, undefined, S.avaTok)).data.expenses.length, 0);
});

test('live budget report: planned vs actual from approved timecards and expenses', async () => {
  assert.equal((await w.call('GET', `${P()}/budget`, undefined, S.kira)).status, 403);
  const r = (await w.call('GET', `${P()}/budget`, undefined, S.joey)).data;
  const cat = (c) => r.categories.find((x) => x.category === c);
  // Camera: Priya's labor ($1,050 + $437.50, on the DP line) + her $45.50 petty cash (no line).
  assert.equal(cat('Camera').actualCents, 105000 + 43750 + 4550);
  assert.equal(cat('Camera').plannedCents, 100000);
  assert.equal(cat('Camera').over, true);
  assert.equal(cat('Camera').lines[0].actualCents, 148750);
  assert.equal(cat('Camera').unassignedCents, 4550);
  assert.equal(cat('Camera').remainingCents, 100000 - 153300);
  assert.equal(cat('Catering & Craft').actualCents, 2000);
  assert.equal(cat('Catering & Craft').pctUsed, 20);
  assert.equal(cat('Catering & Craft').over, false);
  assert.equal(cat('Locations').actualCents, 0); // the card charge is still waiting
  assert.equal(cat('Transportation'), undefined); // fixed gas expense not approved yet
  assert.equal(cat('Cast'), undefined); // Ava is deferred, $0
  assert.equal(r.totals.plannedCents, 135000);
  assert.equal(r.totals.actualCents, 155300);
  assert.equal(r.totals.remainingCents, 135000 - 155300);
  assert.equal(r.totals.over, true);
  assert.deepEqual(r.notes, []);

  // CSV export.
  const csv = await w.call('GET', `${P()}/budget.csv`, undefined, S.joey);
  assert.match(csv.headers.get('content-type'), /^text\/csv/);
  assert.match(csv.headers.get('content-disposition'), /filename="budget-static-bloom-\d{4}-\d{2}-\d{2}\.csv"/);
  const lines = csv.data.raw.trim().split('\r\n');
  assert.equal(lines[0], 'Category,Line,Planned,Actual,Remaining,% used,Over budget');
  assert.ok(lines.includes('Camera,DP and camera crew,1000.00,1487.50,-487.50,148.8,Yes'));
  assert.ok(lines.includes('Camera,Not on a budget line,,45.50,,,'));
  assert.ok(lines.includes('Camera,Category total,1000.00,1533.00,-533.00,153.3,Yes'));
  assert.ok(lines.includes('All categories,Total,1350.00,1553.00,-203.00,115.0,Yes'));

  // With Timecards switched off for this project, labor drops out and the report says so.
  assert.equal((await w.call('PUT', `${P()}/modules`, { module: 'timecards', enabled: false }, S.joey)).status, 200);
  const off = (await w.call('GET', `${P()}/budget`, undefined, S.joey)).data;
  assert.equal(off.sources.timecards, false);
  assert.equal(off.categories.find((x) => x.category === 'Camera').actualCents, 4550);
  assert.match(off.notes[0], /Timecards are switched off/);
  assert.equal((await w.call('GET', `${P()}/timecards`, undefined, S.joey)).data.code, 'module_off');
  assert.equal((await w.call('GET', `/api/me/work/${S.priya}/pay`, undefined, S.priyaTok)).data.timecards, undefined);
  assert.equal((await w.call('PUT', `${P()}/modules`, { module: 'timecards', enabled: true }, S.joey)).status, 200);

  // Removing a line moves its spending to "not on a line" in the same category.
  assert.equal((await w.call('DELETE', `/api/budget-lines/${ids.craft}`, undefined, S.joey)).status, 200);
  const after = (await w.call('GET', `${P()}/budget`, undefined, S.joey)).data;
  const craft = after.categories.find((x) => x.category === 'Catering & Craft');
  assert.equal(craft.lines.length, 0);
  assert.equal(craft.unassignedCents, 2000);
});

test('activity log records money changes', async () => {
  const log = (await w.call('GET', `${P()}/activity`, undefined, S.joey)).data.activity.map((a) => a.action);
  for (const a of ['pay_rules_changed', 'rate_set', 'timecard_submitted', 'timecard_dept_approved', 'timecard_approved', 'timecard_rejected', 'timecard_resubmitted',
    'timecards_exported', 'expense_submitted', 'expense_approved', 'expense_rejected', 'expense_reimbursed', 'petty_cash_issued', 'petty_cash_returned',
    'budget_line_added', 'budget_line_removed', 'budget_exported']) assert.ok(log.includes(a), a);
});
