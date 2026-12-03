// Preview mode: the real app's screens with a sample production. Reads come from responses recorded on a
// local test copy of the app; changes are accepted on screen but nothing is saved.
import sample from './sample-data.json';

const { rec, studio, project, day1, rhea } = sample;
window.IFC_PREVIEW = true;
try { localStorage.setItem('ifc_prod_token', 'preview-session-token-000000'); } catch { /* storage blocked */ }
if (!window.location.hash || window.location.hash === '#') window.location.hash = `/studio/${studio}`;

const ok = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
const realFetch = window.fetch?.bind(window);
window.fetch = async (input, opts = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url, window.location.href);
  const method = (opts.method || 'GET').toUpperCase();
  let path = url.pathname;
  if (!path.startsWith('/api/')) {
    if (url.origin !== window.location.origin) return ok({ message: 'Collective sign-in works once the app is live. This preview is already signed in.' }, 503);
    return realFetch ? realFetch(input, opts) : ok({}, 404);
  }
  path = path.replace(/^\/api\/c\/[^/]+/, '/api/c/sample').replace(/^\/api\/guardian\/[^/]+/, '/api/guardian/sample');
  const body = opts.body ? JSON.parse(opts.body) : {};
  if (method === 'GET') {
    if (path === '/api/me' && !localStorage.getItem('ifc_prod_token')) return ok({ user: null });
    return rec[path] ? ok(rec[path]) : ok({ error: 'That isn\'t part of the sample production.' }, 404);
  }
  window.dispatchEvent(new CustomEvent('ifc-preview-write'));
  if (path === '/api/auth/email/start') return ok({ result: 'sent', devCode: '123456' });
  if (path === '/api/auth/email/verify') return ok({ result: 'ok', token: 'preview-session-token-000000' });
  if (path === '/api/auth/community') return ok({ message: 'Collective sign-in works once the app is live.' }, 503);
  if (path === '/api/studios') return ok({ id: studio });
  if (/^\/api\/studios\/[^/]+\/projects$/.test(path)) return ok({ id: project });
  if (/^\/api\/projects\/[^/]+\/callsheets$/.test(path)) return ok({ id: day1 });
  if (/^\/api\/projects\/[^/]+\/people$/.test(path)) return ok({ id: rhea, inviteLink: 'https://ifc-production.example/#/invite/sample' });
  if (/^\/api\/invite\//.test(path)) return ok({ ok: true, personId: rhea });
  if (/^\/api\/people\/[^/]+$/.test(path) && method === 'PATCH') return ok(rec[path] || {});
  if (/^\/api\/callsheets\/[^/]+$/.test(path) && method === 'PATCH') return ok({ ok: true, data: body.data });
  if (/^\/api\/callsheets\/[^/]+\/publish$/.test(path)) return ok({ ok: true, version: 2, sent: 4, emailed: false, links: [{ name: 'Rhea Vance', email: 'rhea@example.test', link: 'https://ifc-production.example/#/c/sample' }], leftOff: 4 });
  if (/^\/api\/projects\/[^/]+\/modules$/.test(path)) return ok({ ok: true, modules: rec[`/api/projects/${project}`]?.modules });
  if (/^\/api\/editor\/[^/]+\/presence$/.test(path)) return ok({ ok: true, others: [] });
  if (/^\/api\/editor\/[^/]+$/.test(path) && method === 'PUT') return ok({ ok: true, version: (body.baseVersion || 1) + 1, updatedAt: new Date().toISOString(), marks: [] });
  return ok({ ok: true, id: 'preview', code: 'A-1', letter: 'C' });
};
