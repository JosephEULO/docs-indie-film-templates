// Runs the Worker in a local copy of Cloudflare's runtime (Miniflare) with a local, in-memory D1 database.
// Nothing here touches Cloudflare or any real database. The community site is faked.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { build } from 'esbuild';
import { Miniflare } from 'miniflare';

let mf;
const BASE = 'http://localhost';
const COMMUNITY = {
  'tok-member-joey-000000000000': { id: 'c-joey', display_name: 'Joseph A. Eulo', platform_role: 'member', email: 'joey@example.com' },
  'tok-member-kira-000000000000': { id: 'c-kira', display_name: 'Kira Santos', platform_role: 'member', email: 'kira@example.com' },
  'tok-admin-dana-0000000000000': { id: 'c-dana', display_name: 'Dana Admin', platform_role: 'super_admin', email: 'dana@example.com' },
};

const SIGNED_OUT = []; // community session tokens Studio signed out after reading them

before(async () => {
  mkdirSync('test/.build', { recursive: true });
  await build({ entryPoints: ['worker/src/index.js'], bundle: true, format: 'esm', outfile: 'test/.build/worker.mjs', logLevel: 'silent' });
  mf = new Miniflare({
    modules: true, scriptPath: 'test/.build/worker.mjs', compatibilityDate: '2025-09-01', d1Databases: ['DB'],
    bindings: { AUTH_SECRET: 'test-secret-test-secret-test-secret-123', DEV_SHOW_CODES: '1', APP_URL: 'https://app.test', COMMUNITY_API_URL: 'https://community.test' },
    outboundService: async (req) => {
      const u = new URL(req.url);
      const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
      const who = COMMUNITY[token];
      if (u.host !== 'community.test' || !who) return new Response('{}', { status: 401 });
      if (u.pathname === '/viewer') return Response.json({ profile: { id: who.id, display_name: who.display_name, platform_role: who.platform_role } });
      if (u.pathname === '/account') return Response.json({ userId: who.id, email: who.email });
      if (u.pathname === '/auth/sign-out' && req.method === 'POST') { SIGNED_OUT.push(token); return Response.json({ ok: true }); }
      return new Response('{}', { status: 404 });
    },
  });
  const db = await mf.getD1Database('DB');
  const sql = readFileSync('migrations/0001_init.sql', 'utf8').split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
  for (const stmt of sql.split(';').map((s) => s.trim()).filter(Boolean)) await db.prepare(stmt).run();
});
after(async () => { await mf?.dispose(); });

async function call(method, path, body, token) {
  const res = await mf.dispatchFetch(BASE + path, {
    method, headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '10.0.0.' + Math.floor(Math.random() * 200), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}
async function emailSignIn(email, name) {
  const s = await call('POST', '/api/auth/email/start', { email });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  const v = await call('POST', '/api/auth/email/verify', { email, code: s.data.devCode, name });
  assert.equal(v.status, 200, JSON.stringify(v.data));
  return v.data.token;
}
const community = async (tok) => (await call('POST', '/api/auth/community', { token: tok })).data.token;
const daysAgo = (n) => new Date(Date.now() - n * 86400e3).toISOString().slice(0, 10);

const S = {};

test('sign-in: emailed code for guests, wrong code refused, community for members', async () => {
  const s = await call('POST', '/api/auth/email/start', { email: 'guest@example.com' });
  const bad = await call('POST', '/api/auth/email/verify', { email: 'guest@example.com', code: s.data.devCode === '000000' ? '111111' : '000000' });
  assert.equal(bad.data.result, 'wrong_code');
  const v = await call('POST', '/api/auth/email/verify', { email: 'guest@example.com', code: s.data.devCode });
  S.guest = v.data.token;
  const me = await call('GET', '/api/me', undefined, S.guest);
  assert.equal(me.data.user.source, 'guest');
  assert.equal(me.data.user.canCreateStudios, false);
  S.joey = await community('tok-member-joey-000000000000');
  const jm = await call('GET', '/api/me', undefined, S.joey);
  assert.equal(jm.data.user.source, 'community');
  assert.equal(jm.data.user.canCreateStudios, true);
  // Studio keeps its own session; the Collective's one-time session is signed out right after it is read.
  assert.ok(SIGNED_OUT.includes('tok-member-joey-000000000000'));
  assert.notEqual(S.joey, 'tok-member-joey-000000000000');
  const fake = await call('POST', '/api/auth/community', { token: 'tok-unknown-0000000000000000' });
  assert.equal(fake.status, 401);
});

test('studios are private to the owner and teammates; Super Admins see everything', async () => {
  const g = await call('POST', '/api/studios', { name: 'Guest Studio' }, S.guest);
  assert.equal(g.status, 402, 'non-members need paid access');
  const st = await call('POST', '/api/studios', { name: 'First Frame Films' }, S.joey);
  S.studio = st.data.id;
  S.kira = await community('tok-member-kira-000000000000');
  const peek = await call('GET', `/api/studios/${S.studio}`, undefined, S.kira);
  assert.equal(peek.status, 404, 'other members cannot see it');
  await call('POST', `/api/studios/${S.studio}/team`, { email: 'renee@example.com', role: 'producer', title: 'Producer' }, S.joey);
  S.renee = await emailSignIn('renee@example.com', 'Renee Dubois-Albright');
  const rv = await call('GET', `/api/studios/${S.studio}`, undefined, S.renee);
  assert.equal(rv.status, 200);
  assert.equal(rv.data.role, 'producer');
  S.dana = await community('tok-admin-dana-0000000000000');
  const all = await call('GET', '/api/studios', undefined, S.dana);
  assert.ok(all.data.studios.some((s) => s.id === S.studio && s.role === 'admin'));
});

test('setup wizard creates a project with its module switches', async () => {
  const p = await call('POST', `/api/studios/${S.studio}/projects`, { title: 'Static Bloom', type: 'Short', phases: [1, 2, 3, 4],
    modules: { shots: true, calls: true }, settings: { signing: 'in_app' }, dates: { shootStart: '2026-12-01' } }, S.joey);
  assert.equal(p.status, 200);
  S.project = p.data.id;
  const got = await call('GET', `/api/projects/${S.project}`, undefined, S.joey);
  assert.equal(got.data.project.status, 'Pre-production');
  assert.ok(got.data.modules.find((m) => m.id === 'cast').on);
  assert.equal(got.data.modules.find((m) => m.id === 'editor').on, false, 'Phase 2 modules start off');
});

test('onboarding: minor actor with guardian, crew, memo, signing, call sheet only lists signed people', async () => {
  const a = await call('POST', `/api/projects/${S.project}/people`, { kind: 'actor', name: 'Ava Lin', email: 'ava@example.com', role: 'June', roleType: 'Supporting' }, S.joey);
  assert.equal(a.status, 200);
  S.ava = a.data.id;
  const token = a.data.inviteLink.split('/invite/')[1];
  const c = await call('POST', `/api/projects/${S.project}/people`, { kind: 'crew', name: 'Priya Raman', email: 'priya@example.com', role: 'Cinematographer', department: 'Camera' }, S.joey);
  S.priya = c.data.id;

  const info = await call('GET', `/api/invite/${token}`);
  assert.equal(info.data.projectTitle, 'Static Bloom');
  const wrongPerson = await emailSignIn('someone@example.com');
  assert.equal((await call('POST', `/api/invite/${token}/accept`, {}, wrongPerson)).status, 403, 'only the invited address can accept');
  S.avaTok = await emailSignIn('ava@example.com', 'Ava Lin');
  assert.equal((await call('POST', `/api/invite/${token}/accept`, {}, S.avaTok)).status, 200);
  const prof = await call('POST', `/api/me/work/${S.ava}/profile`, { legalName: 'Ava Lin', noImdb: true, under18: true, guardianName: 'Grace Lin', guardianEmail: 'grace@example.com' }, S.avaTok);
  assert.equal(prof.status, 200, JSON.stringify(prof.data));

  const noDeal = await call('POST', `/api/people/${S.ava}/send-memo`, {}, S.joey);
  assert.equal(noDeal.status, 400);
  await call('PATCH', `/api/people/${S.ava}`, { deal: { compensation: ['credit', 'deferred'], deferredAmount: 500, jurisdictionState: 'New York', ipOwner: 'First Frame Films' } }, S.joey);
  assert.equal((await call('POST', `/api/people/${S.ava}/send-memo`, {}, S.joey)).status, 200);
  assert.equal((await call('POST', `/api/people/${S.ava}/send-memo`, {}, S.renee)).status, 200, 'producers can send memos');
  assert.equal((await call('POST', `/api/me/work/${S.ava}/memo`, { agree: true }, S.avaTok)).status, 200);
  const badSign = await call('POST', `/api/me/work/${S.ava}/sign`, { typedName: 'Ava', confirm: true }, S.avaTok);
  assert.equal(badSign.status, 400);
  const sign = await call('POST', `/api/me/work/${S.ava}/sign`, { typedName: 'Ava Lin', confirm: true }, S.avaTok);
  assert.equal(sign.status, 200);
  assert.ok(sign.data.guardianLink, 'with email off the guardian link is shown to copy');

  const early = await call('POST', `/api/people/${S.ava}/countersign`, { typedName: 'Joseph A. Eulo', confirm: true }, S.joey);
  assert.equal(early.status, 400, 'nothing counts until the guardian signs');

  const gTok = sign.data.guardianLink.split('/guardian/')[1];
  const g = await call('GET', `/api/guardian/${gTok}`);
  assert.equal(g.data.minorName, 'Ava Lin');
  assert.equal((await call('POST', `/api/guardian/${gTok}/sign`, { typedName: 'Grace Lin', confirm: true })).status, 200);
  assert.equal((await call('POST', `/api/people/${S.ava}/countersign`, { typedName: 'Joseph A. Eulo', confirm: true }, S.joey)).status, 200);

  const list = await call('GET', `/api/projects/${S.project}/people`, undefined, S.joey);
  assert.equal(list.data.people.find((p) => p.id === S.ava).status, 'Signed');
  assert.equal(list.data.people.find((p) => p.id === S.priya).status, 'Invited');

  const sheet = await call('POST', `/api/projects/${S.project}/callsheets`, { dayNumber: 1, totalDays: 5, date: '2026-12-01' }, S.joey);
  S.sheet = sheet.data.id;
  const cs = await call('GET', `/api/callsheets/${S.sheet}`, undefined, S.joey);
  assert.deepEqual(cs.data.cast.map((p) => p.name), ['Ava Lin']);
  assert.equal(cs.data.crew.length, 0);
  assert.ok(cs.data.waiting.some((w) => w.name === 'Priya Raman'));
});

test('delivery: late actor copy shows Deadline missed; one-click restore after the late copy arrives', async () => {
  assert.equal((await call('POST', `/api/people/${S.ava}/wrap`, {}, S.joey)).status, 200);
  await call('POST', `/api/projects/${S.project}/events`, { kind: 'picture_lock', date: daysAgo(40) }, S.joey);
  let p = (await call('GET', `/api/people/${S.ava}`, undefined, S.joey)).data.person;
  assert.equal(p.side, 'Deadline missed');
  const full = p.delivery.items.find((i) => i.kind === 'full');
  assert.equal(full.due, daysAgo(10));
  assert.equal((await call('POST', `/api/people/${S.ava}/extension`, {}, S.joey)).status, 400, 'too late for the extension');
  assert.equal((await call('POST', `/api/me/work/${S.ava}/restore`, {}, S.avaTok)).status, 400, 'nothing delivered yet');
  await call('POST', `/api/people/${S.ava}/deliveries`, { kind: 'full', link: 'https://drive.example.com/ava-final' }, S.joey);
  // Scenes are on by default for actors; with no scene cut logged they have no deadline yet.
  p = (await call('GET', `/api/people/${S.ava}`, undefined, S.joey)).data.person;
  assert.equal(p.side, 'Deadline missed', 'still flagged until the actor restores');
  assert.equal((await call('POST', `/api/me/work/${S.ava}/restore`, {}, S.avaTok)).status, 200);
  p = (await call('GET', `/api/people/${S.ava}`, undefined, S.joey)).data.person;
  assert.equal(p.side, 'Image use restored');
  assert.equal((await call('POST', `/api/me/work/${S.ava}/restore`, {}, S.joey)).status, 404, 'only the actor can press it');
});

test('script import, breakdown carried over on a new draft', async () => {
  const scenes = [
    { number: '1', heading: 'EXT. ROOFTOP - DUSK', intExt: 'EXT', location: 'ROOFTOP', timeOfDay: 'DUSK', eighths: 12, characters: ['RHEA', 'CAL'] },
    { number: '2', heading: 'INT. DINER - NIGHT', intExt: 'INT', location: 'DINER', timeOfDay: 'NIGHT', eighths: 26, characters: ['RHEA'] },
  ];
  assert.equal((await call('POST', `/api/projects/${S.project}/script`, { filename: 'v1.fountain', format: 'fountain', scenes }, S.joey)).status, 200);
  let s = (await call('GET', `/api/projects/${S.project}/script`, undefined, S.joey)).data;
  assert.equal(s.scenes.length, 2);
  assert.deepEqual(s.scenes[0].items.map((i) => i.label).sort(), ['CAL', 'RHEA']);
  await call('POST', `/api/scenes/${s.scenes[1].id}/items`, { category: 'props', label: 'Matchbook' }, S.joey);
  await call('POST', `/api/projects/${S.project}/script`, { filename: 'v2.fdx', format: 'fdx', scenes }, S.joey);
  s = (await call('GET', `/api/projects/${S.project}/script`, undefined, S.joey)).data;
  assert.ok(s.scenes[1].items.some((i) => i.label === 'Matchbook'), 'tags carry over by scene number');
  assert.equal(s.script.filename, 'v2.fdx');
});

test('shot list: setups A-K per day, grouped shots, cameras', async () => {
  const a = await call('POST', `/api/projects/${S.project}/setups`, { sceneNumber: '2', description: 'Booth', dayId: S.sheet }, S.joey);
  assert.equal(a.data.letter, 'A');
  const b = await call('POST', `/api/projects/${S.project}/setups`, { sceneNumber: '2', dayId: S.sheet }, S.joey);
  assert.equal(b.data.letter, 'B');
  const shot = await call('POST', `/api/setups/${a.data.id}/shots`, { groupKind: 'abc', description: 'Wide master', cameras: ['B', 'A', 'Z'] }, S.joey);
  assert.equal(shot.data.code, '2A-1');
  await call('POST', `/api/setups/${b.data.id}/shots`, { groupKind: 'ots', description: 'OTS Cal onto Rhea' }, S.joey);
  const list = (await call('GET', `/api/projects/${S.project}/shots?day=${S.sheet}`, undefined, S.joey)).data;
  assert.deepEqual(list.setups.map((x) => x.letter), ['A', 'B']);
  assert.deepEqual(list.setups[0].shots[0].cameras, ['A', 'B']);
  const view = (await call('GET', `/api/callsheets/${S.sheet}`, undefined, S.joey)).data;
  assert.deepEqual(view.setups.map((x) => x.letter), ['A', 'B']);
});

test('call sheet publish: links for each recipient, views counted, confirmations follow their switch', async () => {
  await call('PATCH', `/api/callsheets/${S.sheet}`, { data: { general: 990, banner: 'Wet-down tonight', layout: ['header', 'cast', 'banner', 'locations', 'schedule', 'crew', 'notes', 'advance', 'walkie'] } }, S.joey);
  const pub = await call('POST', `/api/callsheets/${S.sheet}/publish`, {}, S.joey);
  assert.equal(pub.status, 200);
  assert.equal(pub.data.emailed, false);
  const ava = pub.data.links.find((l) => l.name === 'Ava Lin');
  const tok = ava.link.split('/c/')[1];
  const v = await call('GET', `/api/c/${tok}`);
  assert.equal(v.data.data.banner, 'Wet-down tonight');
  assert.equal(v.data.data.layout[1], 'cast');
  assert.equal((await call('POST', `/api/c/${tok}/confirm`)).status, 403, 'confirmations are a Phase 2 switch, off');
  await call('PUT', '/api/admin/modules/cs_confirm', { enabled: true }, S.dana);
  assert.equal((await call('POST', `/api/c/${tok}/confirm`)).status, 200);
  const r = (await call('GET', `/api/callsheets/${S.sheet}`, undefined, S.joey)).data.recipients.find((x) => x.name === 'Ava Lin');
  assert.equal(r.view_count, 1);
  assert.ok(r.confirmed_at);
});

test('module switches: a project can switch a module off; Super Admin only for app-wide switches; admin actions logged', async () => {
  assert.equal((await call('PUT', '/api/admin/modules/shots', { enabled: false }, S.joey)).status, 403);
  await call('PUT', `/api/projects/${S.project}/modules`, { module: 'shots', enabled: false }, S.joey);
  assert.equal((await call('GET', `/api/projects/${S.project}/shots`, undefined, S.joey)).data.code, 'module_off');
  await call('PUT', `/api/projects/${S.project}/modules`, { module: 'shots', enabled: true }, S.dana);
  const act = (await call('GET', `/api/projects/${S.project}/activity`, undefined, S.joey)).data.activity;
  assert.ok(act.some((a) => a.action === 'admin_switched_module'));
  assert.equal((await call('GET', `/api/projects/${S.project}/activity`, undefined, S.kira)).status, 404);
});
