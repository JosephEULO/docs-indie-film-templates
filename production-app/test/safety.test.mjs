// Reporting, blocking and accepting the terms.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';

let w, S, ids;
const on = (m, v = true) => w.db.prepare('update app_modules set enabled = ?2 where id = ?1').bind(m, v ? 1 : 0).run();
const one = (sql, ...b) => w.db.prepare(sql).bind(...b).first();
const userId = async (email) => (await one('select id from users where email = ?1', email)).id;
const report = (tok, body) => w.call('POST', '/api/reports', body, tok);
const reports = async () => (await w.call('GET', '/api/admin/reports', undefined, S.dana)).data.reports;
const comments = async (tok) => (await w.call('GET', '/api/editor/d1/comments', undefined, tok));

before(async () => {
  w = await startWorker('safety');
  S = await seedProduction(w, { modules: ['editor'] });
  S.ed = await w.emailSignIn('ed@example.com', 'Ed Editor');
  S.out = await w.emailSignIn('out@example.com', 'Out Sider');
  await w.call('POST', `/api/studios/${S.studio}/team`, { email: 'ed@example.com', role: 'producer' }, S.joey);
  ids = { joey: await userId('joey@example.com'), ed: await userId('ed@example.com'), ava: await userId('ava@example.com'), out: await userId('out@example.com') };
  await w.db.prepare(`insert into editor_docs (id, project_id, title, content, created_by) values ('d1', ?1, 'Draft', '{}', ?2)`).bind(S.project, ids.joey).run();
  await w.db.prepare(`insert into editor_comments (id, doc_id, element_id, body, quote, author_id) values (71, 'd1', 'e1', 'something nasty', 'a line', ?1)`).bind(ids.ed).run();
});
after(async () => { await w?.dispose(); });

test('off: nothing can be reported, blocked or has to be accepted', async () => {
  assert.equal((await w.call('GET', '/api/config')).data.safety, false);
  assert.equal((await report(S.joey, { kind: 'comment', id: 71, reason: 'harassment' })).data.code, 'module_off');
  assert.equal((await w.call('PUT', `/api/me/blocks/${ids.ed}`, undefined, S.joey)).data.code, 'module_off');
  assert.equal((await w.call('GET', '/api/me/terms', undefined, S.joey)).data.terms, null);
  assert.equal((await comments(S.joey)).data.comments[0].body, 'something nasty');
});

test('safe on a database without the new tables', async () => {
  const b = await startWorker('safety-bare');
  try {
    for (const t of ['terms_accepted', 'terms_versions', 'user_blocks', 'content_reports']) await b.db.prepare(`drop table ${t}`).run();
    await b.db.prepare(`delete from app_modules where id in ('safety', 'terms')`).run();
    const T = await seedProduction(b);
    assert.equal((await b.call('GET', '/api/me', undefined, T.dana)).data.user.reportsOpen, 0);
    assert.deepEqual((await b.call('GET', '/api/admin/reports', undefined, T.dana)).data.reports, []);
    // An account can still be erased.
    await b.db.prepare(`update app_modules set enabled = 1 where id = 'account_delete'`).run();
    const r = await b.call('POST', '/api/me/deletion', { confirm: true }, T.avaTok);
    await b.db.prepare(`update account_deletions set finish_by = '2026-01-01T00:00:00.000Z'`).run();
    assert.equal((await b.call('POST', `/api/admin/deletions/${r.data.request.id}/approve`, { confirm: true }, T.dana)).data.status, 'done');
  } finally { await b.dispose(); }
});

test('reporting: only what you can see, once each, and the list goes to Super Admins', async () => {
  await on('safety');
  assert.equal((await report(undefined, { kind: 'comment', id: 71, reason: 'harassment' })).status, 401);
  assert.equal((await report(S.joey, { kind: 'comment', id: 71, reason: 'dislike' })).status, 400);
  assert.equal((await report(S.joey, { kind: 'comment', id: 71, reason: 'toString' })).status, 400);
  assert.equal((await report(S.joey, { kind: 'nonsense', id: 1, reason: 'spam' })).status, 400);
  assert.equal((await report(S.joey, { kind: 'comment', id: 71, reason: 'harassment', note: 'Please look' })).data.already, false);
  assert.equal((await report(S.joey, { kind: 'comment', id: 71, reason: 'spam' })).data.already, true);
  assert.equal((await report(S.avaTok, { kind: 'person', id: ids.ed, reason: 'child_safety' })).status, 200, 'cast can report someone on the production');
  assert.equal((await report(S.joey, { kind: 'studio', id: S.studio, reason: 'other' })).status, 200);
  assert.equal((await report(S.joey, { kind: 'project', id: S.project, reason: 'stolen_work' })).status, 200);
  for (const [kind, id] of [['comment', 71], ['person', ids.ed], ['studio', S.studio], ['project', S.project], ['story', 'nope']]) {
    assert.equal((await report(S.out, { kind, id, reason: 'spam' })).status, 404, `${kind}: a stranger learns nothing`);
  }
  assert.equal((await report(S.joey, { kind: 'person', id: ids.joey, reason: 'spam' })).status, 404, 'not yourself');
  assert.equal((await w.call('GET', '/api/admin/reports', undefined, S.joey)).status, 403);
  const list = await reports();
  assert.equal(list.length, 4);
  assert.equal(list[0].reason, 'child_safety', 'first, though it came later');
  const c = list.find((r) => r.kind === 'comment');
  assert.deepEqual([c.excerpt, c.note, c.about.name, c.reporter.name, c.studio.id], ['something nasty', 'Please look', 'Ed Editor', 'Joseph A. Eulo', S.studio]);
  assert.equal((await w.call('GET', '/api/me', undefined, S.dana)).data.user.reportsOpen, 4);
});

test('blocking: their comments are hidden from you alone, and they can\'t add you anywhere', async () => {
  assert.equal((await w.call('PUT', `/api/me/blocks/${ids.joey}`, undefined, S.joey)).status, 400);
  assert.equal((await w.call('PUT', `/api/me/blocks/${ids.out}`, undefined, S.joey)).status, 404, 'only people you share a production with');
  assert.equal((await w.call('PUT', `/api/me/blocks/${ids.ed}`, undefined, S.joey)).status, 200);
  assert.equal((await w.call('PUT', `/api/me/blocks/${ids.ed}`, undefined, S.joey)).status, 200, 'twice is fine');
  const mine = (await comments(S.joey)).data.comments[0];
  assert.deepEqual([mine.body, mine.quote, mine.author_name, mine.hidden], ['', '', '', true]);
  assert.equal((await comments(S.ed)).data.comments[0].body, 'something nasty');
  assert.equal((await w.call('GET', '/api/me/blocks', undefined, S.joey)).data.blocked[0].name, 'Ed Editor');

  assert.equal((await w.call('PUT', `/api/me/blocks/${ids.ed}`, undefined, S.avaTok)).status, 200);
  const other = (await w.call('POST', `/api/studios/${S.studio}/projects`, { title: 'Two', type: 'Short', phases: [1], modules: {}, settings: {}, dates: {} }, S.joey)).data.id;
  const add = (tok) => w.call('POST', `/api/projects/${other}/people`, { kind: 'actor', name: 'Ava Lin', email: 'ava@example.com', role: 'X' }, tok);
  assert.equal((await add(S.ed)).data.code, 'cant_add');
  assert.equal((await w.call('POST', `/api/studios/${S.studio}/team`, { email: 'ava@example.com', role: 'viewer' }, S.ed)).data.code, 'cant_add');
  assert.equal((await add(S.joey)).status, 200, 'someone who isn\'t blocked still can');

  assert.equal((await w.call('DELETE', `/api/me/blocks/${ids.ed}`, undefined, S.joey)).status, 200);
  assert.equal((await comments(S.joey)).data.comments[0].body, 'something nasty');
});

test('closing a report: "removed" takes the comment away, and the reported words are cleared', async () => {
  const c = (await reports()).find((r) => r.kind === 'comment');
  const close = (id, outcome, tok = S.dana) => w.call('POST', `/api/admin/reports/${id}/close`, { outcome }, tok);
  assert.equal((await close(c.id, 'removed', S.joey)).status, 403);
  assert.equal((await close(c.id, 'whatever')).status, 400);
  assert.equal((await close(c.id, 'removed')).status, 200);
  assert.equal((await close(c.id, 'removed')).status, 404);
  assert.equal((await one('select body from editor_comments where id = 71')).body, '(Comment removed)');
  const done = (await reports()).find((r) => r.id === c.id);
  assert.deepEqual([done.status, done.outcome, done.excerpt, done.note], ['closed', 'removed', '', '']);
  await on('safety', false);
  assert.equal((await close((await reports()).find((r) => r.status === 'open').id, 'nothing_wrong')).status, 200, 'open ones can be closed after it is switched off');
});

test('terms: nothing until a version is published; then changes wait for a yes, and reading and leaving never do', async () => {
  const save = () => w.call('POST', '/api/studios', { name: 'Terms Test' }, S.joey);
  const publish = (version, tok = S.dana) => w.call('POST', '/api/admin/terms', { version, termsUrl: 'https://example.com/terms', privacyUrl: 'https://example.com/privacy' }, tok);
  await on('terms');
  assert.equal((await save()).status, 200, 'switched on with nothing published stops nobody');
  assert.equal((await publish('2027-01-15', S.joey)).status, 403);
  assert.equal((await publish('v1')).status, 400);
  assert.equal((await w.call('POST', '/api/admin/terms', { version: '2027-01-15', termsUrl: 'javascript:alert(1)', privacyUrl: 'https://example.com/p' }, S.dana)).status, 400);
  assert.equal((await publish('2027-01-15')).status, 200);
  assert.equal((await publish('2027-01-15')).status, 409);

  const r = await save();
  assert.deepEqual([r.status, r.data.code], [403, 'terms_needed']);
  assert.equal((await w.call('GET', `/api/studios/${S.studio}`, undefined, S.joey)).status, 200, 'reading works');
  await on('account_delete');
  assert.equal((await w.call('POST', '/api/me/deletion', { confirm: true }, S.joey)).status, 200, 'leaving works');
  await w.call('DELETE', '/api/me/deletion', undefined, S.joey);

  const accept = (body) => w.call('POST', '/api/me/terms', body, S.joey);
  assert.equal((await accept({ version: '2027-01-15' })).status, 409, 'it has to be a yes');
  assert.equal((await accept({ accept: true, version: '2026-01-01' })).data.code, 'terms_changed');
  assert.equal((await accept({ accept: true, version: '2027-01-15' })).status, 200);
  assert.ok((await w.call('GET', '/api/me/terms', undefined, S.joey)).data.terms.acceptedAt);
  assert.equal((await save()).status, 200);
  await publish('2027-02-01');
  assert.equal((await save()).data.code, 'terms_needed', 'a new version asks again');
  await on('terms', false);
  assert.equal((await save()).status, 200);
});
