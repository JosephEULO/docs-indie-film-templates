// What You Got: the Worker runs locally with an in-memory database. Covers the switch (off), a database without the new
// tables, studio privacy and roles, one profile with several roles shown live and never copied, gear that follows its owner,
// people kept from a project, clashing saves, and taking someone off for good.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import { mergeRoles, splitRoles, departmentFor, matches, byOwner, kitLine, placeLine } from '../web/src/lib/studioList.js';
import { studioPages } from '../web/src/lib/pages.js';

let w, S, L;
const call = (method, path, body, tok = S.joey) => w.call(method, path, body, tok);
const list = async (tok) => (await call('GET', L, undefined, tok)).data;
const add = async (b, tok) => { const r = await call('POST', L, b, tok); assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data.id; };
const who = async (name) => (await list()).people.find((p) => p.name === name);

before(async () => {
  w = await startWorker('list');
  S = await seedProduction(w);      // Ava and Priya are on the project before the module is ever turned on
  L = `/api/studios/${S.studio}/list`;
  S.eli = await w.emailSignIn('eli@example.com', 'Eli Park');
  S.vic = await w.emailSignIn('vic@example.com', 'Vic Moreno');
  for (const [email, role] of [['eli@example.com', 'editor'], ['vic@example.com', 'viewer']]) await w.call('POST', `/api/studios/${S.studio}/team`, { email, role }, S.joey);
  S.stranger = await w.emailSignIn('stranger@example.com', 'Pat Doe');
});
after(async () => { await w?.dispose(); });

test('the switch starts off: every address says so, and adding people to a project keeps nothing', async () => {
  const m = (await call('GET', `/api/projects/${S.project}`)).data.modules.find((x) => x.id === 'studio_list');
  assert.deepEqual([m.on, m.appOn], [false, false]);
  for (const [method, path] of [['GET', L], ['POST', L], ['POST', `${L}/bring`], ['GET', `/api/projects/${S.project}/list`], ['PATCH', '/api/list/x'], ['DELETE', '/api/list/x'], ['GET', '/api/me/profile'], ['PUT', '/api/me/profile'], ['POST', '/api/me/gear']]) {
    assert.equal((await call(method, path, method === 'GET' ? undefined : {})).data.code, 'module_off', `${method} ${path}`);
  }
  assert.equal((await call('GET', '/api/me')).data.user.hasProfile, null);
  assert.equal((await call('GET', `/api/studios/${S.studio}`)).data.apps.studio_list, false);
  assert.equal((await w.db.prepare('select count(*) as n from studio_list').first()).n, 0);
});

test('the code is safe on a database that does not have the new tables and switch yet', async () => {
  const old = await startWorker('list-old');
  const O = await seedProduction(old);
  await old.db.prepare("delete from app_modules where id = 'studio_list'").run();
  await old.db.prepare('drop table studio_list').run(); await old.db.prepare('drop table profiles').run();
  assert.equal((await old.call('GET', '/api/me', undefined, O.joey)).data.user.hasProfile, null);
  for (const path of [`/api/studios/${O.studio}`, `/api/projects/${O.project}`, `/api/projects/${O.project}/people`]) assert.equal((await old.call('GET', path, undefined, O.joey)).status, 200);
  assert.equal((await old.call('POST', `/api/projects/${O.project}/people`, { kind: 'crew', name: 'New Person', email: 'new@example.com', role: 'PA' }, O.joey)).status, 200);
  assert.equal((await old.call('GET', `/api/studios/${O.studio}/list`, undefined, O.joey)).data.code, 'module_off');
  assert.equal((await old.call('PUT', '/api/admin/modules/studio_list', { enabled: true }, O.dana)).status >= 400, true);
  await old.dispose();
});

test('a profile is entered once, with several roles, and shows in the studio without being copied', async () => {
  assert.equal((await call('PUT', '/api/admin/modules/studio_list', { enabled: true }, S.dana)).status, 200);
  assert.equal((await call('GET', '/api/me')).data.user.hasProfile, false);
  const first = (await call('GET', '/api/me/profile')).data.profile;
  assert.deepEqual([first.name, first.roles, first.version], ['Joseph A. Eulo', [], 0]);
  const saved = await call('PUT', '/api/me/profile', { name: 'Joseph A. Eulo', roles: ['Writer', 'Producer', 'Director', 'director', ' '], phone: '+15555550100', available: 'Weekends', baseVersion: 0 });
  assert.deepEqual(saved.data.profile.roles, ['Writer', 'Producer', 'Director']);
  assert.equal((await call('GET', '/api/me')).data.user.hasProfile, true);
  assert.equal((await call('PUT', '/api/me/profile', { name: 'J', baseVersion: 1 })).status, 400);
  assert.equal((await call('PUT', '/api/me/profile', { name: 'Joey', imdb: 'http://evil.test/x', baseVersion: 1 })).status, 400);
  const clash = await call('PUT', '/api/me/profile', { name: 'Old Tab', baseVersion: 0 });
  assert.equal(clash.status, 409); assert.equal(clash.data.profile.phone, '+15555550100');
  const card = await who('Joseph A. Eulo');
  assert.equal(card.team, true); assert.deepEqual(card.roles, ['Writer', 'Producer', 'Director']); assert.equal(card.available, 'Weekends');
  assert.equal((await w.db.prepare("select name from profiles").first()).name, '');                       // the account keeps the name
  assert.equal((await w.db.prepare('select count(*) as n from studio_list').first()).n, 0);               // and nothing was copied to the list
  await call('PUT', '/api/me/profile', { ...saved.data.profile, roles: ['Writer', 'Director'], baseVersion: 1 });
  assert.deepEqual((await who('Joseph A. Eulo')).roles, ['Writer', 'Director']);
});

test('only the team sees the list; viewers look, editors change, strangers and cast get nothing', async () => {
  assert.equal((await call('GET', L, undefined, S.stranger)).status, 404);
  assert.equal((await call('GET', L, undefined, S.avaTok)).status, 404);
  assert.equal((await call('GET', `/api/projects/${S.project}/list`, undefined, S.stranger)).status, 404);
  assert.equal((await call('GET', L, undefined, undefined)).status, 200);
  assert.equal((await w.call('GET', L)).status, 401);
  const v = await call('GET', L, undefined, S.vic); assert.equal(v.status, 200); assert.equal(v.data.canEdit, false);
  assert.equal((await call('POST', L, { kind: 'place', name: 'Vic place' }, S.vic)).status, 403);
  const id = await add({ kind: 'place', name: 'Moonlight Diner', address: '14 Bowery', parking: 'Lot behind', source: 'borrow', from: 'Dee', secret: 'x' }, S.eli);
  assert.equal((await call('PATCH', `/api/list/${id}`, { name: 'Mine now' }, S.stranger)).status, 404);
  assert.equal((await call('PATCH', `/api/list/${id}`, { away: true }, S.vic)).status, 403);
  assert.equal((await call('GET', L, undefined, S.dana)).status, 200);
  await call('PATCH', `/api/list/${id}`, { notes: 'Closes at 9' }, S.dana);
  assert.equal((await w.db.prepare("select count(*) as n from activity_log where action = 'admin_list_edited'").first()).n, 1);
  assert.deepEqual((({ name, address, parking, source, from, notes }) => ({ name, address, parking, source, from, notes }))((await list()).places[0]),
    { name: 'Moonlight Diner', address: '14 Bowery', parking: 'Lot behind', source: 'borrow', from: 'Dee', notes: 'Closes at 9' });
});

test('people already on projects are brought in once, and new ones are kept as they are added', async () => {
  assert.equal((await list()).canBring, 2);
  assert.equal((await call('POST', `${L}/bring`, {}, S.vic)).status, 403);
  assert.equal((await call('POST', `${L}/bring`, {}, S.eli)).data.added, 2);
  assert.equal((await call('POST', `${L}/bring`, {})).data.added, 0);
  const priya = await who('Priya Raman');
  assert.deepEqual(priya.roles, ['Cinematographer']); assert.equal(priya.films[0].title, 'Static Bloom');
  assert.equal(priya.phone, '+15555550123'); assert.equal(priya.typed.phone, '');       // read from her own page, not copied
  assert.deepEqual((await who('Ava Lin')).roles, ['Actor']);                              // a character's name is not a role
  const other = (await call('POST', `/api/studios/${S.studio}/projects`, { title: 'Paper Boats', type: 'Short', phases: [0] })).data.id;
  const join = (b) => call('POST', `/api/projects/${other}/people`, b);
  assert.equal((await join({ kind: 'crew', name: 'Priya Raman', email: 'priya@example.com', role: 'Gaffer, Cinematographer' })).status, 200);
  assert.deepEqual((await who('Priya Raman')).roles, ['Cinematographer', 'Gaffer']);
  assert.equal((await join({ kind: 'crew', name: 'Noor Aziz', email: 'noor@example.com', role: 'Sound Mixer' })).status, 200);
  assert.deepEqual((await who('Noor Aziz')).roles, ['Sound Mixer']);
  assert.equal((await join({ kind: 'crew', name: 'Joseph A. Eulo', email: 'joey@example.com', role: 'Director' })).status, 200);
  assert.equal((await list()).people.filter((p) => p.email === 'joey@example.com').length, 1);   // a teammate is their own profile
  await call('PUT', `/api/projects/${other}/modules`, { module: 'studio_list', enabled: false });
  await join({ kind: 'crew', name: 'Kept Out', email: 'out@example.com', role: 'PA' });
  assert.equal(await who('Kept Out'), undefined);
});

test('one card per person: the same email is turned away, with who it belongs to', async () => {
  const dup = await call('POST', L, { kind: 'person', name: 'Someone', email: 'NOOR@example.com ' });
  assert.equal(dup.status, 400); assert.match(dup.data.error, /Noor Aziz is already here/);
  assert.match((await call('POST', L, { kind: 'person', name: 'Someone', email: 'joey@example.com' })).data.error, /on the team/);
  assert.equal((await call('POST', L, { kind: 'person', name: 'Someone', email: 'nope' })).status, 400);
  assert.equal((await call('POST', L, { kind: 'person', name: 'X' })).status, 400);
  assert.equal((await call('POST', L, { kind: 'boat', name: 'A boat' })).status, 400);
  await add({ kind: 'person', name: 'No Email Yet' }); await add({ kind: 'person', name: 'Nor Me' });   // an email can wait
});

test('gear goes under its owner and comes along with them; a person\'s own gear is theirs to change', async () => {
  const noor = await who('Noor Aziz');
  await add({ kind: 'gear', name: 'Field recorder', type: 'Sound', owner: noor.id, count: 0 });
  await add({ kind: 'gear', name: 'Sandbags', type: 'Grip', count: 8, source: 'rent', from: 'Grip House' });
  assert.equal((await call('POST', L, { kind: 'gear', name: 'Not theirs', owner: 'user:someone' })).status, 400);
  // Priya keeps her own kit on her own profile. She accepted the invite, so this studio sees it live, on her card.
  await call('PUT', '/api/me/profile', { name: 'Priya Raman', roles: ['Cinematographer', '1st AC'], available: 'Not in March', baseVersion: 0 }, S.priyaTok);
  const fx = (await call('POST', '/api/me/gear', { name: 'FX6', type: 'Camera' }, S.priyaTok)).data.id;
  const all = await list(); const priya = all.people.find((p) => p.name === 'Priya Raman');
  assert.deepEqual(all.gear.map((g) => [g.name, g.ownerName, g.count]), [['Field recorder', 'Noor Aziz', 1], ['Sandbags', '', 8], ['FX6', 'Priya Raman', 1]]);
  assert.equal(all.gear.find((g) => g.name === 'FX6').owner, priya.id);
  assert.deepEqual([priya.roles, priya.available, priya.typed.available], [['Cinematographer', 'Gaffer', '1st AC'], 'Not in March', '']);
  assert.equal((await call('PATCH', `/api/list/${fx}`, { name: 'Ours' })).status, 404);
  assert.equal((await call('PATCH', `/api/list/${fx}`, { count: 2 }, S.priyaTok)).status, 200);
  assert.equal((await call('GET', `/api/projects/${S.project}/list`)).data.gear.find((g) => g.name === 'FX6').count, 2);
  // Someone who was only invited shares nothing of their own.
  await call('PUT', '/api/me/profile', { name: 'Pat Doe', roles: ['PA'], phone: '+15555550199', baseVersion: 0 }, S.stranger);
  await call('POST', `/api/projects/${S.project}/people`, { kind: 'crew', name: 'Pat Doe', email: 'stranger@example.com', role: 'Driver' });
  const pat = await who('Pat Doe'); assert.deepEqual([pat.roles, pat.phone], [['Driver'], '']);
  // An under-18's own profile stays out of it.
  await w.db.prepare("update people set is_minor = 1 where email = 'priya@example.com'").run();
  assert.deepEqual([(await who('Priya Raman')).phone, (await list()).gear.length], ['', 2]);
  await w.db.prepare("update people set is_minor = 0 where email = 'priya@example.com'").run();
});

test('someone who joins the team keeps one card, and the studio\'s gear for them moves with it', async () => {
  const noor = await w.emailSignIn('noor@example.com', 'Noor Aziz');
  await call('POST', `/api/studios/${S.studio}/team`, { email: 'noor@example.com', role: 'viewer' });
  const all = await list(); const cards = all.people.filter((p) => p.email === 'noor@example.com');
  assert.equal(cards.length, 1); assert.equal(cards[0].team, true); assert.deepEqual(cards[0].roles, ['Sound Mixer']);
  assert.equal(all.gear.find((g) => g.name === 'Field recorder').owner, cards[0].id);
  assert.ok(noor);
});

test('two people editing at once: the older save is turned away with the newer card', async () => {
  const id = await add({ kind: 'person', name: 'Wren Hale', email: 'wren@example.com', roles: ['HMU'] });
  assert.equal((await call('PATCH', `/api/list/${id}`, { phone: '+15555550111', baseVersion: 1 })).data.version, 2);
  const late = await call('PATCH', `/api/list/${id}`, { phone: 'old', baseVersion: 1 }, S.eli);
  assert.equal(late.status, 409); assert.equal(late.data.item.phone, '+15555550111');
  assert.deepEqual((await who('Wren Hale')).roles, ['HMU']);                              // fields that were not sent stay
});

test('put away hides a person and their gear; deleting for good is a producer\'s, and only from there', async () => {
  const { id } = await who('Wren Hale');
  const kit = await add({ kind: 'gear', name: 'Makeup kit', owner: id });
  assert.equal((await call('DELETE', `/api/list/${id}`)).status, 400);
  await call('PATCH', `/api/list/${id}`, { away: true });
  let all = await list();
  assert.equal(all.away.length, 1); assert.equal(all.gear.some((g) => g.id === kit), false);
  assert.match((await call('POST', L, { kind: 'person', name: 'Wren', email: 'wren@example.com' })).data.error, /Put away/);
  await call('PATCH', `/api/list/${id}`, { away: false });
  assert.equal((await list()).gear.some((g) => g.id === kit), true);
  await call('PATCH', `/api/list/${id}`, { away: true });
  assert.equal((await call('DELETE', `/api/list/${id}`, undefined, S.eli)).status, 403);
  assert.equal((await call('DELETE', `/api/list/${id}`)).status, 200);
  all = await list(); assert.equal(all.away.length, 0);
  assert.equal((await w.db.prepare('select count(*) as n from studio_list where id in (?1, ?2)').bind(id, kit).first()).n, 0);
});

test('small rules: roles, departments, finding, kits and the studio\'s bottom bar', () => {
  assert.deepEqual(splitRoles('Writer, director , Writer,'), ['Writer', 'director']); assert.deepEqual(mergeRoles(['PA'], ['pa', 'Driver']), ['PA', 'Driver']);
  assert.equal(departmentFor(['Cinematographer']), 'Camera'); assert.equal(departmentFor(['Actor']), '');
  assert.equal(matches({ name: 'Cal Ortiz', roles: ['Gaffer'] }, 'gaf cal'), true); assert.equal(matches({ name: 'Cal' }, 'sam'), false);
  assert.deepEqual(byOwner([{ owner: 'b', ownerName: 'Zoe' }, { owner: '' }, { owner: 'a', ownerName: 'Al' }], 'Studio').map((g) => g.name), ['Studio', 'Al', 'Zoe']);
  assert.equal(kitLine([{ name: 'A', count: 1 }, { name: 'B', count: 3 }, { name: 'C' }, { name: 'D' }], 2), 'A, B (3) and 2 more');
  assert.equal(placeLine({ name: 'Diner', address: '' }), 'Diner');
  assert.deepEqual(['story', 'prep', 'shoot'].map(studioPages('s1', { story: false, list: true })), [null, '#/studio/s1/list', null]);
});
