// Protecting a script: the fingerprint, the certificate's number, the time stamp and its proof file, a script written elsewhere, the
// copyright walk and what lands in the Chain of Title. The OpenTimestamps calendars are played by stand-ins, so nothing leaves the tests.
// The proof reader was also tried by hand on the real sample proofs that OpenTimestamps publishes, and gave back each one byte for byte.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { startWorker, seedProduction } from './harness.mjs';
import { fingerprintOf, fromHex, sha256, toHex } from '../web/src/lib/sha256.js';
import { cleanCopyright, formFor, inGroups, NO_COPYRIGHT, numberOf, QUESTIONS, STAMPS } from '../web/src/lib/registry.js';
import { CALENDARS, readProof, stamp, standing, upgrade, writeProof } from '../worker/src/ots.js';
import * as SP from '../web/src/lib/screenplay.js';
import { fill } from '../native/src/lib/binder.js';
import { pageHtml } from '../native/src/lib/paperHtml.js';
import { certificateBlocks, certificateTitle, hasDraft, matchFor, nextOf, standsAt, STEPS } from '../native/src/lib/registry.js';

const bytes = (...p) => Uint8Array.from(p.flatMap((x) => (typeof x === 'string' ? [...Buffer.from(x, 'hex')] : [...x])));
const PENDING = '83dfe30d2ef90c8e'; const BITCOIN = '0588960d73d71901';
const pending = (url) => { const u = Buffer.from(url); return bytes([0], PENDING, [u.length + 1, u.length], u); };
const inBlock = bytes([0xf0, 4], 'cafebabe', [0x08, 0], BITCOIN, [3], [0xa0, 0xc3, 0x36]);   // append, hash, then block 893,344
const HOME = 'https://alice.btc.calendar.opentimestamps.org';
let w, S; const sent = []; let up = true; let ready = false;
function calendar(req, url, body) {
  if (!up) return new Response('no', { status: 503 }); const u = new URL(url);
  if (u.pathname === '/digest') { sent.push({ url, body, headers: Object.fromEntries(req.headers ?? []) }); return new Response(bytes([0xf0, 2], '0102', [0x08], pending(HOME))); }
  if (u.pathname.startsWith('/timestamp/')) { sent.push({ url }); return ready ? new Response(inBlock) : new Response('Pending', { status: 404 }); }
  return undefined;
}
const outside = async (req) => { const u = new URL(req.url); if (!/opentimestamps|eternitywall|catallaxy/.test(u.host)) return undefined; return calendar(req, req.url, req.method === 'POST' ? new Uint8Array(await req.arrayBuffer()) : null); };
const on = async (m, enabled = true) => assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled }, S.dana)).status, 200);
const api = (method, path, body, who = S.eli) => w.call(method, `/api/projects/${S.project}${path}`, body, who);
const reg = async (who) => (await api('GET', '/registry', undefined, who)).data;
const rights = async () => (await api('GET', '/cot', undefined, S.joey)).data.items.filter((i) => i.category === 'script');
const daily = async () => (await w.mf.getWorker()).scheduled({ cron: '0 14 * * *' });

before(async () => {
  w = await startWorker('registry', { outbound: outside }); S = await seedProduction(w, { modules: ['editor', 'cot'] });
  S.eli = await w.emailSignIn('eli@example.com', 'Eli Park'); S.vic = await w.emailSignIn('vic@example.com', 'Vic Moreno');
  for (const [email, role] of [['eli@example.com', 'editor'], ['vic@example.com', 'viewer']]) await w.call('POST', `/api/studios/${S.studio}/team`, { email, role }, S.joey);
  const el = SP.makeElement; const elements = [el('scene', 'EXT. DOCK - NIGHT'), el('action', 'June waits. No boat. Café lights.'), el('scene', 'INT. FERRY - NIGHT'), el('character', 'June'), el('dialogue', 'You came back.')];
  S.doc = (await w.call('POST', `/api/projects/${S.project}/editor`, { title: 'Night Ferry', content: { titlePage: SP.emptyTitlePage(), elements } }, S.eli)).data.id;
});
after(async () => { await w?.dispose(); });

test('the fingerprint is SHA-256, the same as every other tool works out', () => {
  assert.equal(fingerprintOf(new Uint8Array()), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  for (let n = 0; n < 200; n += 1) { const b = randomBytes(n); assert.equal(toHex(sha256(b)), createHash('sha256').update(b).digest('hex'), `${n} bytes`); }
  const big = randomBytes(1_000_003); assert.equal(fingerprintOf(big), createHash('sha256').update(big).digest('hex')); assert.equal(inGroups('a'.repeat(64)).split(' ').length, 8);
  assert.equal(numberOf(42, '2026-12-27T23:00:00Z'), 'IFC-2026-00042');
});

test('a proof file is read, finished and written again without losing anything', async () => {
  const digest = randomBytes(32); const seen = []; const get = async (url, o) => { seen.push({ url, o }); return calendar({ headers: [] }, url, o.body); };
  const p = await stamp(new Uint8Array(digest), { get }); assert.equal(seen.length, CALENDARS.length); assert.ok(seen.every((s) => s.o.body.length === 32 && !Buffer.from(s.o.body).equals(digest)), 'the calendars never see the fingerprint itself');
  const file = writeProof(p); assert.equal(Buffer.from(file.slice(1, 15)).toString(), 'OpenTimestamps'); assert.deepEqual(writeProof(readProof(file)), file); assert.deepEqual(readProof(file).digest, new Uint8Array(digest));
  assert.deepEqual(standing(p).blocks, []); assert.equal(standing(p).waiting.length, 1, 'four calendars that say the same thing say it once');
  assert.equal(await upgrade(p, { get }), false, 'not in Bitcoin yet'); ready = true; const back = readProof(file); assert.equal(await upgrade(back, { get }), true); assert.deepEqual(standing(readProof(writeProof(back))).blocks, [893344]); ready = false;
  assert.equal(seen.at(-1).url, `${HOME}/timestamp/${toHex(standing(p).waiting[0].at.msg)}`);
  assert.throws(() => readProof(file.slice(0, 60)), /cut short/); assert.throws(() => readProof(bytes(file, [1])), /after the proof/); assert.throws(() => readProof(new Uint8Array(80)), /isn't a proof/);
});

test('a proof can\'t send the app anywhere but a calendar, and other steps are carried through', async () => {
  const odd = bytes(writeProof(await stamp(new Uint8Array(32), { get: async () => new Response(pending('https://example.com')) }))); const asked = [];
  assert.equal(await upgrade(readProof(odd), { get: async (u) => { asked.push(u); return new Response(inBlock); } }), false); assert.deepEqual(asked, []);
  const old = bytes(writeProof(await stamp(new Uint8Array(32), { get: async () => new Response(bytes([0x03, 0x08], pending(HOME))) }))); assert.deepEqual(writeProof(readProof(old)), old);
  assert.equal(await stamp(new Uint8Array(32), { get: async () => { throw new Error('down'); } }), null);
});

test('switched off, nothing shows and nothing is sent', async () => {
  sent.length = 0;
  assert.equal((await api('GET', '/registry')).status, 403); assert.equal((await api('POST', '/registry', { docId: S.doc, writers: 'Eli Park', sure: true })).status, 403); await daily(); assert.equal(sent.length, 0); await on('script_registry');
});

test('registering a script written here: a number, the exact file, and a line in the Chain of Title', async () => {
  assert.equal((await reg()).scripts[0].why, ''); assert.match((await reg(S.vic)).scripts[0].why, /not change it/); assert.match((await reg(S.joey)).scripts[0].why, /that's Eli Park/);
  assert.equal((await api('POST', '/registry', { docId: S.doc, writers: 'Eli Park' })).status, 400, 'the tick is theirs'); assert.equal((await api('POST', '/registry', { docId: S.doc, writers: ' ', sure: true })).status, 400);
  assert.equal((await api('POST', '/registry', { docId: S.doc, writers: 'Eli Park', sure: true }, S.joey)).status, 409, 'only the writer');
  const r = await api('POST', '/registry', { docId: S.doc, writers: 'Eli Park', sure: true }); assert.equal(r.status, 200, JSON.stringify(r.data)); const [x] = r.data.registrations;
  assert.match(x.number, /^IFC-20\d\d-00001$/); assert.equal(x.stamp, 'sent'); assert.equal(x.fileName, 'Night Ferry.txt'); assert.equal(x.by, 'Eli Park');
  const file = await w.mf.dispatchFetch(`https://prod.test/api/registrations/${x.id}/file`, { headers: { Authorization: `Bearer ${S.eli}` } }); const got = new Uint8Array(await file.arrayBuffer());
  assert.equal(createHash('sha256').update(got).digest('hex'), x.fingerprint, 'the file they download is the file that was registered'); assert.equal(got.length, x.size); assert.match(Buffer.from(got).toString(), /Café lights/);
  assert.equal(sent.length, 4); assert.ok(sent.every((s) => s.body.length === 32 && toHex(s.body) !== x.fingerprint && !/Night|Eli|Ferry/i.test(JSON.stringify(s.headers)))); S.reg = x;
  const [it] = await rights(); assert.match(it.title, /^ifc script registry: Night Ferry/); assert.equal(it.party, 'Eli Park'); assert.ok(it.note.includes(x.number) && it.note.includes(x.fingerprint)); assert.equal(it.check?.state ?? it.state, 'clear');
  const again = await api('POST', '/registry', { docId: S.doc, writers: 'Eli Park', sure: true }); assert.equal(again.status, 409); assert.match(again.data.error, /already registered, as IFC-/);
  assert.equal((await w.call('DELETE', `/api/registrations/${x.id}`, undefined, S.joey)).status, 409, 'a registration stays');
});

test('the time stamp finishes by itself once it\'s in Bitcoin, and the proof can be taken away', async () => {
  await daily(); assert.equal((await reg()).registrations[0].stamp, 'sent'); ready = true; await daily(); const [x] = (await reg()).registrations; assert.equal(x.stamp, 'done'); assert.equal(x.block, 893344);
  const res = await w.mf.dispatchFetch(`https://prod.test/api/registrations/${x.id}/proof`, { headers: { Authorization: `Bearer ${S.eli}` } }); assert.match(res.headers.get('content-disposition'), /Night Ferry\.txt\.ots/);
  const p = readProof(new Uint8Array(await res.arrayBuffer())); assert.equal(toHex(p.digest), x.fingerprint); const n = sent.length; await daily(); assert.equal(sent.length, n, 'nothing left to ask'); ready = false; assert.ok(STAMPS[x.stamp]);
});

test('with review and lock on, only a locked draft with no open round of colored pages can be registered', async () => {
  await on('review_lock'); assert.match((await reg()).scripts[0].why, /Lock the script first/);
  const doc = async () => (await w.call('GET', `/api/editor/${S.doc}`, undefined, S.eli)).data.doc;
  const d = await doc(); await w.call('PUT', `/api/editor/${S.doc}`, { baseVersion: d.version, content: { ...d.content, elements: [...d.content.elements, SP.makeElement('action', 'The horn sounds.')] } }, S.eli);
  const l = await w.call('POST', `/api/editor/${S.doc}/lock`, { version: (await doc()).version }, S.eli); assert.equal(l.status, 200, JSON.stringify(l.data));
  up = false; const r = await api('POST', '/registry', { docId: S.doc, writers: 'Eli Park', sure: true }); assert.equal(r.status, 200, JSON.stringify(r.data)); const x = r.data.registrations[0];
  assert.equal(x.draft, 'White'); assert.equal(x.stamp, 'none', 'the calendars were down, and it\'s registered all the same'); assert.match(x.number, /00002$/); assert.equal(x.fileName, 'Night Ferry-white.txt');
  assert.equal((await w.call('GET', `/api/registrations/${x.id}/proof`, undefined, S.eli)).status, 404); up = true; assert.equal((await w.call('POST', `/api/registrations/${x.id}/stamp`, {}, S.eli)).data.registrations[0].stamp, 'sent');
  const c = await w.call('POST', `/api/editor/${S.doc}/revisions`, {}, S.eli); assert.equal(c.status, 200, JSON.stringify(c.data)); assert.match((await reg()).scripts[0].why, /Finish the blue pages first/);
});

test('a script written somewhere else sends its fingerprint, waits to be paid for, and is registered when it is', async () => {
  const b = { title: 'Harbor Lights', writers: 'Eli Park', fileName: 'harbor.pdf', size: 4000, fingerprint: 'ab'.repeat(32), sure: true }; const n = sent.length;
  assert.equal((await api('POST', '/registry/outside', { ...b, fingerprint: 'xyz' })).status, 400); assert.equal((await api('POST', '/registry/outside', b, S.vic)).status, 403);
  const r = await api('POST', '/registry/outside', b); assert.equal(r.status, 200, JSON.stringify(r.data)); const x = r.data.registrations[0]; assert.equal(x.status, 'waiting'); assert.equal(x.number, ''); assert.equal(sent.length, n, 'no stamp until it\'s registered');
  assert.equal((await w.call('POST', `/api/registrations/${x.id}/paid`, {}, S.joey)).status, 403, 'only a Super Admin'); assert.equal((await w.call('POST', `/api/registrations/${x.id}/stamp`, {}, S.eli)).status, 409);
  const other = (await api('POST', '/registry/outside', { ...b, title: 'Two', fingerprint: 'cd'.repeat(32) })).data.registrations[0]; assert.equal((await w.call('DELETE', `/api/registrations/${other.id}`, undefined, S.eli)).data.registrations.some((y) => y.id === other.id), false);
  const p = await w.call('POST', `/api/registrations/${x.id}/paid`, {}, S.dana); assert.equal(p.status, 200, JSON.stringify(p.data)); const done = p.data.registrations.find((y) => y.id === x.id); assert.equal(done.status, 'registered'); assert.match(done.number, /^IFC-/); assert.equal(done.stamp, 'sent');
  assert.equal((await w.call('GET', `/api/registrations/${x.id}/file`, undefined, S.eli)).status, 404); assert.equal((await rights()).filter((i) => /Harbor/.test(i.title)).length, 1);
  await w.call('POST', `/api/registrations/${x.id}/paid`, {}, S.dana); assert.equal((await rights()).filter((i) => /Harbor/.test(i.title)).length, 1, 'said twice, filed once');
});

test('the copyright walk picks the form, keeps where it stands, and files it', async () => {
  const yes = Object.fromEntries(QUESTIONS.map(([k]) => [k, 'yes'])); assert.equal(formFor({ one: 'yes' }), null); assert.equal(formFor(yes).id, 'single'); for (const [k] of QUESTIONS) assert.equal(formFor({ ...yes, [k]: 'no' }).id, 'standard', k);
  assert.throws(() => cleanCopyright({ status: 'registered' }, NO_COPYRIGHT), /registration number/); assert.throws(() => cleanCopyright({ status: 'applied', appliedOn: '2026-02-31' }, NO_COPYRIGHT), /isn't a day/);
  const n = (await rights()).length; let c = (await api('PUT', '/copyright', { answers: yes })).data.copyright; assert.equal(c.answers.human, 'yes'); assert.equal((await rights()).length, n, 'answers alone file nothing');
  c = (await api('PUT', '/copyright', { status: 'applied', appliedOn: '2026-12-27', caseNumber: '1-23' })).data.copyright; assert.equal(c.answers.one, 'yes'); let it = (await rights()).find((i) => /US copyright/.test(i.title)); assert.equal(it.status, 'requested'); assert.match(it.note, /1-23/);
  await api('PUT', '/copyright', { status: 'registered', registeredOn: '2027-02-01', regNumber: 'PAu 1-2-3' }); it = (await rights()).filter((i) => /US copyright/.test(i.title)); assert.equal(it.length, 1); assert.equal(it[0].status, 'received'); assert.match(it[0].note, /PAu 1-2-3/);
  assert.equal((await api('PUT', '/copyright', { status: 'none' }, S.vic)).status, 403);
});

test('a table read is kept, changed and taken away, before or after the lock', async () => {
  assert.equal((await api('POST', '/table-reads', { heldOn: 'soon' })).status, 400); const a = await api('POST', '/table-reads', { heldOn: '2027-01-09', place: 'The studio', readers: 'Ava, Priya', notes: 'Scene 2 drags.' }); assert.equal(a.data.reads.length, 1);
  const { id } = a.data.reads[0]; assert.equal((await api('PUT', `/table-reads/${id}`, { heldOn: '2027-01-10', notes: 'Better.' })).data.reads[0].notes, 'Better.'); assert.equal((await api('PUT', '/table-reads/nope', { heldOn: '2027-01-10' })).status, 404);
  assert.equal((await api('DELETE', `/table-reads/${id}`, undefined, S.vic)).status, 403); assert.equal((await api('DELETE', `/table-reads/${id}`)).data.reads.length, 0);
});

test('the screen, the printed certificate and the binder say the same thing', async () => {
  const d = await reg(); assert.deepEqual(STEPS.map(([id]) => standsAt(id, d)[1]), [false, true, false, true]); assert.equal(nextOf({ registrations: [], reads: [], copyright: NO_COPYRIGHT }), 'register');
  const pages = { reads: [], copyright: NO_COPYRIGHT, registrations: [{ status: 'registered', stamp: 'done', docId: 'a', draft: 'White' }], scripts: [{ id: 'a', draft: 'White', why: '' }] }; assert.equal(nextOf(pages), 'copyright'); assert.equal(hasDraft(pages, pages.scripts[0]), true);
  pages.scripts[0].draft = 'Blue'; assert.equal(nextOf(pages), 'register'); assert.deepEqual(standsAt('register', pages), ['New draft to register', false]); pages.scripts[0].why = 'Finish the blue pages first.'; assert.equal(nextOf(pages), 'copyright'); const r = d.registrations.at(-1);
  const page = pageHtml(certificateTitle(r), certificateBlocks(r)); for (const x of [r.number, r.title, r.writers, inGroups(r.fingerprint), 'block 893,344', 'a US copyright registration']) assert.ok(page.includes(x), x);
  assert.match(matchFor(r.fingerprint, d).text, new RegExp(r.number)); assert.equal(matchFor('0'.repeat(64), d).found, false);
  const raw = async (x) => new Uint8Array(await (await w.mf.dispatchFetch(`https://prod.test${x}`, { headers: { Authorization: `Bearer ${S.joey}` } })).arrayBuffer());
  const b = await fill({ project: { id: S.project, title: 'Static Bloom', dates: {} }, studio: { name: 'S' }, modules: [{ id: 'script_registry', on: true }], today: '2027-01-02', pick: ['rights'], api: { get: async (x) => (await w.call('GET', x, undefined, S.joey)).data, getOwnBytes: raw } });
  assert.deepEqual(b.left, []); const at = `Script registry/${r.number}/`; const f = Object.fromEntries(b.folders[0].files.map((x) => [x.path, x.data])); assert.ok(f[`${at}Certificate.pdf`]); assert.equal(fingerprintOf(f[`${at}${r.fileName}`]), r.fingerprint); assert.equal(toHex(readProof(f[`${at}${r.fileName}.ots`]).digest), r.fingerprint);
});
