// Agreement versions: new people get the newest, anyone already sent a memo keeps the one they were sent, and the
// project setup reads the app's real module switches.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { startWorker, seedProduction } from './harness.mjs';
import { AGREEMENTS, DOCUMENTS, documentFor } from '../worker/src/agreements.js';

let w; let S;
before(async () => { w = await startWorker('agreements'); S = await seedProduction(w, { modules: ['cot', 'editor'] }); });
after(async () => { await w?.dispose(); });
const person = async (id) => (await w.call('GET', `/api/people/${id}`, undefined, S.joey)).data;

async function invited(kind, name, email) {
  const a = await w.call('POST', `/api/projects/${S.project}/people`, { kind, name, email, role: 'June' }, S.joey);
  const tok = await w.emailSignIn(email, name);
  await w.call('POST', `/api/invite/${a.data.inviteLink.split('/invite/')[1]}/accept`, {}, tok);
  await w.call('POST', `/api/me/work/${a.data.id}/profile`, { legalName: name, noImdb: true }, tok);
  return { id: a.data.id, tok };
}

test('every PDF is on file and is exactly the one its fingerprint names', () => {
  for (const d of [...AGREEMENTS.actor, ...AGREEMENTS.crew]) {
    assert.equal(createHash('sha256').update(readFileSync(`web/public${d.file}`)).digest('hex'), d.sha256, d.file);
  }
});

test('new cast and crew sign the December 23, 2026 agreements', async () => {
  for (const [id, key] of [[S.ava, 'actors_bill_of_rights'], [S.priya, 'collaborators_bill_of_rights']]) {
    const p = await person(id);
    assert.equal(p.document.version, '2026-12-23');
    assert.equal(p.person.deal.agreement, '2026-12-23');
    const sig = (await w.db.prepare('select document, doc_sha256, fields from signatures where person_id = ?1').bind(id).all()).results;
    assert.equal(sig.length, 2);
    for (const s of sig) { assert.equal(s.document, key); assert.equal(s.doc_sha256, p.document.sha256); assert.equal(JSON.parse(s.fields).agreement, '2026-12-23'); }
  }
});

for (const [kind, name, email, sha] of [['actor', 'Old Actor', 'old-actor@example.com', AGREEMENTS.actor[1].sha256], ['crew', 'Old Crew', 'old-crew@example.com', AGREEMENTS.crew[1].sha256]]) {
  test(`${kind}: a memo sent before this change stays on April 8, 2025, through signing and Chain of Title`, async () => {
    const o = await invited(kind, name, email);
    const deal = { compensation: ['credit'], productionCompany: 'F', producerName: 'Joseph A. Eulo', ipOwner: 'F', jurisdictionState: 'New York', jurisdictionCounty: 'Kings', workCopyTimeframe: '30 days after release', roles: ['Writer'], scopeOfWork: 'Script', laborValue: 1 };
    await w.db.prepare(`update people set status = 'Memo sent', deal = ?2 where id = ?1`).bind(o.id, JSON.stringify(deal)).run(); // as the old app left it
    assert.equal((await person(o.id)).document.version, '2025-04-08');
    // Editing or sending the memo again doesn't move them, and the browser can't pick a version.
    assert.equal((await w.call('PATCH', `/api/people/${o.id}`, { deal: { ...deal, agreement: '2026-12-23' } }, S.joey)).status, 200);
    assert.equal((await person(o.id)).document.version, '2025-04-08');
    const again = await w.call('POST', `/api/people/${o.id}/send-memo`, {}, S.joey);
    assert.equal(again.status, 200, JSON.stringify(again.data));
    await w.call('POST', `/api/me/work/${o.id}/memo`, { agree: true }, o.tok);
    assert.equal((await w.call('GET', `/api/me/work/${o.id}`, undefined, o.tok)).data.document.sha256, sha);
    assert.equal((await w.call('POST', `/api/me/work/${o.id}/sign`, { typedName: name, confirm: true }, o.tok)).status, 200);
    assert.equal((await w.call('POST', `/api/people/${o.id}/countersign`, { typedName: 'Joseph A. Eulo', confirm: true }, S.joey)).status, 200);
    const sig = (await w.db.prepare('select doc_sha256 from signatures where person_id = ?1').bind(o.id).all()).results;
    assert.deepEqual(sig.map((s) => s.doc_sha256), [sha, sha]);
    const row = (await w.call('GET', `/api/projects/${S.project}/cot`, undefined, S.joey)).data.people.find((p) => p.id === o.id);
    assert.equal(row.state, 'clear', JSON.stringify(row.issues));
    assert.equal(row.document.sha256, sha);
  });
}

test('someone not sent a memo yet moves to the newest version', () => {
  for (const status of ['Invited', 'Profile complete']) assert.equal(documentFor({ kind: 'crew', status, deal: '{}' }), DOCUMENTS.crew);
  assert.equal(documentFor({ kind: 'crew', status: 'Signed', deal: '{}' }).version, '2025-04-08', 'signed before versions were recorded');
});

test('the project setup gets the real switches and the current agreements', async () => {
  const s = (await w.call('GET', `/api/studios/${S.studio}`, undefined, S.joey)).data;
  const on = (id) => s.modules.find((m) => m.id === id).appOn;
  assert.equal(on('editor'), true);
  assert.equal(on('cot'), true);
  assert.equal(on('post'), false);
  assert.equal(s.documents.crew.name, 'Collaborators Bill of Rights');
  // A module switched off in the setup is off in the new project; one left alone follows the app.
  const id = (await w.call('POST', `/api/studios/${S.studio}/projects`, { title: 'Second', type: 'Short', phases: [1], modules: { editor: false }, settings: {}, dates: {} }, S.joey)).data.id;
  const mods = (await w.call('GET', `/api/projects/${id}`, undefined, S.joey)).data.modules;
  assert.equal(mods.find((m) => m.id === 'editor').on, false);
  assert.equal(mods.find((m) => m.id === 'cot').on, true);
  assert.equal(mods.find((m) => m.id === 'cast').on, true);
});
