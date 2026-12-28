// Setting a project up and changing its settings: the choices in the native app, and what the server does with them.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import { scheduleOf } from '../native/src/lib/schedule.js';
import { changesOf, dateTrouble, fresh, NO_NAME, offered, owedTrouble, setupBody, setupTrouble, startsIn, TYPES, withEdits } from '../native/src/lib/setup.js';

let w; let S; const P = () => `/api/projects/${S.project}`; const call = (m, p, b, t = S.joey) => w.call(m, p, b, t); const film = async () => (await call('GET', P())).data.project;
before(async () => { w = await startWorker('setup'); S = await seedProduction(w); });
after(async () => { await w?.dispose(); });

test('dates in the wrong order are pointed out, and any of them can be missing', () => {
  assert.equal(dateTrouble({}), ''); assert.equal(dateTrouble({ shootStart: '2027-01-15', lock: '2027-03-01' }), ''); assert.equal(dateTrouble({ shootStart: '2027-01-15', shootEnd: '2027-01-15' }), '');
  assert.equal(dateTrouble({ shootStart: '2027-01-15', shootEnd: '2027-01-10' }), 'The last shoot day is before the first shoot day. Check the two dates.');
  assert.equal(dateTrouble({ shootEnd: '2027-05-15', shootStart: '', lock: '2027-03-01' }), 'Picture lock is before the last shoot day. Check the two dates.');
});
test('prep on the schedule starts the day they picked', () => {
  const p = { created_at: '2026-12-01T10:00:00Z', dates: { shootStart: '2027-01-15' } }; const days = (x) => scheduleOf(x).clips.find((k) => k.track === 'prep').days;
  assert.equal(days(p), 45); assert.equal(days({ ...p, dates: { ...p.dates, prep: '2027-01-05' } }), 10);
});
test('only what changed is sent', () => {
  const p = { title: 'A', type: 'Short', dates: { lock: '2027-03-01' }, settings: { delivery: { actor: { scenesOn: true, scenesDays: 14, fullDays: 30, extensionDays: 30, fullTrigger: 'picture_lock' }, crew: { fullDays: 60, extensionDays: 30 } } } };
  assert.equal(changesOf(p, null), null); assert.equal(changesOf(p, { title: 'A ', dates: { release: '' }, delivery: { actor: { fullDays: '30', backstop: null } } }), null);
  assert.deepEqual(changesOf(p, { dates: { lock: '' }, delivery: { crew: { fullDays: '45' } } }), { dates: { lock: '' }, settings: { delivery: { crew: { fullDays: '45' } } } });
  const now = withEdits(p, { delivery: { actor: { fullDays: '' } } }); assert.equal(now.delivery.actor.scenesDays, 14); assert.equal(setupTrouble(now), 'Actors: Fill in the number of days.');
  assert.equal(setupTrouble(withEdits(p, { title: ' ' })), 'Give the project a title. A working title is fine.'); assert.equal(owedTrouble({ fullTrigger: 'fixed_date', extensionDays: 0 }), 'Pick the date the full copy is due.');
});
test('a project can be made with nothing filled in, and a module switched off stays off', async () => {
  const st = (await call('GET', `/api/studios/${S.studio}`)).data; const ask = offered(st.modules); assert.ok(ask.some((m) => m.id === 'cast')); assert.ok(!ask.some((m) => ['service', 'core'].includes(m.phase) || !m.appOn || m.id === 'activity_log'));
  const { id } = (await call('POST', `/api/studios/${S.studio}/projects`, setupBody(fresh()))).data; const a = (await call('GET', `/api/projects/${id}`)).data;
  assert.deepEqual([a.project.title, a.project.type, a.project.status], [NO_NAME, 'Other', startsIn([0])]); assert.ok(a.modules.find((m) => m.id === 'cast').on);
  const b = (await call('POST', `/api/studios/${S.studio}/projects`, setupBody({ ...fresh(), title: ' Night Ferry ', type: 'Short', phases: [2, 3], dates: { shootStart: '2027-02-01', lock: '' }, off: ['shots'] }))).data; const n = (await call('GET', `/api/projects/${b.id}`)).data;
  assert.deepEqual([n.project.title, n.project.type, n.project.status, n.project.dates], ['Night Ferry', 'Short', 'Production', { shootStart: '2027-02-01' }]); assert.deepEqual(['shots', 'cast'].map((k) => n.modules.find((m) => m.id === k).on), [false, true]);
});
test('every format the app offers is one the server keeps', async () => {
  for (const [t] of TYPES) { assert.equal((await call('PATCH', P(), { type: t })).status, 200); assert.equal((await film()).type, t); }
  await call('PATCH', P(), { type: 'Opera' }); assert.equal((await film()).type, 'Other');
});
test('new defaults reach whoever has no memo yet, and nobody whose memo has gone out', async () => {
  const people = (await call('GET', `${P()}/people`)).data.people; const [first] = people; const plan = async () => (await call('GET', `/api/people/${first.id}`)).data.person.delivery.setting; const kind = first.kind;
  const at = (status) => w.db.prepare('update people set status = ?2 where id = ?1').bind(first.id, status).run(); const days = (fullDays) => call('PATCH', P(), { settings: { delivery: { [kind]: { fullDays } } } });
  await at('Profile complete'); await days(41); assert.equal((await plan()).fullDays, 41);
  await at('Signed'); await days(77); assert.equal((await plan()).fullDays, 41); assert.equal((await film()).settings.delivery[kind].fullDays, 77);
  await call('PATCH', P(), { title: 'Renamed' }); assert.equal((await plan()).fullDays, 41);
});
test('a project\'s activity says who, and an editor can\'t read it or change the settings', async () => {
  const { activity } = (await call('GET', `${P()}/activity`)).data; assert.ok(activity[0].id && activity[0].actor_id && activity[0].actor_name); assert.ok(activity[0].id > activity[1].id);
  const eli = await w.emailSignIn('eli@example.com', 'Eli Park'); await call('POST', `/api/studios/${S.studio}/team`, { email: 'eli@example.com', role: 'editor' });
  assert.equal((await call('GET', `${P()}/activity`, undefined, eli)).status, 403); assert.equal((await call('PATCH', P(), { type: 'Short' }, eli)).status, 403);
});
