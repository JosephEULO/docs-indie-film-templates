// Shared test setup: runs the Worker in a local copy of Cloudflare's runtime (Miniflare) with a local, in-memory
// D1 database built from every file in migrations/, in order. Nothing here touches Cloudflare or any real database.
// Each test file passes its own name so parallel runs build to their own file.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { build } from 'esbuild';
import { Miniflare } from 'miniflare';

export const BASE = 'http://localhost';
export const COMMUNITY = {
  'tok-member-joey-000000000000': { id: 'c-joey', display_name: 'Joseph A. Eulo', platform_role: 'member', tier: 'studio', email: 'joey@example.com' },
  'tok-member-kira-000000000000': { id: 'c-kira', display_name: 'Kira Santos', platform_role: 'member', tier: 'studio', email: 'kira@example.com' },
  'tok-admin-dana-0000000000000': { id: 'c-dana', display_name: 'Dana Admin', platform_role: 'super_admin', email: 'dana@example.com' },
};

/** Every migration's statements, in file order (0001_..., 0002_...). */
export function migrationStatements() {
  const files = readdirSync('migrations').filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort();
  const out = [];
  for (const f of files) {
    const sql = readFileSync(`migrations/${f}`, 'utf8').split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
    for (const stmt of sql.split(';').map((s) => s.trim()).filter(Boolean)) out.push(stmt);
  }
  return out;
}

/**
 * Starts a Miniflare Worker. `outbound(req)` may answer fetches to other hosts (weather, SMS...);
 * return undefined to fall through to the fake community site. `films` gives it a local store for finished films.
 */
export async function startWorker(name, { outbound, bindings = {}, films = false } = {}) {
  const signedOut = [];
  mkdirSync('test/.build', { recursive: true });
  const outfile = `test/.build/worker-${name}.mjs`;
  await build({ entryPoints: ['worker/src/index.js'], bundle: true, format: 'esm', outfile, logLevel: 'silent' });
  const mf = new Miniflare({
    modules: true, scriptPath: outfile, compatibilityDate: '2025-09-01', d1Databases: ['DB'], ...(films && { r2Buckets: ['FILMS'] }),
    bindings: { AUTH_SECRET: 'test-secret-test-secret-test-secret-123', DEV_SHOW_CODES: '1', APP_URL: 'https://app.test', COMMUNITY_API_URL: 'https://community.test', ...bindings },
    outboundService: async (req) => {
      if (outbound) { const r = await outbound(req); if (r) return r; }
      const u = new URL(req.url);
      const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
      const who = COMMUNITY[token];
      if (u.host !== 'community.test' || !who) return new Response('{}', { status: 401 });
      if (u.pathname === '/viewer') return Response.json({ profile: { id: who.id, display_name: who.display_name, platform_role: who.platform_role, tier: who.tier } });
      if (u.pathname === '/account') return Response.json({ userId: who.id, email: who.email });
      if (u.pathname === '/auth/sign-out' && req.method === 'POST') { signedOut.push(token); return Response.json({ ok: true }); }
      return new Response('{}', { status: 404 });
    },
  });
  const db = await mf.getD1Database('DB');
  for (const stmt of migrationStatements()) await db.prepare(stmt).run();

  async function call(method, path, body, token) {
    const res = await mf.dispatchFetch(BASE + path, {
      method, headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '10.0.0.' + Math.floor(Math.random() * 200), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = { raw: text }; }
    if (data.slow) return { status: data.slow, data: data.data, headers: res.headers, slow: true };   // an answer that takes its time, see worker/src/index.js
    return { status: res.status, data, headers: res.headers };
  }
  async function emailSignIn(email, name) {
    const s = await call('POST', '/api/auth/email/start', { email });
    assert.equal(s.status, 200, JSON.stringify(s.data));
    const v = await call('POST', '/api/auth/email/verify', { email, code: s.data.devCode, name });
    assert.equal(v.status, 200, JSON.stringify(v.data));
    return v.data.token;
  }
  const community = async (tok) => (await call('POST', '/api/auth/community', { token: tok })).data.token;
  return { mf, db, call, emailSignIn, community, signedOut, dispose: () => mf.dispose() };
}

export const daysAgo = (n) => new Date(Date.now() - n * 86400e3).toISOString().slice(0, 10);

/**
 * A ready-made production: Joey's studio and project, a Super Admin (Dana), one signed adult actor (Ava)
 * and one signed crew member (Priya), each with their own sign-in. Turns on the app modules passed in.
 */
export async function seedProduction(w, { modules = [] } = {}) {
  const S = {};
  S.joey = await w.community('tok-member-joey-000000000000');
  S.dana = await w.community('tok-admin-dana-0000000000000');
  S.studio = (await w.call('POST', '/api/studios', { name: 'First Frame Films' }, S.joey)).data.id;
  for (const m of modules) {
    const r = await w.call('PUT', `/api/admin/modules/${m}`, { enabled: true }, S.dana);
    assert.equal(r.status, 200, `switching on ${m}: ${JSON.stringify(r.data)}`);
  }
  const p = await w.call('POST', `/api/studios/${S.studio}/projects`, { title: 'Static Bloom', type: 'Short', phases: [1, 2, 3, 4], modules: {}, settings: { signing: 'in_app' }, dates: { shootStart: '2026-12-01' } }, S.joey);
  assert.equal(p.status, 200, JSON.stringify(p.data));
  S.project = p.data.id;
  async function signed(kind, name, email, role, extra = {}) {
    const a = await w.call('POST', `/api/projects/${S.project}/people`, { kind, name, email, role, ...extra }, S.joey);
    assert.equal(a.status, 200, JSON.stringify(a.data));
    const id = a.data.id; const token = a.data.inviteLink.split('/invite/')[1];
    const tok = await w.emailSignIn(email, name);
    assert.equal((await w.call('POST', `/api/invite/${token}/accept`, {}, tok)).status, 200);
    const prof = await w.call('POST', `/api/me/work/${id}/profile`, { legalName: name, noImdb: true, phone: extra.phone || '' }, tok);
    assert.equal(prof.status, 200, JSON.stringify(prof.data));
    const deal = kind === 'actor'
      ? { compensation: ['credit', 'deferred'], deferredAmount: 500, jurisdictionState: 'New York', jurisdictionCounty: 'Kings', ipOwner: 'First Frame Films', productionCompany: 'First Frame Films', producerName: 'Joseph A. Eulo', workCopyTimeframe: '30 days after release' }
      : { compensation: ['credit', 'ownership_equity'], equityPct: 2, roles: ['Cinematographer'], laborValue: 1000, kitValue: 500, jurisdictionState: 'New York', jurisdictionCounty: 'Kings', ipOwner: 'First Frame Films', productionCompany: 'First Frame Films', producerName: 'Joseph A. Eulo', scopeOfWork: 'Director of photography' };
    assert.equal((await w.call('PATCH', `/api/people/${id}`, { deal }, S.joey)).status, 200);
    assert.equal((await w.call('POST', `/api/people/${id}/send-memo`, {}, S.joey)).status, 200);
    assert.equal((await w.call('POST', `/api/me/work/${id}/memo`, { agree: true }, tok)).status, 200);
    const sg = await w.call('POST', `/api/me/work/${id}/sign`, { typedName: name, confirm: true }, tok);
    assert.equal(sg.status, 200, JSON.stringify(sg.data));
    const cs = await w.call('POST', `/api/people/${id}/countersign`, { typedName: 'Joseph A. Eulo', confirm: true }, S.joey);
    assert.equal(cs.status, 200, JSON.stringify(cs.data));
    return { id, tok };
  }
  const ava = await signed('actor', 'Ava Lin', 'ava@example.com', 'June', { roleType: 'Supporting' });
  S.ava = ava.id; S.avaTok = ava.tok;
  const priya = await signed('crew', 'Priya Raman', 'priya@example.com', 'Cinematographer', { department: 'Camera', phone: '+15555550123' });
  S.priya = priya.id; S.priyaTok = priya.tok;
  return S;
}
