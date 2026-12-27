// Invite only: who can start a studio, asking for access, and that invited people keep working.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction, COMMUNITY } from './harness.mjs';

Object.assign(COMMUNITY, {
  'tok-member-kira-000000000000': { ...COMMUNITY['tok-member-kira-000000000000'], tier: 'filmmaker' },
  'tok-member-nora-000000000000': { id: 'c-nora', display_name: 'Nora No Level', platform_role: 'member', email: 'nora@example.com' },
  'tok-member-theo-000000000000': { id: 'c-theo', display_name: 'Theo Talent', platform_role: 'member', tier: 'talent', email: 'theo@example.com' },
  'tok-member-lena-000000000000': { id: 'c-lena', display_name: 'Lena Level', platform_role: 'member', tier: 'studio', email: 'lena@example.com' },
});
let w, S;
const start = (tok, name = 'My Studio') => w.call('POST', '/api/studios', { name }, tok);
const me = async (tok) => (await w.call('GET', '/api/me', undefined, tok)).data.user;
before(async () => { w = await startWorker('entry'); S = await seedProduction(w); });
after(async () => { await w?.dispose(); });

test('the switch starts on; config says so', async () => {
  assert.equal((await w.call('GET', '/api/config')).data.inviteOnly, true);
});

test('only the open level and Super Admins start studios; every other level, no level and guests are refused', async () => {
  const lena = await w.community('tok-member-lena-000000000000');
  assert.equal((await me(lena)).canCreateStudios, true);
  assert.equal((await start(lena)).status, 200);
  assert.equal((await start(S.dana)).status, 200, 'Super Admin');
  for (const t of ['tok-member-kira-000000000000', 'tok-member-theo-000000000000', 'tok-member-nora-000000000000']) {
    const tok = await w.community(t);
    const u = await me(tok);
    assert.equal(u.canCreateStudios, false, t);
    assert.equal(u.inviteOnly, true);
    assert.equal('level' in u, false, 'the level is not sent to members');
    const r = await start(tok);
    assert.equal(r.status, 403); assert.equal(r.data.code, 'invite_only');
  }
  const guest = await w.emailSignIn('guest@example.com');
  await w.db.prepare(`update users set paid_until = '2099-01-01T00:00:00.000Z' where email = 'guest@example.com'`).run();
  assert.equal((await start(guest)).status, 403, 'paid access does not open it either');
  assert.equal((await w.call('POST', '/api/studios', { name: 'x y' })).status, 401);
});

test('the level is read again at each sign-in, and an old one stops counting', async () => {
  const c = COMMUNITY['tok-member-lena-000000000000'];
  const lena = await w.community('tok-member-lena-000000000000');
  await w.db.prepare(`update member_access set level_checked_at = '2026-01-01T00:00:00.000Z' where user_id = (select id from users where email = 'lena@example.com')`).run();
  assert.equal((await start(lena)).status, 403, 'read too long ago');
  c.tier = 'community';
  await w.community('tok-member-lena-000000000000');
  assert.equal((await start(lena)).status, 403, 'level changed');
  const mine = (await w.call('GET', '/api/studios', undefined, lena)).data.studios;
  assert.equal(mine.length, 1, 'the studio they already have stays');
  assert.equal((await w.call('POST', `/api/studios/${mine[0].id}/projects`, { title: 'Still works' }, lena)).status, 200);
  c.tier = 'studio';
  await w.community('tok-member-lena-000000000000');
  assert.equal((await start(lena, 'Second')).status, 200);
});

test('a request waits for a Super Admin; let in, remove and dismiss', async () => {
  const theo = await w.community('tok-member-theo-000000000000');
  const r = await w.call('POST', '/api/access/request', { note: 'A short about  my dad' }, theo);
  assert.equal(r.status, 200);
  assert.equal((await start(theo)).status, 403, 'asking alone opens nothing');
  assert.equal((await w.call('POST', '/api/access/request', {}, theo)).data.requestedAt, r.data.requestedAt, 'asking twice keeps one request');
  await w.call('POST', '/api/access/request', { note: 'A short about my dad' }, theo);
  assert.equal((await w.call('GET', '/api/admin/access', undefined, theo)).status, 403);
  const id = (await me(theo)).id;
  assert.equal((await w.call('PUT', `/api/admin/access/${id}`, { action: 'let_in' }, theo)).status, 403, 'nobody lets themselves in');
  assert.equal((await me(S.dana)).accessWaiting, 1);
  const list = (await w.call('GET', '/api/admin/access', undefined, S.dana)).data;
  assert.deepEqual(list.waiting.map((x) => [x.email, x.request_note]), [['theo@example.com', 'A short about my dad']]);
  await w.call('PUT', `/api/admin/access/${id}`, { action: 'dismiss' }, S.dana);
  assert.equal((await me(theo)).accessRequestedAt, null);
  assert.equal((await start(theo)).status, 403);
  await w.call('POST', '/api/access/request', {}, theo);
  assert.equal((await w.call('PUT', `/api/admin/access/${id}`, { action: 'let_in' }, S.dana)).status, 200);
  assert.equal((await me(S.dana)).accessWaiting, 0);
  assert.equal((await start(theo)).status, 200);
  await w.community('tok-member-theo-000000000000');
  assert.equal((await me(theo)).canCreateStudios, true, 'signing in again keeps the invite');
  await w.call('PUT', `/api/admin/access/${id}`, { action: 'remove' }, S.dana);
  assert.equal((await start(theo)).status, 403);
  assert.equal((await w.call('GET', '/api/studios', undefined, theo)).data.studios.length, 1);
});

test('invite by email: works before and after the person has an account, and can be cancelled', async () => {
  const inv = (email) => w.call('POST', '/api/admin/access/invites', { email }, S.dana);
  assert.equal((await w.call('POST', '/api/admin/access/invites', { email: 'x@example.com' }, S.joey)).status, 403);
  assert.equal((await inv('nope')).status, 400);
  assert.equal((await inv('New.Person@example.com')).data.joined, false);
  assert.equal((await start(await w.emailSignIn('new.person@example.com'))).status, 200);
  assert.equal((await inv('nora@example.com')).data.joined, true);
  await inv('cancelled@example.com');
  await w.call('DELETE', '/api/admin/access/invites?email=cancelled%40example.com', undefined, S.dana);
  assert.equal((await start(await w.emailSignIn('cancelled@example.com'))).status, 403);
});

test('invited cast, crew and teammates keep their pages', async () => {
  assert.equal((await me(S.avaTok)).canCreateStudios, false);
  const work = (await w.call('GET', '/api/me/work', undefined, S.avaTok)).data.work;
  assert.equal(work.length, 1, 'Ava signed her agreement through her invite with the lock on');
  await w.call('POST', `/api/studios/${S.studio}/team`, { email: 'renee@example.com', role: 'producer' }, S.joey);
  const renee = await w.emailSignIn('renee@example.com', 'Renee');
  assert.equal((await w.call('GET', `/api/studios/${S.studio}`, undefined, renee)).data.role, 'producer');
  assert.equal((await w.call('POST', `/api/studios/${S.studio}/projects`, { title: 'By a teammate' }, renee)).status, 200);
  assert.equal((await start(renee)).status, 403);
});

test('the switch: Super Admin only, hidden from projects, and off brings the old rule back', async () => {
  assert.equal((await w.call('PUT', '/api/admin/modules/invite_only', { enabled: false }, S.joey)).status, 403);
  assert.ok(!(await w.call('GET', `/api/projects/${S.project}`, undefined, S.joey)).data.modules.some((m) => m.id === 'invite_only'));
  assert.equal((await w.call('PUT', `/api/projects/${S.project}/modules`, { module: 'invite_only', enabled: false }, S.joey)).status, 400);
  const kira = await w.community('tok-member-kira-000000000000');
  await w.call('PUT', '/api/admin/modules/invite_only', { enabled: false }, S.dana);
  assert.equal((await start(kira)).status, 200);
  assert.equal((await start(await w.emailSignIn('other@example.com'))).status, 402);
  await w.call('PUT', '/api/admin/modules/invite_only', { enabled: true }, S.dana);
  assert.equal((await start(kira)).status, 403);
});

test('code live before its migration: closed to everyone but Super Admins, and sign-in still works', async () => {
  for (const t of ['member_access', 'access_invites']) await w.db.prepare(`drop table ${t}`).run();
  await w.db.prepare(`delete from app_modules where id = 'invite_only'`).run();
  const joey = await w.community('tok-member-joey-000000000000');
  assert.equal((await start(joey)).status, 403);
  assert.equal((await w.call('GET', `/api/studios/${S.studio}`, undefined, joey)).status, 200);
  assert.equal((await start(S.dana)).status, 200);
  assert.equal((await me(S.dana)).accessWaiting, 0);
});
