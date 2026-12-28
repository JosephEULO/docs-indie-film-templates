// Uploading the finished film and sending it out (Dec 28, 2026): the file rules, uploads in pieces, connecting an account, and a film on its
// way to YouTube and Vimeo, both answered by stand-ins here. Nothing here talks to either of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import * as S from '../web/src/lib/sendOut.js';
import { tell } from '../web/src/lib/activity.js';
import { sendPaper } from '../native/src/lib/binderPapers.js';
import { aboutOf, titleOf } from '../native/src/lib/datesBoard.js';
import { factsWord, fileTag, makeSendOut } from '../native/src/lib/sendOut.js';

const facts = { secs: 700, fps: 24, w: 1920, h: 1080, codec: 'avc1', audio: 2, hz: 48000 }; const small = { name: 'Static Bloom.mp4', size: 40 * S.MB, kind: 'film', facts, print: 'ab12' };

test('a file is checked against each place, and the best one is picked', () => {
  const f = S.cleanFile(small); assert.equal(f.size, 40 * S.MB); assert.equal(S.partsOf(f.size), 2); assert.equal(S.partSize(f.size, 2), 8 * S.MB); assert.equal(S.isSmall(f), true);
  assert.throws(() => S.cleanFile({ name: 'cut.txt', size: 5 }), /isn't a film file/); assert.throws(() => S.cleanFile({ name: 'a.mp4', size: 0 }), /empty/);
  assert.deepEqual(S.fits('youtube', f), []); assert.equal(S.fits('netflix', f)[0][1], 'bad'); assert.match(S.fits('youtube', { ...f, facts: { ...facts, fps: 30 } }, { fps: '24' })[0][0], /shot at 24/);
  assert.match(S.fits('vimeo', { ...f, facts: { ...facts, audio: 0 } })[0][0], /no sound/);
  const master = { id: 'm', kind: 'film', state: 'drive', facts: { ...facts, codec: 'apch' } }; const web = { id: 's', kind: 'film', state: 'here', facts }; assert.equal(S.fileFor('youtube', [master, web]).id, 's'); assert.equal(S.fileFor('netflix', [master, web]).id, 'm');
  assert.match(S.beforePublic([{ name: 'Garden State', offline: true }]), /won't take a film that's already online/); assert.equal(S.beforePublic([]), '');
  assert.throws(() => S.cleanSends({ sends: 'no' })); assert.equal(S.cleanSends({ sends: [{ id: 'youtube', state: 'up' }, { id: 'nowhere' }, { id: 'youtube' }] }).sends.length, 1);
});

/** YouTube and Vimeo as far as this app can tell. */
function stand() {
  const st = { yt: null, vm: null, down: 0, shut: false, calls: [] }; const J = (b, status = 200, headers = {}) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json', ...headers } });
  const outbound = async (req) => {
    const u = new URL(req.url); if (u.host === 'community.test') return undefined; st.calls.push(`${req.method} ${u.host}${u.pathname}`);
    if (u.host === 'oauth2.googleapis.com' && u.pathname === '/token') { const f = new URLSearchParams(await req.text()); if (st.shut) return J({ error: 'invalid_grant' }, 400); return f.get('grant_type') === 'refresh_token' ? J({ access_token: 'yt-hour' }) : J({ access_token: 'yt-hour', refresh_token: 'yt-keep', scope: 'https://www.googleapis.com/auth/youtube.upload' }); }
    if (u.host === 'oauth2.googleapis.com') return J({});
    if (u.host === 'www.googleapis.com') { st.yt = { ask: await req.json(), auth: req.headers.get('authorization'), size: Number(req.headers.get('x-upload-content-length')), got: 0 }; return new Response('', { status: 200, headers: { Location: 'https://www.googleapis.com/upload/yt-here' } }); }
    return undefined;
  };
  return { st, outbound: async (req) => {
    const u = new URL(req.url);
    if (u.pathname === '/upload/yt-here') {
      st.calls.push(`PUT piece ${req.headers.get('content-range')}`); if (st.down > 0) { st.down -= 1; await req.arrayBuffer(); return new Response('later', { status: 503 }); } const more = () => new Response(null, { status: 308, headers: st.yt.got ? { Range: `bytes=0-${st.yt.got - 1}` } : {} });
      const m = /bytes (\d+)-(\d+)\/(\d+)/.exec(req.headers.get('content-range')); if (!m) return more(); const b = await req.arrayBuffer(); assert.equal(Number(m[1]), st.yt.got); assert.equal(b.byteLength, Number(m[2]) - Number(m[1]) + 1); st.yt.got += b.byteLength;
      return st.yt.got === st.yt.size ? J2({ id: 'abcDEF12345', snippet: { channelTitle: 'Lantern Street' } }) : more();
    }
    if (u.host === 'api.vimeo.com') { st.calls.push(`${req.method} vimeo ${u.pathname}`); if (u.pathname === '/oauth/access_token') return J2({ access_token: 'vm-keep', scope: 'public private upload edit', user: { name: 'Lantern Street Films' } }); if (u.pathname === '/tokens') return new Response(null, { status: 204 }); st.vm = { ask: await req.json(), got: 0 }; return J2({ link: 'https://vimeo.com/900000001', upload: { approach: 'tus', upload_link: 'https://us-files.tus.vimeo.com/files/here' } }, 201); }
    if (u.host === 'us-files.tus.vimeo.com') { if (req.method === 'HEAD') return new Response(null, { headers: { 'Upload-Offset': String(st.vm.got) } }); assert.equal(Number(req.headers.get('upload-offset')), st.vm.got); st.vm.got += (await req.arrayBuffer()).byteLength; return new Response(null, { status: 204, headers: { 'Upload-Offset': String(st.vm.got) } }); }
    return outbound(req);
  } };
}
const J2 = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });

async function connect(w, tok, service) {
  const s = await w.call('POST', `/api/me/channels/${service}/start`, {}, tok); assert.equal(s.status, 200, JSON.stringify(s.data)); const state = new URL(s.data.url).searchParams.get('state');
  const r = await w.mf.dispatchFetch(`http://localhost/api/channels/return/${service}?code=yes&state=${encodeURIComponent(state)}`, {}); const html = await r.text(); return { url: s.data.url, state, html, code: /(\d{6})<\/p>/.exec(html)?.[1] };
}
const piece = (w, S0, id, n, size, tok) => w.mf.dispatchFetch(`http://localhost/api/projects/${S0.project}/send/files/${id}/parts/${n}`, { method: 'PUT', headers: { Authorization: `Bearer ${tok}`, 'Content-Length': String(size) }, body: new Uint8Array(size).fill(n) });

test('the film goes up in pieces, plays from a link that runs out, and goes to YouTube and Vimeo', async () => {
  const { st, outbound } = stand(); const w = await startWorker('sendout', { outbound, films: true, bindings: { YOUTUBE_CLIENT_ID: 'fake-yt', YOUTUBE_CLIENT_SECRET: 'fake', VIMEO_CLIENT_ID: 'fake-vm', VIMEO_CLIENT_SECRET: 'fake' } });
  try {
    const P = await seedProduction(w, { modules: ['cast', 'distribution'] }); const at = `/api/projects/${P.project}/send`; assert.equal((await w.call('GET', at, undefined, P.joey)).status, 403);
    await w.call('PUT', '/api/admin/modules/send_out', { enabled: true }, P.dana); const eddie = await w.emailSignIn('eddie@example.com', 'Eddie'); await w.call('POST', `/api/studios/${P.studio}/team`, { email: 'eddie@example.com', role: 'editor' }, P.joey);
    assert.equal((await w.call('GET', at, undefined, P.avaTok)).status, 404); const first = await w.call('GET', at, undefined, eddie); assert.equal(first.status, 200, JSON.stringify(first.data)); assert.equal(first.data.store, true); assert.deepEqual(first.data.ready, { youtube: true, vimeo: true });

    // an editor uploads it in two pieces, with a slip in between
    assert.equal((await w.call('POST', `${at}/files`, { ...small, size: 16e9, upload: true }, eddie)).status, 413); const made = await w.call('POST', `${at}/files`, { ...small, upload: true }, eddie); assert.equal(made.status, 200, JSON.stringify(made.data)); const id = made.data.file.id; assert.equal(made.data.file.state, 'loading');
    assert.equal((await piece(w, P, id, 1, 5, eddie)).status, 400); assert.equal((await piece(w, P, id, 1, 32 * S.MB, eddie)).status, 200); assert.equal((await w.call('POST', `${at}/files/${id}/done`, {}, eddie)).status, 409); assert.deepEqual((await w.call('GET', `${at}/files/${id}/parts`, undefined, eddie)).data.have, [1]);
    assert.equal((await piece(w, P, id, 3, 5, eddie)).status, 400); assert.equal((await piece(w, P, id, 2, 8 * S.MB, eddie)).status, 200); const done = await w.call('POST', `${at}/files/${id}/done`, {}, eddie); assert.equal(done.data.file?.state, 'here', JSON.stringify(done.data));
    const dist = await w.call('GET', `/api/projects/${P.project}/distribution`, undefined, P.joey); assert.equal(dist.data.found.files.small, true); assert.equal(dist.data.found.files.master, false);

    // watching it
    const see = await w.call('POST', `${at}/files/${id}/watch`, {}, eddie); const some = await w.mf.dispatchFetch(`http://localhost${see.data.url}`, { headers: { Range: `bytes=${32 * S.MB - 1}-${32 * S.MB}` } }); assert.equal(some.status, 206); assert.deepEqual([...new Uint8Array(await some.arrayBuffer())], [1, 2]); assert.equal(some.headers.get('content-type'), 'video/mp4');
    assert.equal((await w.mf.dispatchFetch(`http://localhost${see.data.url}x`, {})).status, 404); const [a, , c] = see.data.url.split('.'); assert.equal((await w.mf.dispatchFetch(`http://localhost${a}.${Date.now() + 9e9}.${c}`, {})).status, 404);

    // connecting: the number on the page has to be typed by the same person
    const c1 = await connect(w, P.joey, 'youtube'); assert.match(c1.url, /accounts\.google\.com/); assert.match(c1.url, /access_type=offline/); assert.ok(c1.code); assert.equal((await w.call('GET', at, undefined, P.joey)).data.channels.length, 0);
    assert.equal((await w.call('POST', '/api/me/channels/youtube/finish', { code: c1.code }, eddie)).status, 409); assert.equal((await w.call('POST', '/api/me/channels/youtube/finish', { code: c1.code === '000000' ? '111111' : '000000' }, P.joey)).status, 400); assert.equal((await w.call('POST', '/api/me/channels/youtube/finish', { code: c1.code }, P.joey)).data.channels[0].service, 'youtube');
    const kept = await w.db.prepare('select sealed from film_channels').first(); assert.ok(!kept.sealed.includes('yt-keep')); const forged = await w.mf.dispatchFetch('http://localhost/api/channels/return/youtube?code=yes&state=a.9999999999999.b', {}); assert.match(await forged.text(), /didn't work/);

    // sending: producers only, everything it needs, and never by accident for everyone
    const go = (more, tok = P.joey, to = 'youtube') => w.call('POST', `${at}/to/${to}`, { file: id, title: 'Static <Bloom>', about: 'A short.', seen: 'link', kids: 'no', ...more }, tok);
    assert.equal((await go({}, eddie)).status, 403); assert.match((await go({ seen: '' })).data.error ?? '', /who can see/); assert.match((await go({ kids: '' })).data.error ?? '', /children/); assert.equal((await go({ seen: 'day', on: '2030-01-01', at: '2020-01-01T00:00:00Z' })).status, 400);
    const sent = await go({ ai: 'yes' }); assert.equal(sent.status, 200, JSON.stringify(sent.data)); assert.equal(st.yt.ask.status.privacyStatus, 'unlisted'); assert.equal(st.yt.ask.status.containsSyntheticMedia, true); assert.equal(st.yt.ask.snippet.title, 'Static Bloom'); assert.equal(st.yt.auth, 'Bearer yt-hour'); assert.equal((await go({})).status, 409);
    assert.equal((await w.call('DELETE', `${at}/files/${id}`, undefined, P.joey)).status, 409); const job = sent.data.job.id; const m1 = await w.call('POST', `${at}/jobs/${job}/move`, {}, eddie); assert.equal(m1.data.job.sent, 32 * S.MB);
    st.down = 1; const slip = await w.call('POST', `${at}/jobs/${job}/move`, {}, P.joey); assert.equal(slip.data.job.state, 'going'); assert.match(slip.data.job.trouble, /try again by itself/);
    await w.db.prepare('update film_jobs set moved_at = \'2020-01-01T00:00:00.000Z\'').run(); await (await w.mf.getWorker()).scheduled({ cron: '*/10 * * * *' }); const all = (await w.call('GET', at, undefined, P.joey)).data; assert.equal(all.jobs[0].state, 'done', JSON.stringify(all.jobs)); assert.equal(all.jobs[0].link, 'https://youtu.be/abcDEF12345'); assert.equal(all.channels[0].name, 'Lantern Street');
    assert.ok(!JSON.stringify(all).includes('yt-here')); const log = (await w.db.prepare("select action from activity_log where action like 'film_%' or action like 'channel_%'").all()).results.map((r) => r.action); for (const x of ['film_file_added', 'film_uploaded', 'film_sent', 'film_arrived', 'channel_connected']) assert.ok(log.includes(x), x);

    // Vimeo, which shares its link at once
    const c2 = await connect(w, P.joey, 'vimeo'); await w.call('POST', '/api/me/channels/vimeo/finish', { code: c2.code }, P.joey); const v = await go({ seen: 'private', kids: '' }, P.joey, 'vimeo'); assert.equal(v.status, 200, JSON.stringify(v.data)); assert.equal(st.vm.ask.privacy.view, 'nobody'); await w.call('POST', `${at}/jobs/${v.data.job.id}/move`, {}, P.joey);
    const stop = await w.call('POST', `${at}/jobs/${v.data.job.id}/stop`, {}, P.joey); assert.equal(stop.data.job.state, 'stopped'); assert.equal((await w.call('POST', `${at}/jobs/${v.data.job.id}/move`, {}, P.joey)).data.job.sent, 32 * S.MB); const v2 = await go({ seen: 'private' }, P.joey, 'vimeo'); for (let i = 0; i < 2; i += 1) await w.call('POST', `${at}/jobs/${v2.data.job.id}/move`, {}, P.joey); assert.equal((await w.call('GET', at, undefined, P.joey)).data.jobs.find((j) => j.id === v2.data.job.id).state, 'done');

    // when YouTube shuts the app out it says so, and disconnecting works with the switch off
    st.shut = true; const no = await go({}); assert.equal(no.status, 502); assert.match(no.data.error ?? '', /Connect it again/); assert.equal((await w.call('GET', at, undefined, P.joey)).data.channels.find((x) => x.service === 'youtube').trouble, true);
    await w.call('PUT', '/api/admin/modules/send_out', { enabled: false }, P.dana); assert.equal((await w.mf.dispatchFetch(`http://localhost${see.data.url}`, {})).status, 404); assert.equal((await w.call('DELETE', '/api/me/channels/youtube', undefined, P.joey)).data.channels.length, 1); await w.call('PUT', '/api/admin/modules/send_out', { enabled: true }, P.dana);
    assert.equal((await w.call('DELETE', `${at}/files/${id}`, undefined, eddie)).status, 403); assert.equal((await w.call('DELETE', `${at}/files/${id}`, undefined, P.joey)).status, 200); assert.deepEqual((await (await w.mf.getR2Bucket('FILMS')).list()).objects, []);
  } finally { await w.dispose(); }
});

test('without a store or a sign-up it still checks files, keeps track and puts days on the board', async () => {
  const w = await startWorker('sendout2'); try {
    const P = await seedProduction(w, { modules: ['cast'] }); for (const m of ['send_out', 'dates_board', 'my_dashboard']) await w.call('PUT', `/api/admin/modules/${m}`, { enabled: true }, P.dana); const at = `/api/projects/${P.project}/send`;
    assert.equal((await w.call('POST', `${at}/files`, { ...small, upload: true }, P.joey)).data.code, 'no_store'); const f = await w.call('POST', `${at}/files`, { ...small, place: 'Drive A' }, P.joey); assert.equal(f.data.file.state, 'drive'); assert.equal((await w.call('PATCH', `${at}/files/${f.data.file.id}`, { place: 'Drive B', kind: 'trailer' }, P.joey)).data.file.place, 'Drive B');
    assert.equal((await w.call('POST', '/api/me/channels/youtube/start', {}, P.joey)).status, 409); const put = await w.call('PUT', at, { version: 0, sends: [{ id: 'filmhub', on: '2030-05-01', who: 'Sam' }] }, P.joey); assert.equal(put.status, 200, JSON.stringify(put.data));
    const board = await w.call('GET', `/api/projects/${P.project}/dates`, undefined, P.joey); const card = board.data.cards.find((d) => d.auto === 'send'); assert.ok(card, JSON.stringify(board.data).slice(0, 400)); assert.equal(card.name, 'Filmhub'); assert.equal((await w.call('GET', '/api/me/home', undefined, P.joey)).status, 200);
    assert.equal((await w.call('DELETE', `${at}/files/${f.data.file.id}`, undefined, P.joey)).status, 200);
  } finally { await w.dispose(); }
});

test('a film goes up three pieces at a time, tries again after a slip, and carries on later from the same file', async () => {
  const size = 5 * S.PART + 10; const sent = []; let slip = 1; const row = (more) => ({ id: 'f1', name: 'cut.mp4', size, print: 'ab', facts, state: 'loading', addedAt: '2026-12-28T00:00:00Z', ...more }); let have = []; let files = []; let lost = false; const held = [];
  const api = { get: async (p) => (p.endsWith('/parts') ? { have } : { out: { ...S.EMPTY, version: 0 }, files, jobs: [], channels: [] }), put: async () => ({}), patch: async () => ({}), del: async () => ({}), post: async (p) => (p.endsWith('/files') ? { file: row({}) } : { file: row({ state: 'here' }) }), hold: (h) => held.push(h), sleep: async () => {},
    putBytes: async (p, piece, { sent: tell }) => { const n = Number(p.split('/').at(-1)); if (lost) throw Object.assign(new Error('Gone.'), { status: 404 }); if (n === 2 && slip) { slip = 0; throw Object.assign(new Error('Dropped.'), { status: 0 }); } tell(piece.size); sent.push([n, piece.size]); } };
  const file = { slice: (a, b) => ({ size: b - a }) }; const got = { file, name: 'cut.mp4', size, facts, print: 'ab' }; const p = makeSendOut('x', api); await p.d.reload(); assert.equal((await p.upload(got)).state, 'here'); assert.deepEqual(sent.map(([n]) => n).sort(), [1, 2, 3, 4, 5, 6]); assert.equal(sent.find(([n]) => n === 6)[1], 10); assert.equal(p.d.get().all.files[0].state, 'here'); assert.equal(p.d.get().ui.up, null); assert.deepEqual(held, [true, false]);
  files = [row({})]; have = [1, 2, 3, 4]; sent.length = 0; const again = makeSendOut('x', api); await again.d.reload(); await again.upload(got); assert.deepEqual(sent.map(([n]) => n).sort(), [5, 6]);
  lost = true; const bad = makeSendOut('x', api); await bad.d.reload(); assert.equal(await bad.upload(got), null); assert.equal(bad.d.get().ui.up.state, 'stuck'); assert.match(bad.d.get().ui.up.say, /same file/);
  assert.match(factsWord(row({}), { length: () => '11 minutes', size: () => '4 GB' }), /1920 x 1080, 24 frames a second, H.264, Stereo/); assert.deepEqual(fileTag(row({ state: 'drive', place: 'Drive A' })), ['On your drive: Drive A', '']);
});
test('what it says in the log, on the dates board and in the binder', () => {
  const said = tell({ action: 'film_arrived', detail: { place: 'YouTube' }, actor_name: null }); assert.equal(`${said.who} ${said.did}`, 'The app finished sending the film to YouTube');
  const card = { auto: 'send', what: '', name: 'Filmhub' }; assert.equal(titleOf(card), 'Send the film to Filmhub'); assert.match(aboutOf(card), /Send it out/);
  const paper = sendPaper({ project: { title: 'Static Bloom' }, studio: { name: 'Lantern' }, today: '2026-12-28' }, { files: [{ name: 'a.mp4', facts, state: 'here' }], jobs: [], out: { sends: S.cleanSends({ sends: [{ id: 'filmhub', on: '2030-05-01', who: 'Priya' }] }).sends } }); assert.match(JSON.stringify(paper), /Priya/); assert.ok(!/undefined/.test(JSON.stringify(paper))); assert.match(JSON.stringify(paper), /In the app/);
});
