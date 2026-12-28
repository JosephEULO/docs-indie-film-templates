// The production binder: its switch and who may take it, what the server counts and keeps, the PDFs, and what ends up in the ZIP.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { strFromU8, unzipSync } from 'fflate';
import { startWorker, seedProduction } from './harness.mjs';
import { cleanFolders, cleanFootage, FOLDER_IDS } from '../web/src/lib/binderRules.js';
import { linesOf, makePdf, widthOf } from '../web/src/lib/pdf.js';
import { scriptPdf } from '../web/src/lib/scriptPdf.js';
import { fromBreakdownScenes } from '../web/src/lib/screenplay.js';
import { fill, FOLDERS, pack, safeName } from '../native/src/lib/binder.js';
import { visionPaper } from '../native/src/lib/binderPapers.js';
import { pageHtml } from '../native/src/lib/paperHtml.js';
import { paperPdf } from '../native/src/lib/pdfPaper.js';
import { openScreens } from '../native/src/lib/screens.js';

let w, S; const on = async (m, enabled = true) => assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled }, S.dana)).status, 200, m); const at = () => `/api/projects/${S.project}/binder`; const read = async (who = S.joey) => w.call('GET', at(), undefined, who);
before(async () => { w = await startWorker('binder'); S = await seedProduction(w, { modules: ['cast'] }); });
after(async () => { await w?.dispose(); });

const pdfjs = await import(createRequire(new URL('../native/package.json', import.meta.url)).resolve('pdfjs-dist/legacy/build/pdf.mjs'));
async function words(bytes) {
  const doc = await pdfjs.getDocument({ data: bytes.slice(), verbosity: 0, useSystemFonts: false }).promise; const pages = [];
  for (let i = 1; i <= doc.numPages; i += 1) pages.push((await (await doc.getPage(i)).getTextContent()).items.map((x) => x.str).join(' ').replace(/\s+/g, ' ')); return pages;
}

test('it has its own switch, off, and only producers get the screen', async () => {
  const m = (await w.call('GET', `/api/projects/${S.project}`, undefined, S.joey)).data.modules.find((x) => x.id === 'binder'); assert.deepEqual([m.on, m.label], [false, 'Production binder']); assert.equal((await read()).data.code, 'module_off');
  const mods = [{ id: 'binder', on: true }]; assert.ok(openScreens(mods, true).includes('binder')); assert.ok(!openScreens(mods, false).includes('binder')); assert.ok(!openScreens([], true).includes('binder'));
  await on('binder'); assert.equal((await read()).status, 200); const ed = await w.emailSignIn('ed@example.com', 'Ed Ito'); await w.call('POST', `/api/studios/${S.studio}/team`, { email: 'ed@example.com', role: 'editor' }, S.joey);
  assert.deepEqual([(await read(ed)).status, (await read(S.avaTok)).status, (await read(null)).status], [403, 404, 401]); assert.deepEqual(FOLDERS.map((f) => f.id), FOLDER_IDS);
});
test('it counts what each folder would hold, and only for modules that are on', async () => {
  const has = (await read()).data.has; assert.ok(has.people >= 2); assert.ok(has.signed >= 1); assert.ok(!('beats' in has)); assert.ok(!('expenses' in has));
  const all = ['story_dept', 'story_plan', 'story_board', 'vision_book', 'editor', 'script', 'shots', 'cot', 'biz_setup', 'dates_board', 'calls', 'cs_report', 'rates', 'timecards', 'expenses', 'budget_report']; for (const m of all) await on(m);
  await w.call('POST', `/api/projects/${S.project}/cot/items`, { title: 'Diner release', category: 'location', status: 'signed' }, S.joey); const full = (await read()).data.has;
  for (const k of ['ideas', 'beats', 'plans', 'characters', 'looks', 'refs', 'statements', 'scripts', 'scenes', 'setups', 'people', 'signed', 'rights', 'business', 'dates', 'sheets', 'reports', 'rates', 'timecards', 'expenses', 'budget']) assert.equal(typeof full[k], 'number', k);
  assert.equal(full.rights, 1); for (const f of FOLDERS) assert.equal(typeof f.what(full, { footage: [] }), 'string');
});
test('where the footage is: saved, tidied, and a second person\'s change isn\'t written over', async () => {
  const send = (footage, baseVersion) => w.call('PUT', `${at()}/footage`, { footage, baseVersion }, S.joey); const a = await send([{ id: 'a', what: ' Day 1 ', where: 'Blue  drive', note: 'Copied\ntwice ' }, { id: 'b', what: ' ' }], 0);
  assert.deepEqual([a.status, a.data.version, a.data.footage], [200, 1, [{ id: 'a', what: 'Day 1', where: 'Blue drive', note: 'Copied\ntwice' }]]); const late = await send([], 0); assert.deepEqual([late.status, late.data.code, late.data.footage.length], [409, 'conflict', 1]);
  assert.equal((await send([], 1)).data.footage.length, 0); assert.equal((await send([{ id: 'a', what: 'Day 1', where: 'Blue drive' }], 2)).data.version, 3); assert.equal(cleanFootage('x').length, 0); assert.deepEqual(cleanFolders(['money', 'story', 'nope']), ['story', 'money']);
});
test('taking one is on the record, with who and when', async () => {
  assert.equal((await w.call('POST', `${at()}/taken`, { folders: ['nope'] }, S.joey)).status, 400); assert.equal((await read()).data.taken, null); const r = await w.call('POST', `${at()}/taken`, { folders: ['legal', 'story'] }, S.joey);
  assert.equal(r.status, 200); assert.ok(r.data.taken.at && r.data.taken.by); assert.equal(r.data.version, 3, 'the footage list is untouched'); const log = (await w.call('GET', `/api/projects/${S.project}/activity`, undefined, S.joey)).data.activity; assert.ok(log.some((x) => x.action === 'binder_taken')); assert.ok(log.some((x) => x.action === 'footage_list_saved'));
});
test('the whole binder, packed from the real answers: every paper opens, and nothing is quietly missing', async () => {
  const p = (await w.call('GET', `/api/projects/${S.project}`, undefined, S.joey)).data; const fail = (r) => { if (r.status !== 200) throw Object.assign(new Error(r.data?.error ?? 'no'), { status: r.status, data: r.data }); return r; };
  const minor = await w.call('POST', `/api/projects/${S.project}/people`, { kind: 'actor', name: 'Kit Small', email: 'kit@example.com', phone: '+12125550188', role: 'BOY', roleType: 'Supporting' }, S.joey); assert.equal(minor.status, 200, JSON.stringify(minor.data)); await w.db.prepare("update people set is_minor = 1, phone = '+12125550188', guardian_name = 'Pat Small' where name = 'Kit Small'").run();
  const api = { get: async (x) => fail(await w.call('GET', x, undefined, S.joey)).data, getFile: async (x) => { const r = await w.call('GET', x, undefined, S.joey); fail(r); return { text: r.data.raw }; }, getBytes: async (x) => new Uint8Array(readFileSync(new URL(`../web/public${x}`, import.meta.url))) };
  const steps = []; const b = await fill({ project: p.project, studio: p.studio, modules: p.modules, today: '2027-01-02', footage: [{ id: 'a', what: 'Day 1', where: 'Blue drive', note: '' }], pick: FOLDER_IDS, api, step: (s) => steps.push(s.id) });
  assert.deepEqual(b.left, []); assert.deepEqual(steps, [...FOLDER_IDS, '']); const zip = unzipSync(await pack(b, new Date(2027, 0, 2))); const root = `${b.name}/`; assert.ok(Object.keys(zip).every((k) => k.startsWith(root))); const file = (x) => { assert.ok(zip[root + x], `${x} in ${Object.keys(zip).join('\n')}`); return zip[root + x]; };
  const start = (await words(file('START HERE.pdf'))).join(' '); assert.match(start, /02_LEGAL_&_CLEARANCES/); for (const [k, v] of Object.entries(zip)) if (k.endsWith('.pdf')) { assert.equal(strFromU8(v.slice(0, 5)), '%PDF-', k); assert.ok((await words(v)).length >= 1, k); }
  const list = (await words(file('03_PRODUCTION_&_LOGISTICS/Cast and crew list.pdf'))).join(' '); assert.match(list, /Kit Small/); for (const no of ['kit@example.com', '5550188']) for (const [k, v] of Object.entries(zip)) if (!k.includes('bill-of-rights') && !k.includes('sweat-equity')) assert.ok(!(k.endsWith('.pdf') ? (await words(v)).join(' ') : strFromU8(v)).includes(no), `${no} is in ${k}`);
  assert.match((await words(file('02_LEGAL_&_CLEARANCES/Signed/Kit Small/Deal memo and signatures.pdf'))).join(' '), /Guardian: Pat Small/); assert.match((await words(file('06_ARCHIVAL_&_ASSETS/Where the footage is.pdf'))).join(' '), /Day 1 Blue drive/);
  const own = Object.keys(zip).find((k) => k.includes('/Signed/') && k.endsWith('04-08.pdf')); assert.deepEqual(Buffer.from(zip[own]), readFileSync(new URL(`../web/public/agreements/${own.split('/').pop()}`, import.meta.url)), 'the approved agreement, byte for byte'); assert.ok(Object.keys(zip).some((k) => k.endsWith(`02_LEGAL_&_CLEARANCES/Templates/${own.split('/').pop()}`)), 'and a blank one of each');
});
const base = { project: { id: 'p', title: 'A/B: "Test"', dates: {} }, studio: { name: 'S' }, today: '2027-01-02' }; const mods = (...ids) => ids.map((id) => ({ id, on: true }));
test('only the folders and modules asked for are read, and what couldn\'t be read is named', async () => {
  const asked = []; const api = { get: async (x) => { asked.push(x); throw Object.assign(new Error('No connection.'), { status: 0 }); }, getFile: async () => { throw new Error('No'); }, getBytes: async () => { throw new Error('No'); } };
  const b = await fill({ ...base, modules: mods('timecards'), pick: ['money', 'story'], api }); assert.deepEqual(asked, ['/api/projects/p/timecards']); assert.deepEqual(b.left, [{ what: 'Timecards', why: 'No connection.', status: 0 }]); assert.deepEqual(b.folders.map((f) => f.id), ['story', 'money']);
  assert.match((await words(b.start.data)).join(' '), /Not in this binder.*Timecards.*No connection/); assert.equal(b.name, 'A B Test - production binder 2027-01-02');
  await assert.rejects(fill({ ...base, modules: mods('timecards'), pick: ['money'], api: { ...api, get: async () => { throw Object.assign(new Error('Sign in'), { status: 401 }); } } }), /Sign in/); const off = await fill({ ...base, modules: mods('timecards'), pick: ['money'], api: { ...api, get: async () => { throw Object.assign(new Error('off'), { status: 403, data: { code: 'module_off' } }); } } }); assert.deepEqual(off.left, []);
  const page = await fill({ ...base, modules: mods('cast'), pick: ['legal'], api: { ...api, get: async (x) => (x.endsWith('/people') ? { people: [{ id: '1', name: 'Al' }] } : { person: { id: '1', name: 'Al', kind: 'crew', status: 'Signed', deal: {}, profile: {}, role: 'Gaffer' }, signatures: [], document: { title: 'T', file: '/agreements/x.pdf', sha256: 'abc' } }), getBytes: async () => new TextEncoder().encode('<!doctype html>') } });
  assert.equal(page.left.length, 1, 'a web page isn\'t an agreement'); assert.ok(!page.folders[0].files.some((f) => f.path.endsWith('x.pdf')));
});
test('names are safe for any computer, and two people with one name don\'t share a folder', async () => {
  assert.deepEqual([safeName('a/b\\c:d*?"<>|e'), safeName('..hidden. '), safeName('CON'), safeName('   ', 'X'), safeName('José Ñ')], ['a b c d e', 'hidden', 'Untitled', 'X', 'José Ñ']);
  const person = (id) => ({ id, name: 'Sam Lee', kind: 'crew', status: 'Signed', deal: {}, profile: {}, role: 'Grip' }); const api = { get: async (x) => (x.endsWith('/people') ? { people: [person('1'), person('2')] } : { person: person(x.slice(-1)), signatures: [], document: { title: 'T', file: '/agreements/x.pdf', sha256: 'abc' } }), getBytes: async () => new TextEncoder().encode('%PDF-1.4') };
  const b = await fill({ ...base, modules: mods('cast'), pick: ['legal'], api }); assert.deepEqual([...new Set(b.folders[0].files.filter((f) => f.path.startsWith('Signed/')).map((f) => f.path.split('/')[1]))], ['Sam Lee', 'Sam Lee (2)']);
});
test('a PDF wraps, breaks onto a new page, and says which letters it can\'t show', async () => {
  const long = 'word '.repeat(4000); const p = paperPdf('Long', [{ kind: 'text', title: 'One', text: long }, { kind: 'table', title: 'Two', head: ['A', 'B'], widths: [60, 0], rows: [{ cells: ['x', long] }] }]); const got = await words(p.bytes); assert.equal(got.length, p.pages); assert.ok(p.pages > 5); assert.equal(got.join(' ').match(/word/g).length, 8000);
  for (const t of linesOf(long, 200, 'regular', 10)) assert.ok(widthOf(t, 'regular', 10) <= 200.01); assert.deepEqual(paperPdf('x', [{ kind: 'text', text: 'Zoë’s café – “yes” €5' }]).missed, []); assert.ok(paperPdf('x', [{ kind: 'text', text: '東京 Łódź' }]).missed.includes('東'));
  assert.match((await words(paperPdf('x', [{ kind: 'text', text: 'Zoë’s café (a\\b)' }]).bytes))[0], /Zoë’s café \(a\\b\)/); const d = makePdf({ title: 'é 東' }); d.page(); assert.equal((await words(d.save())).length, 1);
});
test('the script\'s PDF has its title page, scene numbers and dialogue', async () => {
  const doc = fromBreakdownScenes([{ heading: 'INT. DINER - NIGHT', body: 'Rain.\n\nRHEA\n(low)\nMore coffee?' }]); const p = scriptPdf(doc, { title: 'Static' }); const t = (await words(p.bytes)).join(' '); assert.match(t, /INT\. DINER - NIGHT/); assert.match(t, /RHEA/); assert.match(t, /More coffee\?/); assert.equal((await words(p.bytes)).length, p.pages + (doc.titlePage?.title ? 1 : 0));
});
test('the vision book holds its palettes and pictures, and still opens when a picture couldn\'t be read', async () => {
  const book = { feel: 'Cold', statement: 'Why', looks: [{ id: 'l', name: 'Night', feel: '', colors: ['#112233', '#abcdef'], light: 'Neon', camera: '', pics: ['r1'] }], refs: [{ id: 'r1', note: 'Alley', from: '', w: 4, h: 3, colors: [] }, { id: 'r2', url: 'https://example.com', note: 'Look here' }], scenes: {} };
  const blocks = visionPaper(base, book, [], new Map()); assert.match((await words(paperPdf('v', blocks).bytes)).join(' '), /Night.*Neon.*#112233.*Alley.*example\.com/); assert.match(pageHtml('v', blocks), /background:#112233/);
});
test('it does no harm before its table is there', async () => {
  const old = await startWorker('binder-old'); const O = await seedProduction(old, { modules: ['cast'] }); await old.db.prepare("delete from app_modules where id = 'binder'").run(); await old.db.prepare('drop table binders').run();
  assert.equal((await old.call('GET', `/api/projects/${O.project}`, undefined, O.joey)).status, 200); assert.equal((await old.call('GET', `/api/projects/${O.project}/binder`, undefined, O.joey)).data.code, 'module_off'); await old.dispose();
});
