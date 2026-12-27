// The delete-account, report, block and terms screens: their rules, and that they agree with the server's own lists.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import * as A from '../native/src/lib/account.js';
import { board } from '../native/src/lib/home.js';
import { openOn } from '../native/src/lib/editor.js';
import { REASONS } from '../worker/src/modules/safety.js';

let w, S;
const on = (m, v = true) => w.db.prepare('update app_modules set enabled = ?2 where id = ?1').bind(m, v ? 1 : 0).run();
before(async () => { w = await startWorker(); S = await seedProduction(w); });
after(() => w.dispose());

test('the reasons on screen are the server\'s, word for word, with a child\'s safety first', () => {
  assert.deepEqual(Object.fromEntries(A.REASONS), REASONS); assert.equal(A.REASONS[0][0], 'child_safety');
  assert.equal(A.outcomes('comment')[0][1], 'Take the comment away'); assert.equal(A.outcomes('studio')[0][1], 'I removed it'); assert.equal(A.aboutWhat({ kind: 'person', about: { name: 'Leo Park' } }), 'Leo Park'); assert.equal(A.aboutWhat({ kind: 'comment', about: { name: 'Leo Park' } }), 'A comment by Leo Park'); assert.equal(A.aboutWhat({ kind: 'project', about: null }), 'A project');
});
test('what happens to a studio is said plainly, and only a real pick is sent', () => {
  assert.match(A.studioFate({ outcome: 'deleted' }), /erased/); assert.match(A.studioFate({ outcome: 'kept' }), /Super Admins look after it/); assert.equal(A.studioFate({ outcome: 'handover', to: { name: 'Cal Ortiz' } }), 'It goes to Cal Ortiz.');
  const studios = [{ id: 'a', outcome: 'handover' }, { id: 'b', outcome: 'handover' }, { id: 'c', outcome: 'deleted' }];
  assert.deepEqual(A.picksOf(studios, { a: 'cal', c: 'dev' }), { a: 'cal' });
  assert.equal(A.heldFor(30), 'for 30 days'); assert.equal(A.heldFor(0), 'until the next daily clean-up'); assert.equal(A.left(1), '1 day left'); assert.equal(A.left(0), 'due now');
});
test('terms need a date and two secure addresses, and are asked for once per version', () => {
  assert.match(A.termsTrouble({}), /date/); assert.match(A.termsTrouble({ version: '2026-12-27', termsUrl: 'http://a.example/t' }), /terms/);
  assert.match(A.termsTrouble({ version: '2026-12-27', termsUrl: 'https://a.example/t', privacyUrl: '' }), /privacy/); assert.equal(A.termsTrouble({ version: '2026-12-27', termsUrl: 'https://a.example/t', privacyUrl: 'https://a.example/p' }), '');
  assert.equal(A.mustAccept(null), false); assert.equal(A.mustAccept({ version: 'x', acceptedAt: null }), true); assert.equal(A.mustAccept({ version: 'x', acceptedAt: '2026-12-27' }), false);
});
test('a blocked person\'s comment doesn\'t mark a line, and reports and deletions reach the dashboard', () => {
  assert.equal(openOn([{ id: 1, element_id: 'e', hidden: true }, { id: 2, element_id: 'f' }]).size, 1);
  const b = board({ needs: [{ kind: 'reports', n: 1 }, { kind: 'deletions', n: 2 }] }); const text = JSON.stringify(b); assert.match(text, /Look at a report/); assert.match(text, /Approve deleting 2 accounts/);
});
test('someone cast on a film can report it without being on the studio\'s team, and a stranger can\'t', async () => {
  await on('safety'); const { project_id: id } = await w.db.prepare('select project_id from people where id = ?1').bind(S.ava).first(); const say = (t) => w.call('POST', '/api/reports', { kind: 'project', id, reason: 'other' }, t);
  const work = await w.call('GET', `/api/me/work/${S.ava}`, undefined, S.avaTok); assert.equal(work.data.project.id, id);
  assert.equal((await w.call('GET', `/api/projects/${id}`, undefined, S.avaTok)).status, 404, 'they only see their own page');
  const r = await say(S.avaTok); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal((await say(await w.emailSignIn('stranger@example.com', 'Stranger'))).status, 404); await on('safety', false);
});
test('the server counts reports for a Super Admin\'s dashboard, and nobody else\'s', async () => {
  await on('my_dashboard'); const kinds = async (t) => (await w.call('GET', '/api/me/home', undefined, t)).data.needs.map((n) => n.kind);
  assert.ok((await kinds(S.dana)).includes('reports')); assert.ok(!(await kinds(S.avaTok)).includes('reports')); await on('my_dashboard', false);
});
test('deleting an account also clears its name from dates and what it had seen in the log', async () => {
  const id = (await w.db.prepare('select user_id from people where id = ?1').bind(S.ava).first()).user_id; const { project_id: film } = await w.db.prepare('select project_id from people where id = ?1').bind(S.ava).first();
  await on('account_delete'); await w.db.prepare(`insert into date_cards (id, project_id, title, due, who_id) values ('card-ava', ?1, 'Fitting', '2027-01-05', ?2)`).bind(film, id).run(); await w.db.prepare('insert into activity_seen (user_id, last_id) values (?1, 3)').bind(id).run();
  assert.equal((await w.call('POST', '/api/me/deletion', { confirm: true }, S.avaTok)).status, 200); await w.db.prepare(`update account_deletions set finish_by = '2026-01-01T00:00:00.000Z' where user_id = ?1`).bind(id).run();
  await (await w.mf.getWorker()).scheduled({ cron: '0 14 * * *' });
  assert.equal((await w.db.prepare(`select who_id from date_cards where id = 'card-ava'`).first()).who_id, null); assert.equal(await w.db.prepare('select 1 as x from activity_seen where user_id = ?1').bind(id).first(), null);
});
