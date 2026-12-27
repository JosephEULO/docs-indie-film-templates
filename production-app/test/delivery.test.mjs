// Actor delivery dates under the December 23, 2026 agreement (1.1, 1.3, 1.6), and that the April 8, 2025 agreement and
// crew keep their own clocks.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { deliveryPlan, personState } from '../worker/src/delivery.js';
import { startWorker, seedProduction } from './harness.mjs';

const TODAY = '2027-03-01';
const project = (dates = {}, actor) => ({ dates: JSON.stringify(dates), settings: JSON.stringify(actor ? { delivery: { actor } } : {}) });
const actor = (deal = {}, extra = {}) => ({ kind: 'actor', status: 'Signed', deal: JSON.stringify({ agreement: '2026-12-23', ...deal }), delivery: '{}', credit: '{}', ...extra });
const ev = (kind, happened_on) => ({ kind, happened_on });
const plan = (p, pr, events = [], deliveries = [], today = TODAY) => deliveryPlan(p, pr, events, deliveries, today);
const copy = (pl) => pl.items.find((i) => i.kind === 'scenes');
const film = (pl) => pl.items.find((i) => i.kind === 'full');

test('90 days from the last scheduled shoot day, expected until the shoot wraps', () => {
  let c = copy(plan(actor(), project({ shootEnd: '2027-03-10' })));
  assert.equal(c.due, '2027-06-08');
  assert.equal(c.expected, true);
  c = copy(plan(actor(), project({ shootEnd: '2027-03-10' }), [ev('wrap', '2027-02-20')]));
  assert.equal(c.due, '2027-05-21', 'the real wrap date takes over');
  assert.equal(c.expected, false);
});

test('call sheets move the last shoot day when they run past the key date; picture lock and cut scenes change nothing', () => {
  const p = project({ shootEnd: '2027-03-10' });
  assert.equal(copy(plan(actor(), p, [ev('shoot_day', '2027-03-08')])).due, '2027-06-08');
  assert.equal(copy(plan(actor(), p, [ev('shoot_day', '2027-03-12')])).due, '2027-06-10');
  assert.equal(copy(plan(actor(), p, [ev('picture_lock', '2027-01-01'), ev('scene_cut', '2027-01-01'), ev('festival', '2027-02-01')])).due, '2027-06-08');
});

test('the project\'s standard and each actor\'s own memo can change the days', () => {
  const p = project({ shootEnd: '2027-03-10' }, { workCopyDays: 80 });
  assert.equal(copy(plan(actor(), p)).due, '2027-05-29');
  assert.equal(copy(plan(actor({ workCopyDays: 30 }), p)).due, '2027-04-09');
});

test('before the release, whichever comes first', () => {
  const wrap = ev('wrap', '2027-02-20');
  let c = copy(plan(actor(), project({ release: '2027-04-01' }), [wrap]));
  assert.equal(c.due, '2027-03-31', 'the day before a planned release');
  assert.equal(c.expected, true);
  assert.equal(copy(plan(actor(), project({ release: '2027-12-01' }), [wrap])).due, '2027-05-21');
  c = copy(plan(actor(), project({}), [wrap, ev('release', '2027-02-25')]));
  assert.equal(c.due, '2027-02-24');
  assert.equal(c.late, true, 'released before they had it');
});

test('an expected date never counts as missed; a real one does', () => {
  const p = project({ shootEnd: '2026-10-01' });
  assert.equal(copy(plan(actor(), p)).late, false);
  const late = plan(actor(), p, [ev('wrap', '2026-10-01')]);
  assert.equal(copy(late).late, true);
  assert.equal(personState(actor(), late).side, 'Deadline missed');
  // A planned release day that went by without a release sets no deadline.
  assert.equal(copy(plan(actor(), project({ release: '2027-02-01' }), [ev('wrap', '2027-01-20')])).due, '2027-04-20');
});

test('one extension moves the date, but never past the release', () => {
  const a = actor({}, { delivery: JSON.stringify({ extensionUsedDays: 14 }) });
  const wrap = ev('wrap', '2027-02-20');
  assert.equal(copy(plan(a, project(), [wrap])).due, '2027-06-04');
  assert.equal(copy(plan(a, project({ release: '2027-05-25' }), [wrap])).due, '2027-05-24');
});

test('final film: 30 days after the release; late is overdue, not a lost image right; none if it isn\'t releasing', () => {
  const got = [{ kind: 'scenes', delivered_at: '2027-01-10T00:00:00Z', received_at: '2027-01-10T00:00:00Z' }];
  const events = [ev('wrap', '2026-12-01'), ev('release', '2027-01-15')];
  const pl = plan(actor(), project(), events, got);
  assert.equal(film(pl).due, '2027-02-14');
  assert.equal(personState(actor(), pl).side, 'Delivery overdue');
  const none = plan(actor(), project(), [ev('wrap', '2027-02-20'), ev('not_releasing', '2027-02-25')]);
  assert.equal(film(none), undefined);
  assert.equal(copy(none).due, '2027-05-21', 'still owed if the film never comes out');
});

test('April 8, 2025 actors and crew keep their clocks', () => {
  const april = { kind: 'actor', status: 'Signed', deal: '{}', delivery: '{}', credit: '{}' };
  const events = [ev('wrap', '2027-01-01'), ev('scene_cut', '2027-02-10'), ev('picture_lock', '2027-02-20')];
  const pl = plan(april, project({ shootEnd: '2027-01-01' }, { workCopyDays: 90, extensionDays: 30 }), events);
  assert.equal(copy(pl).due, '2027-02-24');
  assert.equal(film(pl).due, '2027-03-22');
  assert.equal(personState(april, pl).side, 'Deadline missed');
  const crew = { ...april, kind: 'crew', deal: JSON.stringify({ agreement: '2026-12-23' }) };
  const c = plan(crew, project({ shootEnd: '2027-01-01' }), [...events, ev('festival', '2027-02-25')]);
  assert.equal(c.items.length, 1);
  assert.equal(c.items[0].due, '2027-04-26');
});

// --- Through the app -----------------------------------------------------------------------------------
let w; let S;
before(async () => { w = await startWorker('delivery'); S = await seedProduction(w); });
after(async () => { await w?.dispose(); });

test('a new actor\'s memo starts at 90, can\'t be left blank, and only goes out with a shoot end date', async () => {
  const project2 = (await w.call('POST', `/api/studios/${S.studio}/projects`, { title: 'No dates', type: 'Short', phases: [1], modules: {}, settings: {}, dates: {} }, S.joey)).data.id;
  const a = await w.call('POST', `/api/projects/${project2}/people`, { kind: 'actor', name: 'Noa Reyes', email: 'noa@example.com', role: 'Lee' }, S.joey);
  const get = async () => (await w.call('GET', `/api/people/${a.data.id}`, undefined, S.joey)).data.person;
  assert.equal((await get()).deal.workCopyDays, 90);
  await w.call('PATCH', `/api/people/${a.data.id}`, { deal: { compensation: ['credit'], workCopyDays: '' } }, S.joey);
  assert.equal((await get()).deal.workCopyDays, 90);
  await w.call('PATCH', `/api/people/${a.data.id}`, { deal: { compensation: ['credit'], workCopyDays: 45 } }, S.joey);
  assert.equal((await get()).deal.workCopyDays, 45, 'one actor can have their own number');
  const tok = await w.emailSignIn('noa@example.com', 'Noa Reyes');
  await w.call('POST', `/api/invite/${a.data.inviteLink.split('/invite/')[1]}/accept`, {}, tok);
  await w.call('POST', `/api/me/work/${a.data.id}/profile`, { legalName: 'Noa Reyes', noImdb: true }, tok);
  assert.equal((await w.call('POST', `/api/people/${a.data.id}/send-memo`, {}, S.joey)).data.code, 'no_shoot_end');
  await w.call('PATCH', `/api/projects/${project2}`, { dates: { shootEnd: '2027-02-01' } }, S.joey);
  assert.equal((await w.call('POST', `/api/people/${a.data.id}/send-memo`, {}, S.joey)).status, 200);
  const mine = (await w.call('GET', `/api/me/work/${a.data.id}`, undefined, tok)).data.person;
  const item = mine.delivery.items.find((i) => i.kind === 'scenes');
  assert.equal(item.due, '2027-03-18', 'the actor sees a real date before they agree');
  assert.equal(item.expected, true);
  assert.equal(mine.deal.finalFilmDays, 30, 'blanks go out as the standard');
});

test('extension: written notice on the actor\'s page, once, and refused when the release is the deadline', async () => {
  const day = (n) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10);
  await w.call('PATCH', `/api/projects/${S.project}`, { dates: { release: day(30) } }, S.joey);
  await w.call('POST', `/api/projects/${S.project}/events`, { kind: 'wrap', date: day(-5) }, S.joey);
  const no = await w.call('POST', `/api/people/${S.ava}/extension`, {}, S.joey);
  assert.equal(no.status, 400);
  assert.match(no.data.error, /before the release/);
  await w.call('PATCH', `/api/projects/${S.project}`, { dates: { release: '' } }, S.joey);
  assert.equal((await w.call('POST', `/api/people/${S.ava}/extension`, {}, S.joey)).status, 200);
  const p = (await w.call('GET', `/api/me/work/${S.ava}`, undefined, S.avaTok)).data.person;
  assert.equal(p.delivery.items.find((i) => i.kind === 'scenes').due, day(-5 + 60 + 30), 'their memo says 60 days');
  assert.equal(p.delivery.extensionNotice.days, 30);
  assert.equal(p.delivery.extensionNotice.at.slice(0, 10), day(0));
  assert.equal((await w.call('POST', `/api/people/${S.ava}/extension`, {}, S.joey)).status, 400);
  const mail = (await w.db.prepare(`select body from outbox where kind = 'extension'`).all()).results;
  assert.equal(mail.length, 1);
  assert.match(mail[0].body, /can't move past the release/);
});
