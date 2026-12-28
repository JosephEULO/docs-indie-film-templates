// The archive copy of a finished film (Dec 28, 2026): what goes in, what never does, who can open it, and that it outlives the project.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import * as A from '../web/src/lib/archive.js';
import { sentence } from '../web/src/lib/activity.js';
import { say } from '../native/src/lib/home.js';
import { packCopy } from '../native/src/lib/archive.js';
import { unzipSync, strFromU8 } from 'fflate';

const DOC = { titlePage: { title: 'Static Bloom', credit: 'Written by', author: 'Sam Rivera\nsam@example.com', source: '', draftDate: 'Final draft\n(555) 010-0199', contact: 'Sam Rivera\n12 Orchard Street\nNewark, NJ 07102' }, elements: [{ id: 'g', type: 'general', text: 'Call Sam at 555-010-0199' }, { id: 'a', type: 'scene', text: 'INT. ROOF - NIGHT', sceneNumber: '1', revision: 'Blue', beat: 'b1' }, { id: 'b', type: 'action', text: 'Rhea dials 555-0100 and waits.', revision: 'Blue' }] };

test('the script is kept without anybody\'s details, and the rest of the rules hold', () => {
  const d = A.cleanScript(DOC); assert.deepEqual(d.titlePage, { title: 'Static Bloom', credit: 'Written by', author: 'Sam Rivera', source: '', draftDate: 'Final draft', contact: '' });
  assert.deepEqual(d.elements, [{ id: 'g', type: 'general', text: 'Call Sam at' }, { id: 'a', type: 'scene', text: 'INT. ROOF - NIGHT', sceneNumber: '1' }, { id: 'b', type: 'action', text: 'Rhea dials 555-0100 and waits.' }]);
  assert.equal(A.scrub('Tel: +1 (212) 555-0100'), ''); assert.equal(A.scrub('Based on the novel by Ana Ruiz, 1998'), 'Based on the novel by Ana Ruiz, 1998'); assert.equal(A.scrub('Lantern Street Films\n4 Elm Ave.\nDraft of March 3, 2027'), 'Lantern Street Films\nDraft of March 3, 2027');
  assert.deepEqual(A.newer({ film: 'a', script: 's', scriptAt: '1' }, { film: 'b', script: 's', scriptAt: '2' }), ['film', 'script']); assert.equal(A.listOf(['film', 'script', 'poster']), 'the finished film, the final script and the poster'); assert.deepEqual(A.gaps({ film: {}, credits: [] }), ['script', 'poster', 'credits']);
  const c = (title, year, keptAt = '2026-12-28') => ({ title, year, keptAt }); assert.deepEqual(A.shelf([c('B', '2025'), c('A', ''), c('A', '2025')]).map((y) => [y.year, y.films.map((f) => f.title)]), [['2026', ['A']], ['2025', ['A', 'B']]]);
  assert.equal(A.lineOf({ year: '2026', type: 'Short', minutes: '12' }), '2026, Short, 12 minutes');
});

const film = async (w, project, tok, name = 'Static Bloom.mp4', byte = 7) => {
  const at = `/api/projects/${project}/send/files`; const f = await w.call('POST', at, { name, size: 3000, kind: 'film', facts: { secs: 700, fps: 24, w: 1920, h: 1080, codec: 'avc1', audio: 2 }, print: 'x', upload: true }, tok); assert.equal(f.status, 200, JSON.stringify(f.data)); const id = f.data.file.id;
  const p = await w.mf.dispatchFetch(`http://localhost${at}/${id}/parts/1`, { method: 'PUT', headers: { Authorization: `Bearer ${tok}`, 'Content-Length': '3000' }, body: new Uint8Array(3000).fill(byte) }); assert.equal(p.status, 200); assert.equal((await w.call('POST', `${at}/${id}/done`, {}, tok)).status, 200); return id;
};
const on = async (w, S, m) => assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled: true }, S.dana)).status, 200, m);
const stored = async (w) => (await (await w.mf.getR2Bucket('FILMS')).list()).objects.length;

test('a producer keeps a copy, and it holds the film, the script, the poster and signed names only', async () => {
  const w = await startWorker('archive', { films: true }); try {
    const S = await seedProduction(w, { modules: ['cast', 'editor', 'my_dashboard'] }); const at = `/api/projects/${S.project}/archive`; assert.equal((await w.call('GET', at, undefined, S.joey)).data.code, 'module_off'); for (const m of ['archive', 'send_out', 'marketing']) await on(w, S, m);
    assert.equal((await w.call('POST', at, {}, S.joey)).data.code, 'nothing_yet'); assert.equal((await w.call('GET', at, undefined, S.avaTok)).status, 404, 'the cast don\'t open it');
    const e = await w.call('POST', `/api/projects/${S.project}/editor`, { title: 'Static Bloom', content: DOC }, S.joey); assert.equal(e.status, 200, JSON.stringify(e.data));
    const tiny = `/9j/${'A'.repeat(200)}`; const pic = await w.call('POST', `/api/projects/${S.project}/marketing/pictures`, { small: tiny, large: `${tiny}BBBB` }, S.joey); assert.equal(pic.status, 200, JSON.stringify(pic.data));
    const kit = await w.call('GET', `/api/projects/${S.project}/marketing`, undefined, S.joey); const k = await w.call('PUT', `/api/projects/${S.project}/marketing`, { ...kit.data.kit, version: kit.data.kit.version, year: '2027', minutes: '12', logline: 'A woman counts the lights.', pics: [{ id: pic.data.id, kind: 'poster', caption: '', by: '', who: [], w: 2, h: 3, colors: [] }] }, S.joey); assert.equal(k.status, 200, JSON.stringify(k.data));
    const f1 = await film(w, S.project, S.joey); const home = (await w.call('GET', '/api/me/home', undefined, S.joey)).data.needs.find((n) => n.kind === 'archive'); assert.equal(say(home).ask, 'Keep an archive copy of the film');
    const eddie = await w.emailSignIn('eddie@example.com', 'Eddie'); await w.call('POST', `/api/studios/${S.studio}/team`, { email: 'eddie@example.com', role: 'editor' }, S.joey); const seen = await w.call('GET', at, undefined, eddie); assert.equal(seen.status, 200, JSON.stringify(seen.data)); assert.deepEqual([seen.data.copy, seen.data.canKeep, seen.data.next.film.id, seen.data.next.script.title], [null, false, f1, 'Static Bloom']); assert.equal((await w.call('POST', at, {}, eddie)).status, 403);
    const r = await w.call('POST', at, {}, S.joey); assert.equal(r.status, 200, JSON.stringify(r.data)); const c = r.data.copy; assert.deepEqual([c.title, c.year, c.minutes, c.film.name, c.script.title, c.live, r.data.newer], ['Static Bloom', '2027', '12', 'Static Bloom.mp4', 'Static Bloom', true, []]); assert.match(c.poster, /^data:image\/jpeg/); assert.ok(c.credits.some((j) => j.job === 'starring')); assert.deepEqual(A.gaps(c), []);
    const open = (await w.call('GET', `/api/archive/${c.id}`, undefined, eddie)).data; const whole = JSON.stringify(open); assert.equal(open.script.elements.length, 3); assert.ok(open.poster.endsWith('BBBB')); for (const no of ['@example.com', '0199', 'Orchard', '07102', 'Kings', '500']) assert.ok(!whole.includes(no), no);
    assert.equal((await w.call('GET', `/api/archive/${c.id}`, undefined, S.avaTok)).status, 404); assert.ok(!(await w.call('GET', '/api/me/home', undefined, S.joey)).data.needs.some((n) => n.kind === 'archive'));
    const z = unzipSync(await packCopy(open)); const names = Object.keys(z).map((n) => n.split('/').slice(1).join('/')).sort(); assert.deepEqual(names, ['About this film.txt', 'Poster/Static Bloom, poster.jpg', 'Script/Static Bloom.fdx', 'Script/Static Bloom.fountain', 'Script/Static Bloom.pdf']); assert.match(strFromU8(z[Object.keys(z).find((n) => n.endsWith('.txt'))]), /starring: |Starring: /);
    // The film plays from a link that runs out, and it stays when the project lets go of its file.
    const { url } = (await w.call('POST', `/api/archive/${c.id}/watch`, {}, eddie)).data; const play = await w.mf.dispatchFetch(`http://localhost${url}`, { headers: { Range: 'bytes=0-9' } }); assert.equal(play.status, 206); assert.deepEqual([...new Uint8Array(await play.arrayBuffer())], Array(10).fill(7)); assert.equal((await w.mf.dispatchFetch(`http://localhost${url}x`)).status, 404);
    assert.equal((await w.call('DELETE', `/api/projects/${S.project}/send/files/${f1}`, undefined, S.joey)).status, 200); assert.equal(await stored(w), 1); assert.equal((await w.mf.dispatchFetch(`http://localhost${url}`)).status, 200);
    // A newer cut and a changed credit are noticed. Bringing it up to date replaces the old film, which nothing needs any more.
    const f2 = await film(w, S.project, S.joey, 'Static Bloom 2.mp4', 8); assert.equal(await stored(w), 2); const again = (await w.call('GET', at, undefined, S.joey)).data; assert.deepEqual([again.newer, again.next.film.id], [['film'], f2]); const r2 = await w.call('POST', at, {}, S.joey); assert.deepEqual([r2.data.copy.id, r2.data.copy.film.name, r2.data.newer], [c.id, 'Static Bloom 2.mp4', []]); assert.equal(await stored(w), 1);
    assert.equal((await w.call('GET', `/api/studios/${S.studio}/archive`, undefined, eddie)).data.copies.length, 1); assert.equal((await w.call('GET', '/api/admin/archive', undefined, S.joey)).status, 403); assert.equal((await w.call('GET', '/api/admin/archive', undefined, S.dana)).data.copies[0].by, r2.data.copy.by);
    // Only a Super Admin takes one off, and says why.
    assert.equal((await w.call('DELETE', `/api/admin/archive/${c.id}`, { why: 'x' }, S.joey)).status, 403); assert.equal((await w.call('DELETE', `/api/admin/archive/${c.id}`, {}, S.dana)).data.code, 'say_why'); assert.equal((await w.call('DELETE', `/api/admin/archive/${c.id}`, { why: 'The writer asked.' }, S.dana)).status, 200); assert.equal((await w.call('GET', at, undefined, S.joey)).data.copy, null); assert.equal(await stored(w), 1, 'the project still has its film');
    const log = (await w.db.prepare('select action, detail from activity_log where action like \'%archive%\' order by id').all()).results; assert.deepEqual(log.map((l) => l.action), ['archive_kept', 'archive_kept', 'archive_removed']); assert.equal(sentence({ action: 'archive_removed', detail: JSON.parse(log[2].detail), actor_id: 'x', actor_name: 'Dana' }), 'Dana took the archive copy of Static Bloom out of the history. Why: The writer asked.');
  } finally { await w.dispose(); }
});

test('deleting an account keeps finished films first, and nothing of an unfinished project', async () => {
  const w = await startWorker('archive2', { films: true }); try {
    const S = await seedProduction(w, { modules: ['account_delete', 'send_out'] }); const kira = await w.community('tok-member-kira-000000000000'); const made = (await w.call('POST', '/api/studios', { name: 'Kira Films' }, kira)).data.id;
    const project = async (title) => (await w.call('POST', `/api/studios/${made}/projects`, { title, type: 'Short', phases: [1], modules: {}, settings: { signing: 'in_app' }, dates: { release: '2026-06-01' } }, kira)).data.id; const done = await project('Low Tide'); await project('Half a Film'); await film(w, done, kira);
    const kept = async () => (await w.call('GET', '/api/me/deletion', undefined, kira)).data.kept.map((k) => k.what).join(' '); assert.ok(!(await kept()).includes('archive copy')); await on(w, S, 'archive'); assert.match(await kept(), /archive copy of each finished film/);
    assert.equal((await w.call('POST', '/api/me/deletion', { confirm: true }, kira)).status, 200); const id = (await w.call('GET', '/api/admin/deletions', undefined, S.dana)).data.waiting[0].id; await w.db.prepare('update account_deletions set finish_by = \'2026-01-01T00:00:00.000Z\' where id = ?1').bind(id).run(); assert.equal((await w.call('POST', `/api/admin/deletions/${id}/approve`, { confirm: true }, S.dana)).data.status, 'done');
    assert.equal((await w.db.prepare('select count(*) as n from projects where studio_id = ?1').bind(made).first()).n, 0); const { copies } = (await w.call('GET', '/api/admin/archive', undefined, S.dana)).data; assert.deepEqual(copies.map((c) => [c.title, c.year, c.studio.name, c.how, c.by, c.live]), [['Low Tide', '2026', 'Kira Films', 'deletion', '', false]]); assert.equal(await stored(w), 1);
    const { url } = (await w.call('POST', `/api/archive/${copies[0].id}/watch`, {}, S.dana)).data; assert.equal((await w.mf.dispatchFetch(`http://localhost${url}`)).status, 200); assert.equal((await w.call('GET', `/api/archive/${copies[0].id}`, undefined, S.joey)).status, 404);
    await w.call('DELETE', `/api/admin/archive/${copies[0].id}`, { why: 'Asked for in writing.' }, S.dana); assert.equal(await stored(w), 0, 'nothing else needed the film');
  } finally { await w.dispose(); }
});
