// Production business setup: the Worker runs locally with an in-memory database. Covers the switch (off), roles and
// studio privacy, "the script is done" and its question, the four steps, clashing saves, and that no private number gets in.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import { STEPS, PAPERS, STATES, STATE_FACTS, LINKS, looksLikeNumber, isDate, addDays, nextStep, doneCount, papersFor, noticeDue } from '../web/src/lib/bizSetup.js';
import { placeFor, roomsOf } from '../web/src/lib/pages.js';

let w, S, B;
const call = (method, path, body, tok = S.joey) => w.call(method, `${B}${path}`, body, tok);
const setup = async (tok) => (await call('GET', '', undefined, tok)).data.setup;

before(async () => {
  w = await startWorker('biz');
  S = await seedProduction(w);
  B = `/api/projects/${S.project}/business`;
  S.eli = await w.emailSignIn('eli@example.com', 'Eli Park');
  S.vic = await w.emailSignIn('vic@example.com', 'Vic Moreno');
  for (const [email, role] of [['eli@example.com', 'editor'], ['vic@example.com', 'viewer']]) await w.call('POST', `/api/studios/${S.studio}/team`, { email, role }, S.joey);
  S.stranger = await w.emailSignIn('stranger@example.com', 'Pat Doe');
});
after(async () => { await w?.dispose(); });

test('the switch starts off, and every address says so', async () => {
  const m = (await w.call('GET', `/api/projects/${S.project}`, undefined, S.joey)).data.modules.find((x) => x.id === 'biz_setup');
  assert.equal(m.on, false); assert.equal(m.appOn, false);
  for (const [method, path] of [['GET', ''], ['PATCH', ''], ['PUT', '/script'], ['PUT', '/answer']]) assert.equal((await call(method, path, method === 'GET' ? undefined : { done: true, answer: 'yes' })).data.code, 'module_off');
});

test('the code is safe on a database that does not have the new table and switch yet', async () => {
  const old = await startWorker('biz-old');
  const O = await seedProduction(old);
  await old.db.prepare("delete from app_modules where id = 'biz_setup'").run();
  await old.db.prepare('drop table biz_setups').run();
  const p = await old.call('GET', `/api/projects/${O.project}`, undefined, O.joey);
  assert.equal(p.status, 200); assert.equal(p.data.modules.some((x) => x.id === 'biz_setup'), false);
  for (const path of ['script', 'people', 'cot']) assert.notEqual((await old.call('GET', `/api/projects/${O.project}/${path}`, undefined, O.joey)).status, 500);
  assert.equal((await old.call('GET', `/api/projects/${O.project}/business`, undefined, O.joey)).data.code, 'module_off');
  assert.equal((await old.call('PUT', `/api/admin/modules/biz_setup`, { enabled: true }, O.dana)).status >= 400, true);
  await old.dispose();
});

test('"the script is done" asks the question; not yet leaves it; done again asks again', async () => {
  assert.equal((await w.call('PUT', '/api/admin/modules/biz_setup', { enabled: true }, S.dana)).status, 200);
  assert.deepEqual([(await setup()).scriptDoneAt, (await setup()).answer], [null, '']);
  assert.equal((await call('PUT', '/script', { done: true }, S.vic)).status, 403);
  const done = await call('PUT', '/script', { done: true }, S.eli);     // a writer who is an editor can say so
  assert.equal(done.status, 200); assert.ok(done.data.setup.scriptDoneAt); assert.equal(done.data.setup.scriptDoneBy, 'Eli Park');
  assert.equal(done.data.canEdit, false); assert.equal(done.data.canMark, true);
  assert.equal((await call('PUT', '/answer', { answer: 'yes' }, S.eli)).status, 403);   // starting pre-production is a producer's call
  assert.equal((await call('PUT', '/answer', { answer: 'maybe' })).status, 400);
  assert.equal((await call('PUT', '/answer', { answer: 'later' })).data.setup.answer, 'later');
  assert.equal((await call('PUT', '/script', { done: false })).data.setup.scriptDoneAt, null);
  assert.equal((await call('PUT', '/script', { done: true })).data.setup.answer, '');
});

test('yes opens the setup and moves a project in Development on; it can also start without the script being done', async () => {
  const id = (await w.call('POST', `/api/studios/${S.studio}/projects`, { title: 'Short One', type: 'Short', phases: [0, 1, 2] }, S.joey)).data.id;
  const status = async (p) => (await w.call('GET', `/api/projects/${p}`, undefined, S.joey)).data.project.status;
  assert.equal(await status(id), 'Development');
  assert.equal((await w.call('PUT', `/api/projects/${id}/business/answer`, { answer: 'later' }, S.joey)).status, 200);
  assert.equal(await status(id), 'Development');
  const y = await w.call('PUT', `/api/projects/${id}/business/answer`, { answer: 'yes' }, S.joey);
  assert.equal(y.data.setup.answer, 'yes'); assert.equal(y.data.setup.scriptDoneAt, null);
  assert.equal(await status(id), 'Pre-production');
  // going back to writing keeps the setup; a project without that phase, or further along, stays where it is
  await w.call('PUT', `/api/projects/${id}/business/script`, { done: false }, S.joey);
  assert.equal((await w.call('GET', `/api/projects/${id}/business`, undefined, S.joey)).data.setup.answer, 'yes');
  const no = (await w.call('POST', `/api/studios/${S.studio}/projects`, { title: 'No prep', type: 'Short', phases: [0, 3] }, S.joey)).data.id;
  await w.call('PUT', `/api/projects/${no}/business/answer`, { answer: 'yes' }, S.joey);
  assert.equal(await status(no), 'Development');
  await w.call('PATCH', `/api/projects/${id}`, { status: 'Post' }, S.joey);
  await w.call('PUT', `/api/projects/${id}/business/answer`, { answer: 'yes' }, S.joey);
  assert.equal(await status(id), 'Post');
});

test('steps, papers and the company save one at a time; older copies get the newer one back', async () => {
  let v = (await call('PUT', '/answer', { answer: 'yes' })).data.setup.version;
  const save = async (b) => { const r = await call('PATCH', '', { ...b, baseVersion: v }); assert.equal(r.status, 200, JSON.stringify(r.data)); v = r.data.setup.version; return r.data.setup; };
  assert.equal((await save({ companyKind: 'film', companyName: '  Static Bloom  Film LLC ', state: 'NY' })).companyName, 'Static Bloom Film LLC');
  assert.equal(nextStep(await setup()), 'llc');
  await save({ step: { id: 'llc', status: 'doing' } });
  assert.equal(nextStep(await setup()), 'llc');
  const s = await save({ step: { id: 'llc', status: 'done', date: '2026-12-14' } });
  assert.deepEqual(s.steps.llc, { status: 'done', date: '2026-12-14' });
  assert.equal(nextStep(s), 'ein'); assert.equal(doneCount(s), 1);
  assert.equal((await save({ paper: { id: 'certificate', on: true } })).papers.certificate, true);
  assert.ok(isDate((await save({ step: { id: 'bank', status: 'done' } })).steps.bank.date), 'a done step without a date gets today');
  assert.equal((await save({ step: { id: 'bank', status: 'todo', date: '2026-12-20' } })).steps.bank.date, '');
  assert.equal((await save({ companyKind: 'existing' })).steps.llc.status, 'done');    // changing the company keeps the work
  const clash = await call('PATCH', '', { state: 'NJ', baseVersion: v - 1 });
  assert.equal(clash.status, 409); assert.equal(clash.data.setup.state, 'NY');
  assert.equal((await setup()).state, 'NY');
  for (const b of [{ state: 'ZZ' }, { state: 'toString' }, { companyKind: 'x' }, { step: { id: 'loan', status: 'done' } }, { step: { id: 'llc', status: 'paid' } }, { step: { id: 'llc', status: 'done', date: '2026-02-31' } }, { paper: { id: 'ssn', on: true } }]) {
    assert.equal((await call('PATCH', '', { ...b, baseVersion: v })).status, 400, JSON.stringify(b));
  }
  assert.equal((await setup()).version, v);
});

test('private numbers are turned away, and unknown fields are never kept', async () => {
  const v = (await setup()).version;
  for (const n of ['123-45-6789', '12-3456789', '4111 1111 1111 1111', 'Acme 021000021', '１２３４５６７８９']) {
    const r = await call('PATCH', '', { companyName: n, baseVersion: v });
    assert.equal(r.data.code, 'no_numbers', n);
  }
  for (const n of ['Film 2027 LLC', '1984 Pictures LLC', 'Studio 54 & 1999 Films']) assert.equal(looksLikeNumber(n), false, n);
  await call('PATCH', '', { ein: '12-3456789', ssn: '123-45-6789', step: { id: 'ein', status: 'done', date: '2026-12-16', number: '12-3456789' }, paper: { id: 'ein_letter', on: '12-3456789' }, baseVersion: v });
  const row = await w.db.prepare('select * from biz_setups where project_id = ?1').bind(S.project).first();
  assert.equal(/3456789|45-6789/.test(JSON.stringify(row)), false);
  const log = JSON.stringify((await w.db.prepare('select detail from activity_log').all()).results);
  assert.equal(/3456789|45-6789/.test(log), false);
});

test('only the studio sees it, only producers change it, and a Super Admin\'s change is logged', async () => {
  assert.equal((await call('GET', '', undefined, S.stranger)).status, 404);
  assert.equal((await call('GET', '', undefined, null)).status, 401);
  assert.equal((await call('GET', '', undefined, S.vic)).data.canEdit, false);
  for (const t of [S.vic, S.eli]) assert.equal((await call('PATCH', '', { state: 'NJ' }, t)).status, 403);
  assert.equal((await call('PATCH', '', { state: 'NJ' }, S.dana)).status, 200);
  assert.ok(await w.db.prepare("select 1 from activity_log where action = 'admin_business_setup_saved'").first());
});

test('the list itself: order, links, facts, and where it sits', () => {
  assert.deepEqual(STEPS.map((s) => s.id), ['llc', 'ein', 'bank', 'wrapbook']);
  for (const s of STEPS) for (const p of s.papers) assert.ok(PAPERS[p], p);
  for (const u of [...Object.values(LINKS), ...Object.values(STATE_FACTS).map((s) => s.url)]) assert.match(u, /^https:\/\/([a-z]+\.)*(irs\.gov|nj\.gov|ny\.gov|wrapbook\.com)\//);
  assert.equal(Object.keys(STATES).length, 52);
  assert.equal(addDays('2026-12-14', 120), '2027-04-13');
  const ny = { companyKind: 'film', state: 'NY', steps: { llc: { status: 'done', date: '2026-12-14' } }, papers: {} };
  assert.equal(noticeDue(ny), '2027-04-13');
  assert.equal(noticeDue({ ...ny, papers: { notice: true } }), null);
  assert.equal(noticeDue({ ...ny, state: 'NJ' }), null); assert.equal(noticeDue({ ...ny, companyKind: 'existing' }), null);
  assert.equal(papersFor(ny, STEPS[0]).includes('notice'), true); assert.equal(papersFor({ ...ny, state: 'NJ' }, STEPS[0]).includes('notice'), false);
  assert.equal(roomsOf('prep', ['script', 'business', 'cast'])[0], 'business');
  assert.deepEqual(placeFor({ tab: 'business', last: 'story', open: ['business', 'editor'], status: 'Development' }), { page: 'prep', tab: 'business' });
});
