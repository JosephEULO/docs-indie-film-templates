// The dates board: its switch, dates people add, the ones the app already knows, post-production, and what reaches the dashboard.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction, daysAgo } from './harness.mjs';
import { autoDates, dateNeeds } from '../worker/src/dates.js';
import { countdown, draftOf, dropOn, lanesOf, leadOf, monthsOf, postOf, titleOf } from '../native/src/lib/datesBoard.js';
import { scheduleRows } from '../native/src/lib/schedule.js';
import { openScreens } from '../native/src/lib/screens.js';
import { say } from '../native/src/lib/home.js';

let w, S; const on = async (m, enabled = true) => assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled }, S.dana)).status, 200); const at = () => `/api/projects/${S.project}/dates`;
const read = async (who = S.joey) => (await w.call('GET', at(), undefined, who)).data; const add = async (b, who = S.joey) => w.call('POST', at(), b, who); const T = '2027-01-01';
before(async () => { w = await startWorker('dates'); S = await seedProduction(w, { modules: ['cast'] }); });
after(async () => { await w?.dispose(); });

test('it has its own switch, off, and the screen shows only while it is on', async () => {
  const m = (await w.call('GET', `/api/projects/${S.project}`, undefined, S.joey)).data.modules.find((x) => x.id === 'dates_board'); assert.deepEqual([m.on, m.label], [false, 'Dates board']); assert.equal((await read()).code, 'module_off'); assert.equal((await add({ title: 'x' })).status, 403);
  assert.ok(openScreens([{ id: 'dates_board', on: true }], false).includes('dates')); assert.ok(!openScreens([{ id: 'dates_board', on: false }], true).includes('dates')); await on('dates_board'); assert.equal((await read()).canEdit, true);
});
test('a date is added, changed, finished, reopened and taken off, and each is on the record', async () => {
  assert.equal((await add({ title: '  ' })).status, 400); assert.equal((await add({ title: 'A', due: '2027-02-30' })).status, 400); assert.equal((await add({ title: 'A', who: 'nobody' })).data.code, 'not_on_team');
  const me = (await read()).team[0]; const { id } = (await add({ title: ' Book  the van ', due: daysAgo(-3), who: me.id, page: 'shoot', remind: 3, note: 'Two axles' })).data; const one = async () => (await read()).cards.find((d) => d.id === id);
  assert.deepEqual(await one(), { id, title: 'Book the van', due: daysAgo(-3), page: 'shoot', note: 'Two axles', who: me.id, whoName: me.name, remind: 3, step: null, state: 'todo', doneOn: null });
  await w.call('PATCH', `/api/dates/${id}`, { state: 'done' }, S.joey); assert.equal((await one()).doneOn, daysAgo(0)); await w.call('PATCH', `/api/dates/${id}`, { state: 'doing', due: '' }, S.joey); assert.deepEqual([(await one()).doneOn, (await one()).due, (await one()).title], [null, null, 'Book the van']);
  assert.equal((await w.call('PATCH', `/api/dates/${id}`, { due: 'soon' }, S.joey)).status, 400); assert.equal((await w.call('DELETE', `/api/dates/${id}`, undefined, S.joey)).status, 200); assert.equal(await one(), undefined); assert.equal((await w.call('PATCH', `/api/dates/${id}`, { due: '' }, S.joey)).status, 404);
  const log = (await w.call('GET', `/api/projects/${S.project}/activity`, undefined, S.joey)).data.activity.map((r) => r.action); for (const a of ['date_added', 'date_done', 'date_moved', 'date_removed']) assert.ok(log.includes(a), a);
});
test('a viewer reads it, a stranger and the cast don\'t, and only a producer moves picture lock', async () => {
  const vi = await w.emailSignIn('vi@example.com', 'Vi Lane'); await w.call('POST', `/api/studios/${S.studio}/team`, { email: 'vi@example.com', role: 'viewer' }, S.joey); const ed = await w.emailSignIn('ed@example.com', 'Ed Ito'); await w.call('POST', `/api/studios/${S.studio}/team`, { email: 'ed@example.com', role: 'editor' }, S.joey);
  assert.equal((await read(vi)).canEdit, false); assert.equal((await add({ title: 'x' }, vi)).status, 403); assert.equal((await w.call('GET', at(), undefined, S.avaTok)).status, 404); assert.equal((await w.call('GET', at())).status, 401);
  const plan = (days, who) => w.call('PUT', `${at()}/post`, { days }, who); assert.equal((await plan({ assembly: '2027-02-01', color: '2027-04-01' }, ed)).status, 200); assert.equal((await plan({ lock: '2027-03-10' }, ed)).status, 403);
  assert.equal((await plan({ assembly: '2027-02-08', color: '', lock: '2027-03-10', sound: '2027-04-20' }, S.joey)).status, 200); const r = await read(); assert.deepEqual(r.cards.filter((d) => d.step).map((d) => [d.step, d.due, d.title]), [['assembly', '2027-02-08', 'Assembly cut'], ['sound', '2027-04-20', 'Sound']]);
  assert.equal(r.days.lock, '2027-03-10'); assert.equal(r.cards.find((d) => d.auto === 'lock').due, '2027-03-10'); assert.equal((await plan({ sound: '2027-13-01' }, S.joey)).status, 400);
  const step = r.cards.find((d) => d.step === 'sound'); await w.call('PATCH', `/api/dates/${step.id}`, { title: 'Other', page: 'prep', state: 'doing' }, ed); const s2 = (await read()).cards.find((d) => d.id === step.id); assert.deepEqual([s2.title, s2.page, s2.state], ['Sound', 'post', 'doing'], 'a step keeps its name');
});
test('the dates a project already has show up by themselves, and only from modules that are on', async () => {
  const kinds = async () => (await read()).cards.filter((d) => d.auto).map((d) => d.auto).sort(); const waits = (await read()).cards.filter((d) => d.auto === 'copies'); assert.ok(waits.length && waits.every((d) => !d.due && d.waits));
  await w.call('POST', `/api/projects/${S.project}/events`, { kind: 'picture_lock', date: daysAgo(1) }, S.joey); const r = await read(); assert.deepEqual([r.cards.find((d) => d.auto === 'lock').state, r.cards.find((d) => d.auto === 'copies' && d.what === 'full' && !d.crew).due], ['done', daysAgo(-29)]);
  assert.ok(!(await kinds()).includes('sheet')); await on('calls'); await w.call('POST', `/api/projects/${S.project}/callsheets`, { date: daysAgo(-5), totalDays: 1 }, S.joey); const sheet = (await read()).cards.find((d) => d.auto === 'sheet'); assert.deepEqual([sheet.due, titleOf(sheet)], [daysAgo(-4), 'Send the call sheet for day 1']);
  await on('cot'); const c = await w.call('POST', `/api/projects/${S.project}/cot/items`, { title: 'Diner release', category: 'location', status: 'signed', expiresOn: daysAgo(-20) }, S.joey); assert.equal(c.status, 200, JSON.stringify(c.data)); assert.ok((await kinds()).includes('right'));
  await on('cast', false); await on('cot', false); assert.deepEqual((await kinds()).filter((k) => ['copies', 'right'].includes(k)), []); await on('cast'); await on('cot');
});
test('the dashboard says what\'s close, to the person it\'s with, or to whoever runs the project', async () => {
  await on('my_dashboard'); const home = async (who) => (await w.call('GET', '/api/me/home', undefined, who)).data.needs.filter((n) => n.kind === 'date').map((n) => n.title || n.name); const ed = await w.emailSignIn('ed@example.com', 'Ed Ito'); const edId = (await read()).team.find((p) => p.name === 'Ed Ito').id;
  await add({ title: 'Ed\'s', due: daysAgo(-2), who: edId }); await add({ title: 'Anyone\'s', due: daysAgo(-6) }); await add({ title: 'Far', due: daysAgo(-40) }); await add({ title: 'Late', due: daysAgo(2) }); await add({ title: 'Finished', due: daysAgo(1), state: 'done' });
  assert.deepEqual([await home(S.joey), await home(ed), await home(S.avaTok)], [['Late', 'Anyone\'s', 'Diner release'], ['Ed\'s'], []]); await on('dates_board', false); assert.deepEqual(await home(S.joey), []); await on('dates_board');
  const old = await startWorker('dates-old'); const O = await seedProduction(old, { modules: ['cast'] }); await old.db.prepare("delete from app_modules where id = 'dates_board'").run(); await old.db.prepare('drop table date_cards').run(); await old.call('PUT', '/api/admin/modules/my_dashboard', { enabled: true }, O.dana);
  assert.equal((await old.call('GET', '/api/me/home', undefined, O.joey)).status, 200, 'safe before its table is there'); assert.equal((await old.call('GET', `/api/projects/${O.project}/dates`, undefined, O.joey)).data.code, 'module_off'); await old.dispose();
});

const card = (id, due, more) => ({ id, title: id, due, state: 'todo', remind: 7, page: 'prep', ...more }); const cards = [card('late', '2026-12-30'), card('week', '2027-01-08'), card('month', '2027-01-09'), card('later', '2027-02-01'), card('none', null), card('done', '2026-12-01', { state: 'done', doneOn: '2026-11-30' }), card('doing', '2027-01-20', { state: 'doing' }), { id: '~prep', auto: 'prep', due: '2026-12-31', state: 'todo', passes: true, page: 'prep' }];
test('a card moves lanes as its day gets closer, and a day that only arrives is done once it has', () => {
  const by = (v, t) => Object.fromEntries(lanesOf(cards, v, t).map((l) => [l.id, l.cards.map((d) => d.id)])); assert.deepEqual(by('day', T), { late: ['late'], week: ['week'], month: ['month', 'doing'], later: ['later'], none: ['none'], done: ['~prep', 'done'] });
  assert.deepEqual(by('day', '2027-01-02').week, ['week', 'month']); assert.deepEqual(by('progress', T), { todo: ['late', 'week', 'month', 'later', 'none'], doing: ['doing'], done: ['~prep', 'done'] }); assert.ok(!('late' in by('day', '2026-12-30')));
});
test('how long is left, in words', () => {
  const say1 = (due, more) => countdown(card('a', due, more), T); assert.deepEqual([say1('2027-01-01')[0], say1('2027-01-02')[0], say1('2027-01-06')[0], say1('2027-04-01')[0], say1('2026-12-31')[0]], ['Today', 'Tomorrow', 'In 5 days', 'In 13 weeks', '1 day late']);
  assert.deepEqual([say1('2027-01-02')[1], say1('2027-01-06')[1], say1('2027-01-20')[1], say1('2027-01-20', { remind: 30 })[1]], ['warn', 'soon', 'quiet', 'soon']); assert.deepEqual(say1(null), ['No day yet', 'quiet']); assert.equal(countdown({ ...card('r', '2026-12-30'), auto: 'right', name: 'Song' }, T)[0], 'Ran out 2 days ago');
  assert.equal(leadOf(cards, T), 'One date is late, and one more comes in the next 7 days.'); assert.equal(leadOf([card('Wrap', '2027-03-01')], T), 'Nothing in the next 7 days. Next is Wrap, Mar 1, 2027.'); assert.equal(leadOf([], T), '');
});
test('a new date starts in prep, or in the part of the film on show', () => { assert.deepEqual([draftOf(null, '').page, draftOf(null, 'post').page, draftOf({ page: 'shoot' }, 'post').page], ['prep', 'post', 'shoot']); });
test('letting a card go somewhere else', () => {
  const c = cards[1]; assert.deepEqual([dropOn(c, 'done', T), dropOn(c, 'week', T), dropOn(c, 'later', T), dropOn(c, 'doing', T), dropOn(c, 'todo', T), dropOn(c, 'none', T), dropOn(c, 'late', T)], [{ state: 'done' }, null, { open: true }, { state: 'doing' }, null, { due: '' }, null]);
  assert.deepEqual([dropOn(cards[5], 'later', T), dropOn(cards[5], 'done', T), dropOn(cards[7], 'done', T)], [{ state: 'todo' }, null, null]);
});
test('the timeline puts today in its place, and post-production runs step to step', () => {
  const m = monthsOf(cards, T); assert.deepEqual(m.map((x) => [x.key, x.rows.map((r) => r.d.id)]), [['2026-11', ['done']], ['2026-12', ['late', '~prep']], ['2027-01', ['week', 'month', 'doing']], ['2027-02', ['later']]]); assert.equal(m.flatMap((x) => x.rows).find((r) => r.today).d.id, 'week');
  const steps = [card('a', '2027-02-05', { step: 'assembly' }), card('c', '2027-04-01', { step: 'color' }), card('s', '2027-03-20', { step: 'sound' }), { id: '~lock', auto: 'lock', due: '2027-03-15', state: 'todo' }]; const p = postOf(steps, { shootEnd: '2027-01-17' });
  assert.deepEqual([p.set, p.rows.map((r) => (r.clip ? Math.round((r.clip.to - r.clip.from) / 864e5) : 0)), p.mixed], [3, [19, 0, 38, 0, 17, 1, 0], ['Sound is before color']]); assert.equal(scheduleRows(p.rows.map((r) => ({ key: r.id, name: r.name, clips: r.clip ? [r.clip] : [] }))).rows.length, 7); assert.equal(scheduleRows([{ clips: [] }]), null);
});
test('copies that go out together are one card, and every kind has a name and a line on the dashboard', () => {
  const person = (name, items, kind = 'actor') => ({ row: { name, kind, status: 'Signed', delivery: '{}' }, plan: { items } }); const full = (more) => ({ kind: 'full', due: '2027-04-14', triggerLabel: 'picture lock', daysLeft: 9, deliveredAt: null, ...more });
  const get = (people, dates = {}) => autoDates({ project: { settings: '{}' }, dates, people, today: T }).filter((d) => d.auto === 'copies'); const two = get([person('Cal', [full()]), person('Rhea', [full()]), person('Mara', [full({ deliveredAt: '2027-01-02T00:00:00Z' })])]);
  assert.deepEqual([two.length, two[0].state, titleOf(two[0])], [1, 'doing', 'Send Cal and Rhea their copies']); assert.equal(titleOf(get([person('Cal', [full({ deliveredAt: '2027-01-02T00:00:00Z' })])])[0]), 'Copies sent to the cast');
  const w8 = get([person('Cal', [full({ due: null })])], { lock: '2027-03-15' })[0]; assert.deepEqual([w8.waits, countdown(w8, T)[0]], [{ days: 30, from: 'picture lock', maybe: '2027-04-14' }, 'About Apr 14, 2027']);
  for (const auto of ['prep', 'shoot_start', 'shoot_end', 'lock', 'release', 'sheet', 'right']) assert.ok(!/undefined|A date/.test(titleOf({ auto, n: 1, name: 'Song' })), auto);
  const needs = dateNeeds({ me: 'me', run: true, today: T, cards: [card('mine', '2027-01-03', { who: 'me' }), card('yours', '2027-01-03', { who: 'you' }), { id: '~right', auto: 'right', name: 'Song', due: '2027-01-20', remind: 30, state: 'todo' }, { id: '~lock', auto: 'lock', due: '2026-12-30', state: 'todo' }, { id: '~copies', auto: 'copies', due: T, state: 'todo' }] });
  assert.deepEqual(needs.map((n) => say({ ...n, projectId: 'x', project: 'Static Bloom' })).map((s) => [s.ask, s.why, s.late]), [['Lock the picture', 'Static Bloom, was due Dec 30, 2026', true], ['mine', 'Static Bloom, due Jan 3, 2027', false], ['Renew Song', 'Static Bloom, it runs out Jan 20, 2027', false]]);
});
