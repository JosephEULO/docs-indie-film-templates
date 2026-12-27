// Deleting an account: asking, approving, what goes, what stays, and that nothing happens while it's switched off.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';

let w, S;
const on = (m, v = true) => w.db.prepare('update app_modules set enabled = ?2 where id = ?1').bind(m, v ? 1 : 0).run();
const one = (sql, ...b) => w.db.prepare(sql).bind(...b).first();
const rows = async (sql, ...b) => (await w.db.prepare(sql).bind(...b).all()).results;
const userId = async (email) => (await one('select id from users where email = ?1', email)).id;
const mine = (tok) => w.call('GET', '/api/me/deletion', undefined, tok);
const ask = (tok, studios) => w.call('POST', '/api/me/deletion', { confirm: true, studios }, tok);
const waiting = async () => (await w.call('GET', '/api/admin/deletions', undefined, S.dana)).data.waiting;
const approve = (id, body = {}, tok = S.dana) => w.call('POST', `/api/admin/deletions/${id}/approve`, { confirm: true, ...body }, tok);
const daily = async () => (await w.mf.getWorker()).scheduled({ cron: '0 14 * * *' });
const due = (id) => w.db.prepare(`update account_deletions set finish_by = '2026-01-01T00:00:00.000Z' where id = ?1`).bind(id).run();
/** Approves a request whose days are over, which erases the account there and then. */
const approveDue = async (id, body) => { await due(id); const r = await approve(id, body); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.status, 'done'); return r; };
const newStudio = async (tok, name) => { const r = await w.call('POST', '/api/studios', { name }, tok); assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data.id; };
const team = async (studio, tok, email, role) => { const r = await w.call('POST', `/api/studios/${studio}/team`, { email, role }, tok); assert.equal(r.status, 200, JSON.stringify(r.data)); };

/** Every text value left anywhere in the database that contains `needle`, as table.column. */
async function traces(needle) {
  const out = [];
  for (const { name } of await rows(`select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like '_cf_%'`)) {
    for (const c of await rows(`select name from pragma_table_info('${name}')`)) {
      const n = (await one(`select count(*) as n from "${name}" where instr(lower(cast("${c.name}" as text)), lower(?1)) > 0`, needle)).n;
      if (n) out.push(`${name}.${c.name}`);
    }
  }
  return out.sort();
}

before(async () => {
  w = await startWorker('deletion');
  S = await seedProduction(w);
});
after(async () => { await w?.dispose(); });

test('the switch starts off, and nothing can be asked for', async () => {
  assert.deepEqual((await rows(`select id, enabled from app_modules where id like 'account_delete%' order by id`)).map((r) => [r.id, r.enabled]), [['account_delete', 0]]);
  assert.equal((await w.call('GET', '/api/config')).data.accountDelete, false);
  for (const r of [await mine(S.avaTok), await ask(S.avaTok)]) { assert.equal(r.status, 403); assert.equal(r.data.code, 'module_off'); }
  assert.equal((await one('select count(*) as n from account_deletions')).n, 0);
});

test('the code is safe on a database without the new tables and switch', async () => {
  const bare = await startWorker('deletion-bare');
  try {
    await bare.db.prepare('drop table account_deletions').run();
    await bare.db.prepare('drop table account_delete_settings').run();
    await bare.db.prepare(`delete from app_modules where id like 'account_delete%'`).run();
    const dana = await bare.community('tok-admin-dana-0000000000000');
    assert.equal((await bare.call('GET', '/api/me', undefined, dana)).data.user.deletionsWaiting, 0);
    assert.equal((await bare.call('GET', '/api/config')).data.accountDelete, false);
    assert.equal((await bare.call('POST', '/api/me/deletion', { confirm: true }, dana)).status, 403);
    assert.deepEqual((await bare.call('GET', '/api/admin/deletions', undefined, dana)).data, { waiting: [], done: [], days: 30 });
    await (await bare.mf.getWorker()).scheduled({ cron: '0 14 * * *' });
  } finally { await bare.dispose(); }
});

test('asking: it says what goes and what stays, needs a clear yes, and changes nothing yet', async () => {
  await on('account_delete');
  assert.equal((await mine()).status, 401);
  const before = (await mine(S.avaTok)).data;
  assert.equal(before.request, null);
  assert.equal(before.days, 30);
  assert.ok(before.erased.length && before.kept.every((k) => k.what && k.why));
  assert.equal(before.collectiveAccount, null, 'a guest has no Collective account');
  assert.equal((await mine(S.joey)).data.collectiveAccount.separate, true);
  assert.equal((await w.call('POST', '/api/me/deletion', {}, S.avaTok)).status, 400);

  const r = await ask(S.avaTok);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(Math.round((Date.parse(r.data.request.finishBy) - Date.parse(r.data.request.requestedAt)) / 86400e3), 30);
  assert.equal((await ask(S.avaTok)).status, 409, 'only one request at a time');
  assert.equal((await w.call('GET', '/api/me', undefined, S.avaTok)).data.user.email, 'ava@example.com', 'still works until it is approved');
  assert.equal((await w.call('GET', `/api/deletion-receipt/${r.data.receipt}`)).data.status, 'waiting');
  assert.equal((await w.call('GET', '/api/me', undefined, S.dana)).data.user.deletionsWaiting, 1);

  assert.equal((await w.call('DELETE', '/api/me/deletion', undefined, S.avaTok)).status, 200);
  assert.equal((await w.call('DELETE', '/api/me/deletion', undefined, S.avaTok)).status, 404);
  assert.equal((await w.call('GET', `/api/deletion-receipt/${r.data.receipt}`)).data.status, 'cancelled');
  assert.equal((await w.call('GET', '/api/deletion-receipt/nope')).status, 404);
  assert.equal((await waiting()).length, 0);
});

test('only a Super Admin sees and approves requests, and there is no way to refuse one', async () => {
  const r = await ask(S.avaTok);
  for (const tok of [S.avaTok, S.joey]) {
    assert.equal((await w.call('GET', '/api/admin/deletions', undefined, tok)).status, 403);
    assert.equal((await approve(r.data.request.id, {}, tok)).status, 403);
  }
  const [q] = await waiting();
  assert.equal(q.email, 'ava@example.com');
  assert.equal(q.daysLeft, 30);
  assert.equal(q.late, false);
  assert.equal((await approve(q.id, { confirm: false })).status, 400, 'erasing needs a clear yes');
  for (const verb of ['refuse', 'deny', 'reject', 'decline']) assert.equal((await w.call('POST', `/api/admin/deletions/${q.id}/${verb}`, {}, S.dana)).status, 404);
});

test('approved: held until its date, still usable and still theirs to take back', async () => {
  const [q] = await waiting();
  const r = await approve(q.id);
  assert.equal(r.data.status, 'approved');
  await daily();
  assert.equal((await w.call('GET', '/api/me', undefined, S.avaTok)).data.user.email, 'ava@example.com', 'nothing is erased before the date');
  assert.equal((await mine(S.avaTok)).data.request.status, 'approved');
  assert.equal((await w.call('GET', '/api/me', undefined, S.dana)).data.user.deletionsWaiting, 0, 'nothing left to approve');
  assert.equal((await w.call('DELETE', '/api/me/deletion', undefined, S.avaTok)).status, 200);
  assert.equal((await approve(q.id)).status, 404);
});

test('how long data is held is a setting; requests already made keep their date', async () => {
  const set = (days, tok = S.dana) => w.call('PUT', '/api/admin/deletions/days', { days }, tok);
  assert.equal((await set(30, S.joey)).status, 403);
  for (const bad of [-1, 91, 1.5, '30', undefined]) assert.equal((await set(bad)).status, 400, String(bad));
  const first = await ask(S.avaTok);
  assert.equal((await set(45)).status, 200);
  assert.equal((await mine(S.priyaTok)).data.days, 45);
  assert.equal((await mine(S.avaTok)).data.request.finishBy, first.data.request.finishBy);
  await set(30);
});

test('on its date the account is erased; the signed agreement stays, without phone or sign-in', async () => {
  const uid = await userId('ava@example.com');
  await w.db.prepare(`update people set phone = '+15555550999', profile = json_set(profile, '$.imdb', 'https://www.imdb.com/name/nm1', '$.address', '1 Secret St') where id = ?1`).bind(S.ava).run();
  await w.db.prepare(`insert into profiles (user_id, name, phone) values (?1, 'Ava Lin', '+15555550999')`).bind(uid).run();
  await w.db.prepare(`insert into studio_list (id, studio_id, kind, name, email, details) values ('l1', ?1, 'person', 'Ava Lin', 'ava@example.com', '{"phone":"+15555550999"}')`).bind(S.studio).run();
  await w.db.prepare(`insert into studio_list (id, user_id, kind, name) values ('g1', ?1, 'gear', 'My tripod')`).bind(uid).run();
  await w.db.prepare(`insert into sms_consent (person_id, user_id, phone, opted_in) values (?1, ?2, '+15555550999', 1)`).bind(S.ava, uid).run();
  // Someone else invited her to another production; she never signed there.
  const p2 = (await w.call('POST', `/api/studios/${S.studio}/projects`, { title: 'Second Film', type: 'Short', phases: [1], modules: {}, settings: {}, dates: {} }, S.joey)).data.id;
  assert.equal((await w.call('POST', `/api/projects/${p2}/people`, { kind: 'actor', name: 'Ava Lin', email: 'ava@example.com', role: 'Extra' }, S.joey)).status, 200);

  const [q] = await waiting();
  await approve(q.id);
  await due(q.id);
  await daily();
  assert.equal((await approve(q.id)).status, 404, 'once');

  assert.equal((await w.call('GET', '/api/me', undefined, S.avaTok)).data.user, null, 'signed out everywhere');
  const u = await one('select * from users where id = ?1', uid);
  assert.deepEqual([u.name, u.community_id, u.role, u.paid_until, u.last_seen_at], ['Deleted account', null, 'user', null, null]);
  assert.match(u.email, /@deleted\.invalid$/);

  const p = await one('select * from people where id = ?1', S.ava);
  assert.equal(p.name, 'Ava Lin');
  assert.equal(p.email, 'ava@example.com');
  assert.deepEqual([p.user_id, p.phone, p.invite_token_hash], [null, '', null]);
  assert.equal(JSON.parse(p.profile).imdb, undefined);
  assert.equal((await one('select count(*) as n from signatures where person_id = ?1', S.ava)).n, 2, 'both signatures stay');
  assert.equal((await one('select count(*) as n from people where project_id = ?1', p2)).n, 0, 'the unsigned entry is gone');
  assert.equal((await one(`select details from studio_list where id = 'l1'`)).details, '{}');
  assert.equal(await one(`select id from studio_list where id = 'g1'`), null);

  assert.deepEqual(await traces('ava@example.com'), ['people.email'], 'her address is left only on the agreement she signed');
  assert.deepEqual(await traces('5555550999'), []);
  assert.deepEqual(await traces('1 Secret St'), []);

  // The production goes on working, and the producer still sees the signed agreement.
  const cast = await w.call('GET', `/api/projects/${S.project}/people`, undefined, S.joey);
  assert.equal(cast.status, 200, JSON.stringify(cast.data));
  assert.ok(cast.data.people.some((x) => x.id === S.ava));
  const list = (await w.call('GET', '/api/admin/deletions', undefined, S.dana)).data;
  assert.equal(list.waiting.length, 0);
  assert.equal(list.done.length, 1);
  assert.ok(!JSON.stringify(list.done).includes('Ava'));
});

test('signing in again with the same address starts a new, empty account', async () => {
  const tok = await w.emailSignIn('ava@example.com', 'Ava Lin');
  const work = await w.call('GET', '/api/me/work', undefined, tok);
  assert.deepEqual(work.data.work, []);
  assert.equal((await one(`select count(*) as n from users where name = 'Deleted account'`)).n, 1);
});

test('studios: one nobody else uses goes; one with a team goes to the teammate they picked; one with signed cast stays', async () => {
  const kira = await w.community('tok-member-kira-000000000000');
  const kid = await userId('kira@example.com');
  const alone = await newStudio(kira, 'Kira Alone'), shared = await newStudio(kira, 'Kira Shared');
  const solo = (await w.call('POST', `/api/studios/${alone}/projects`, { title: 'Secret Project', type: 'Short', phases: [1], modules: {}, settings: {}, dates: {} }, kira)).data.id;
  assert.equal((await w.call('POST', `/api/projects/${solo}/people`, { kind: 'crew', name: 'Not Joined', email: 'nj@example.com', role: 'Grip' }, kira)).status, 200);
  await w.emailSignIn('pat@example.com', 'Pat Producer'); await w.emailSignIn('ed@example.com', 'Ed Editor');
  await team(shared, kira, 'pat@example.com', 'producer'); await team(shared, kira, 'ed@example.com', 'editor');
  const pat = await userId('pat@example.com'), ed = await userId('ed@example.com');
  // A studio whose only other person is a crew member who signed.
  const withCrew = await newStudio(kira, 'Kira Crewed');
  const wp = (await w.call('POST', `/api/studios/${withCrew}/projects`, { title: 'Crewed', type: 'Short', phases: [1], modules: {}, settings: {}, dates: {} }, kira)).data.id;
  await w.db.prepare(`insert into people (id, project_id, kind, name, email, status) values ('px', ?1, 'crew', 'Sig Ned', 'sig@example.com', 'Signed')`).bind(wp).run();
  await w.db.prepare(`insert into signatures (person_id, document, doc_sha256, signer, signer_name) values ('px', 'sweat_equity', 'x', 'person', 'Sig Ned')`).run();

  const plan = Object.fromEntries((await mine(kira)).data.studios.map((s) => [s.id, s]));
  assert.equal(plan[alone].outcome, 'deleted');
  assert.equal(plan[withCrew].outcome, 'kept');
  assert.equal(plan[shared].outcome, 'handover');
  assert.equal(plan[shared].to.id, pat, 'a producer comes first');
  assert.equal((await ask(kira, { [shared]: await userId('priya@example.com') })).status, 400, 'only someone on the team');
  assert.equal((await ask(kira, { [shared]: ed })).status, 200);
  const [q] = await waiting();
  assert.equal(q.studios.find((s) => s.id === shared).to.id, ed);
  await approveDue(q.id);

  assert.equal(await one('select id from studios where id = ?1', alone), null);
  assert.deepEqual(await traces('Secret Project'), []);
  assert.deepEqual(await traces('Kira Alone'), []);
  const left = await rows('select action, detail from activity_log where studio_id = ?1', alone);
  assert.deepEqual(left, [{ action: 'studio_deleted_with_account', detail: JSON.stringify({ request: q.id }) }], 'the log keeps that it went, and nothing else');
  const log = await one(`select a.detail, u.name from activity_log a join users u on u.id = a.actor_id where a.action = 'account_deleted' order by a.id desc`);
  assert.deepEqual(JSON.parse(log.detail), { request: q.id });
  assert.equal(log.name, 'Dana Admin');
  assert.deepEqual(await traces('nj@example.com'), []);
  assert.equal((await one('select owner_id from studios where id = ?1', shared)).owner_id, ed);
  assert.deepEqual((await rows('select user_id, role from studio_members where studio_id = ?1 order by role', shared)).map((m) => [m.user_id, m.role]), [[ed, 'owner'], [pat, 'producer']]);
  assert.equal((await w.call('GET', `/api/studios/${withCrew}`, undefined, S.dana)).status, 200, 'a Super Admin still reaches the kept studio');
  assert.deepEqual(await traces('kira@example.com'), []);
  assert.deepEqual(await traces('Kira Santos'), []);
  const again = await w.community('tok-member-kira-000000000000');
  assert.notEqual(await userId('kira@example.com'), kid, 'a new account');
  assert.equal((await w.call('GET', '/api/studios', undefined, again)).data.studios.length, 0);
});

test('comments go; one that others answered stays as an empty line', async () => {
  const tok = await w.emailSignIn('cam@example.com', 'Cam Commenter');
  const cam = await userId('cam@example.com'), joey = await userId('joey@example.com');
  await w.db.prepare(`insert into editor_docs (id, project_id, title, content, created_by) values ('d1', ?1, 'Draft', '{}', ?2)`).bind(S.project, joey).run();
  const add = (id, parent, author, body) => w.db.prepare(`insert into editor_comments (id, doc_id, element_id, parent_id, body, quote, author_id) values (?1, 'd1', 'e1', ?2, ?3, 'a line', ?4)`).bind(id, parent, body, author).run();
  await add(901, null, cam, 'cam alone'); await add(902, null, cam, 'cam asks'); await add(903, 902, joey, 'joey answers'); await add(904, 902, cam, 'cam again');
  await ask(tok);
  await approveDue((await waiting())[0].id);
  assert.deepEqual((await rows('select id, body from editor_comments order by id')).map((c) => [c.id, c.body]), [[902, '(Comment deleted)'], [903, 'joey answers']]);
});

test('the only Super Admin can\'t leave the app without one; a second one can go', async () => {
  const r = await ask(S.dana);
  assert.equal(r.status, 409);
  assert.equal(r.data.code, 'last_admin');
  assert.ok((await mine(S.dana)).data.blocked);
  const joey = await userId('joey@example.com');
  await w.call('PUT', `/api/admin/users/${joey}`, { role: 'super_admin' }, S.dana);
  assert.equal((await mine(S.dana)).data.blocked, null);
  const q = await ask(S.dana);
  assert.equal(q.status, 200);
  // The other one steps down meanwhile: approving is stopped until there's a second Super Admin again.
  await w.call('PUT', `/api/admin/users/${joey}`, { role: 'user' }, S.dana);
  assert.equal((await approve(q.data.request.id)).data.code, 'last_admin');
  assert.equal((await w.call('DELETE', '/api/me/deletion', undefined, S.dana)).status, 200);
});

test('on its date it finishes by itself when nobody approved it, and never before', async () => {
  const tok = await w.emailSignIn('lou@example.com', 'Lou Late');
  const r = await ask(tok);
  const soon = await ask(await w.emailSignIn('newer@example.com', 'New Er'));
  await due(r.data.request.id);
  await daily();
  assert.equal((await w.call('GET', `/api/deletion-receipt/${r.data.receipt}`)).data.status, 'done');
  assert.equal((await w.call('GET', `/api/deletion-receipt/${soon.data.receipt}`)).data.status, 'waiting', 'not before its date');
  assert.deepEqual(await traces('lou@example.com'), []);
  assert.equal((await w.call('GET', '/api/admin/deletions', undefined, S.dana)).data.done[0].withoutApproval, true);
  const log = await one(`select actor_id, detail from activity_log where action = 'account_deleted' order by id desc`);
  assert.deepEqual([log.actor_id, JSON.parse(log.detail)], [null, { request: r.data.request.id }]);
});

test('a failure half way leaves the account whole and the request waiting', async () => {
  const [q] = await waiting();
  await due(q.id);
  await w.db.prepare(`create trigger stop_it before update of email on users begin select raise(abort, 'stop'); end`).run();
  assert.equal((await approve(q.id)).status, 500);
  await w.db.prepare('drop trigger stop_it').run();
  assert.equal((await one(`select name from users where email = 'newer@example.com'`)).name, 'New Er');
  assert.ok((await one('select count(*) as n from sessions where user_id = ?1', await userId('newer@example.com'))).n > 0);
  assert.equal((await waiting())[0].status, 'approved');
});

test('switched off again: nobody new can ask, and a request already made can still be finished', async () => {
  await on('account_delete', false);
  assert.equal((await ask(S.priyaTok)).status, 403);
  await approveDue((await waiting())[0].id);
  assert.equal((await waiting()).length, 0);
});

test('with email on: Super Admins hear about it, the person gets a last email, and their address isn\'t kept', async () => {
  const sent = [];
  const m = await startWorker('deletion-mail', { bindings: { BREVO_API_KEY: 'k', MAIL_FROM: 'app@example.com' },
    outbound: async (req) => { if (new URL(req.url).host !== 'api.brevo.com') return undefined; const b = await req.json(); sent.push([b.to[0].email, b.subject]); return Response.json({ messageId: '1' }); } });
  try {
    await m.db.prepare(`update app_modules set enabled = 1 where id in ('email', 'account_delete')`).run();
    const dana = await m.community('tok-admin-dana-0000000000000');
    const tok = await m.emailSignIn('mo@example.com', 'Mo Mail');
    const r = await m.call('POST', '/api/me/deletion', { confirm: true }, tok);
    assert.ok(sent.some(([to, s]) => to === 'dana@example.com' && s.startsWith('Account deletion requested: erased on')));
    await m.db.prepare(`update account_deletions set finish_by = '2026-01-01T00:00:00.000Z'`).run();
    assert.equal((await m.call('POST', `/api/admin/deletions/${r.data.request.id}/approve`, { confirm: true }, dana)).status, 200);
    assert.deepEqual(sent.at(-1), ['mo@example.com', 'Your account is deleted']);
    assert.equal((await m.db.prepare(`select count(*) as n from outbox where to_email = 'mo@example.com'`).first()).n, 0);
    // One nobody approved: a reminder in the last week and on the last day, then a note that it finished.
    const z = await m.call('POST', '/api/me/deletion', { confirm: true }, await m.emailSignIn('zed@example.com', 'Zed Quiet'));
    const at = (days) => m.db.prepare('update account_deletions set finish_by = ?2 where id = ?1').bind(z.data.request.id, new Date(Date.now() + days * 86400e3).toISOString()).run();
    const run = async () => { sent.length = 0; await (await m.mf.getWorker()).scheduled({ cron: '0 14 * * *' }); return sent.map(([to]) => to); };
    await at(20); assert.deepEqual(await run(), []);
    await at(5); assert.deepEqual(await run(), ['dana@example.com']);
    await at(4); assert.deepEqual(await run(), []);
    await at(0.5); assert.deepEqual(await run(), ['dana@example.com']);
    await at(-0.1); await run();
    assert.ok(sent.some(([to, s]) => to === 'dana@example.com' && s === 'An account was deleted on its date'));
    assert.ok(sent.some(([to, s]) => to === 'zed@example.com' && s === 'Your account is deleted'));
  } finally { await m.dispose(); }
});
