// Preview mode: the real app's screens with a sample production. Reads come from responses recorded on a
// local test copy of the app; changes are accepted on screen but nothing is saved.
import sample from './sample-data.json';
import { looksLikeNumber } from '../web/src/lib/bizSetup.js';
import { mergeRoles, splitRoles } from '../web/src/lib/studioList.js';
import { makePlans } from './plan.js';
import { makeVisions } from './vision.js';
import { makePeople } from './people.js';
import { makeCalls } from './calls.js';
import { makeBinder } from './binder.js';
import { makeDates } from './dates.js';
import { makeHome } from './home.js';
import { makeSafety } from './safety.js';
import { makeCot } from './cot.js';
import { makeScripts } from './editor.js';
import { makeMoney } from './money.js';
import { makeScenes } from './scenes.js';
import { makeGuide } from './guide.js';
import { makePrevis } from './previs.js';
import { makeShoots } from './shoot.js';
import { makeBudgets } from './budgets.js';
import { makeCastings } from './casting.js';
import { makeReadies } from './ready.js';
import { makePosts } from './post.js';
import { makeDistributions } from './distribution.js';
import { makeObligations } from './obligations.js';
import { makeSendOuts } from './sendout.js';
import { makeArchive } from './archive.js';
import { makeFestivals } from './festivals.js';
import { makeMarketing } from './marketing.js';
import { makeInfos } from './info.js';
import { makeSlates } from './slate.js';

const { rec, studio, project, other, day1, rhea } = sample;
window.IFC_PREVIEW = true;
// A preview page can't use the microphone, so Talk says so at once and typing still works.
window.SpeechRecognition = class { start() { throw new Error('no microphone in the preview'); } stop() {} abort() {} };
try { localStorage.setItem('ifc_prod_token', 'preview-session-token-000000'); } catch { /* storage blocked */ }
if (!window.location.hash || window.location.hash === '#') window.location.hash = `/project/${project}/editor`;

// The Story Department and the switches work for as long as the page is open, so an idea can be written and made a project.
const copy = (x) => JSON.parse(JSON.stringify(x));
const items = new Map(Object.keys(rec).filter((k) => k.startsWith('/api/story/')).map((k) => [k.slice(11), copy(rec[k].item)]));
const talks = makeGuide({ rec, ok: (...a) => ok(...a) });
const guide = talks.state;
// A new project starts as a copy of the empty one in the sample studio.
const newProject = (id, { title, type = 'Other', phases = [0, 1, 2, 3, 4], dates = {}, off = [] }) => {
  for (const k of Object.keys(rec)) if (k.startsWith(`/api/projects/${other}`)) rec[k.replace(other, id)] = copy(rec[k]);
  const r = rec[`/api/projects/${id}`]; const status = ['Development', 'Pre-production', 'Production', 'Post', 'Delivery'][Math.min(...(phases.length ? phases : [0]))]; const at = new Date().toISOString();
  Object.assign(r.project, { id, title, type, status, phases, dates, created_at: at }); for (const m of r.modules) if (off.includes(m.id)) m.on = false;
  rec[`/api/projects/${id}/activity`] = { activity: [{ id: 1, action: 'project_created', detail: { title }, at, actor_id: rec['/api/me'].user.id, actor_name: rec['/api/me'].user.name }] };
  rec[`/api/studios/${studio}`].projects.push({ id, title, type, status, phases, people: 0 });
};
/** What was done here goes on the project's own activity too. */
const did = (id, action, detail) => { const a = rec[`/api/projects/${id}/activity`]?.activity; a?.unshift({ id: (a[0]?.id ?? 0) + 1, action, detail, at: new Date().toISOString(), actor_id: rec['/api/me'].user.id, actor_name: rec['/api/me'].user.name }); };
const story = {
  list() { const all = [...items.values()].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)); const of = (k) => all.filter((i) => i.kind === k && !i.away); return { ...rec[`/api/studios/${studio}/story`], guide, napkins: of('napkin'), scripts: of('script'), away: all.filter((i) => i.away) }; },
  one(id) { return { ...rec[Object.keys(rec).find((k) => k.startsWith('/api/story/'))], guide, planOn: Boolean(plans), visionOn: Boolean(visions), item: items.get(id) }; },
  add(b) { const now = new Date().toISOString(); const id = `new-${items.size + 1}`; const script = b.kind === 'script';
    items.set(id, { id, studioId: studio, kind: script ? 'script' : 'napkin', title: script ? b.filename.replace(/\.[a-z0-9]+$/i, '') : '', body: '', filename: b.filename || '', format: b.format || '', pageCount: b.pageCount || null, sceneCount: b.scenes?.length || 0, scenes: b.scenes || [], warnings: b.warnings || [], version: 1, project: null, createdAt: now, updatedAt: now, updatedByName: 'Sam Rivera', away: false }); return id; },
  project(i, b) { const id = `made-${i.id}`; const title = b.title?.trim() || i.title || 'Untitled idea'; newProject(id, { title, type: b.type || plans?.type(i.id) });
    if (i.kind === 'script') rec[`/api/projects/${id}/script`] = { script: { filename: i.filename, scene_count: i.sceneCount, page_count: i.pageCount, warnings: i.warnings }, scenes: i.scenes.map((s, n) => ({ ...s, id: `${id}-${n}`, items: s.characters.map((label, c) => ({ id: `${n}-${c}`, category: 'cast', label })) })) };
    i.project = { id, title }; return { id, scenes: i.sceneCount }; },
};

// Business setup keeps its place while the page is open too, so the whole path can be clicked through.
const business = (id, what, b) => {
  const r = rec[`/api/projects/${id}/business`]; const s = r.setup;
  if (what === 'script') Object.assign(s, { scriptDoneAt: b.done ? new Date().toISOString() : null, scriptDoneBy: b.done ? 'Sam Rivera' : '', answer: s.answer === 'yes' ? 'yes' : '' });
  else if (what === 'answer') { s.answer = b.answer; const p = rec[`/api/projects/${id}`].project; if (b.answer === 'yes' && p.status === 'Development') p.status = 'Pre-production'; }
  else {
    if (looksLikeNumber(b.companyName)) return ok({ error: 'That looks like an ID or account number. Type only the company\'s name; those numbers stay out of the app.' }, 400);
    for (const k of ['companyKind', 'companyName', 'state']) if (k in b) s[k] = b[k];
    if (b.step) s.steps[b.step.id] = { status: b.step.status, date: b.step.status === 'todo' ? '' : b.step.date };
    if (b.paper) s.papers[b.paper.id] = b.paper.on;
    Object.assign(s, { version: s.version + 1, updatedAt: new Date().toISOString(), updatedByName: 'Sam Rivera' });
  }
  return ok(copy(r));
};

// What You Got: cards added, changed and put away here stay until the page is reloaded, on every screen that uses them.
const got = {
  get list() { return rec[`/api/studios/${studio}/list`]; },
  gear() { const L = this.list; const name = new Map(L.people.map((p) => [p.id, p.name])); L.gear = L.gear.map((g) => ({ ...g, ownerName: name.get(g.owner) || '' })); },
  add(b, mine) {
    const L = this.list; const id = `card-${L.people.length + L.places.length + L.gear.length + L.away.length}`; const kind = b.kind || 'gear'; const me = `user:${L.me}`;
    const card = { notes: '', phone: '', source: 'own', from: '', ...b, id, kind, version: 1, away: false };
    if (kind === 'person') { Object.assign(card, { films: [], member: false, typed: { roles: b.roles || [], phone: b.phone || '', imdb: b.imdb || '', available: b.available || '' } }); L.people.push(card); }
    else if (kind === 'place') L.places.push(card);
    else { Object.assign(card, { count: Number(b.count) || 1, type: b.type || 'Other', owner: mine ? me : b.owner || '', theirs: mine || b.owner === me }); L.gear.push(card); if (card.theirs) rec['/api/me/profile'].gear.push(card); }
    this.gear(); return ok({ id });
  },
  change(id, b) {
    const L = this.list; const from = ['people', 'places', 'gear', 'away'].find((k) => L[k].some((x) => x.id === id)); const x = L[from]?.find((y) => y.id === id);
    if (!x) return ok({ error: 'That isn\'t on the list.' }, 404);
    if (typeof b.away === 'boolean') { L[from] = L[from].filter((y) => y !== x); x.away = b.away; if (x.theirs) { const p = rec['/api/me/profile']; p.gear = p.gear.filter((g) => g.id !== id); } else L[b.away ? 'away' : { person: 'people', place: 'places', gear: 'gear' }[x.kind]].push(x); }
    else { const { baseVersion, ...f } = b; if (x.kind === 'person') { x.typed = { roles: f.roles, phone: f.phone, imdb: f.imdb, available: f.available }; } Object.assign(x, f, { version: x.version + 1 }); if ('count' in f) x.count = Number(f.count) || 1; }
    this.gear(); return ok({ ok: true, version: x.version });
  },
  drop(id) { const L = this.list; L.away = L.away.filter((x) => x.id !== id); L.gear = L.gear.filter((g) => g.owner !== id); return ok({ ok: true }); },
  profile(b) {
    const p = rec['/api/me/profile'].profile; Object.assign(p, b, { version: p.version + 1 }); const { roles, name, phone, imdb, available } = p;
    Object.assign(this.list.people.find((x) => x.userId === this.list.me), { roles, name, phone, imdb, available, hasProfile: true }); rec['/api/me'].user.hasProfile = true; this.gear(); return ok(copy(rec['/api/me/profile']));
  },
};

const ok = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
const onList = (body, email = body.email) => { const roles = body.kind === 'actor' ? ['Actor'] : splitRoles(body.role); const has = got.list.people.find((x) => x.email === email); if (has) has.roles = mergeRoles(has.roles, roles); else if (email) got.add({ kind: 'person', name: body.name, email, roles }); };
// The React Native preview keeps its people; the web one still shows them as they were recorded.
const people = window.IFC_NATIVE ? makePeople({ rec, project, other, ok, copy, addToList: onList }) : null;
const scenes = window.IFC_NATIVE ? makeScenes({ rec, ok, copy }) : null;
const asks = async (x) => { const r = await window.fetch(x); return r.ok ? r.json() : null; };
const infos = window.IFC_NATIVE ? makeInfos({ rec, project, ok, copy, got, ask: asks }) : null;
const calls = window.IFC_NATIVE ? makeCalls({ rec, ok, copy, people: people.on, places: infos.places, takes: (p) => slates.takes(p) }) : null;
const slates = window.IFC_NATIVE ? makeSlates({ rec, project, ok, copy, calls, people: people.on }) : null;
const cot = window.IFC_NATIVE ? makeCot({ rec, project, ok, copy, people }) : null;
const money = window.IFC_NATIVE ? makeMoney({ rec, project, other, ok, copy, people }) : null;
const safety = window.IFC_NATIVE ? makeSafety({ rec, studio, ok, copy }) : null;
const plans = window.IFC_NATIVE ? makePlans({ rec, items, studio, ok, copy, held: (id) => (rec[`/api/projects/${id}`].modules.some((m) => m.id === 'beat_script' && m.on) ? scripts.held(id) : null) }) : null;
const visions = window.IFC_NATIVE ? makeVisions({ rec, items, studio, ok, copy, start: (id) => plans.on('POST', `/api/projects/${id}/plan`, {}) }) : null;
const scripts = window.IFC_NATIVE ? makeScripts({ rec, ok, copy, safety }) : null;
const fests = window.IFC_NATIVE ? makeFestivals({ rec, project, other, ok, copy, people, ask: asks }) : null;
const sends = window.IFC_NATIVE ? makeSendOuts({ rec, project, ok, copy, ask: asks }) : null;
const outs = window.IFC_NATIVE ? makeDistributions({ rec, project, ok, copy, ask: asks, sends }) : null;
const owing = window.IFC_NATIVE ? makeObligations({ rec, project, other, ok, copy, people, budget: money.spent, offers: outs.offers }) : null;
const dates = window.IFC_NATIVE ? makeDates({ rec, studio, project, ok, copy, people, calls, fests, outs, sends, owing }) : null;
const shoots = window.IFC_NATIVE ? makeShoots({ rec, project, ok, copy, calls }) : null;
const previs = window.IFC_NATIVE ? makePrevis({ rec, project, ok, copy }) : null;
const budgets = window.IFC_NATIVE ? makeBudgets({ rec, project, ok, copy, money, list: () => got.list, ask: async (x) => { const r = await window.fetch(x); return r.ok ? r.json() : null; } }) : null;
const castings = window.IFC_NATIVE ? makeCastings({ rec, project, ok, copy, ask: async (x) => { const r = await window.fetch(x); return r.ok ? r.json() : null; } }) : null;
const readies = window.IFC_NATIVE ? makeReadies({ rec, project, ok, copy, list: () => got.list, ask: async (x) => { const r = await window.fetch(x); return r.ok ? r.json() : null; } }) : null;
const posts = window.IFC_NATIVE ? makePosts({ rec, project, ok, copy, slates, ask: asks }) : null;
const marketing = window.IFC_NATIVE ? makeMarketing({ rec, project, other, ok, copy, people, ask: asks, fests }) : null;
const binder = window.IFC_NATIVE ? makeBinder({ rec, project, ok, copy, ask: async (x) => { const r = await window.fetch(x); return r.ok ? r.json() : null; } }) : null;
const shelf = window.IFC_NATIVE ? makeArchive({ rec, studio, project, ok, copy, ask: asks, reasons: (p) => sends.count(p).films > 0 }) : null;
const homes = window.IFC_NATIVE ? makeHome({ rec, studio, ok, copy, people, calls, money, dates, fests, shelf }) : null;
const realFetch = window.fetch?.bind(window);
window.fetch = async (input, opts = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url, window.location.href);
  const method = (opts.method || 'GET').toUpperCase();
  let path = url.pathname;
  if (!path.startsWith('/api/')) {
    if (binder && path.startsWith('/agreements/')) return binder.agreement(path);
    if (url.origin !== window.location.origin) return ok({ message: 'Collective sign-in works once the app is live. This preview is already signed in.' }, 503);
    return realFetch ? realFetch(input, opts) : ok({}, 404);
  }
  if (!calls) path = path.replace(/^\/api\/c\/[^/]+/, '/api/c/sample');
  path = path.replace(/^\/api\/guardian\/[^/]+/, '/api/guardian/sample');
  const body = typeof opts.body === 'string' ? JSON.parse(opts.body) : {};   // a piece of a film isn't words
  const held = method === 'GET' && !localStorage.getItem('ifc_prod_token') && !path.startsWith('/api/c/') && !path.startsWith('/api/deletion-receipt/') && !path.startsWith('/api/photo/') ? null : talks.keys(method, path, body) ?? safety?.(method, path, body) ?? homes?.(method, path + (path.endsWith('/invites') || path === '/api/admin/log' || /^\/api\/studios\/[^/]+\/log$/.test(path) ? url.search : ''), body) ?? shelf?.(method, path, body) ?? binder?.on(method, path, body) ?? owing?.(method, path, body) ?? dates?.(method, path, body) ?? shoots?.(method, path, body) ?? previs?.(method, path, body) ?? budgets?.(method, path, body) ?? castings?.(method, path, body) ?? readies?.(method, path, body) ?? posts?.(method, path, body) ?? fests?.(method, path, body) ?? outs?.(method, path, body) ?? sends?.(method, path, body) ?? marketing?.(method, path, body) ?? infos?.(method, path, body) ?? slates?.(method, path, body) ?? plans?.on(method, path, body) ?? visions?.on(method, path, body) ?? scripts?.(method, path, body) ?? money?.(method, path, body) ?? calls?.(method, path, body) ?? people?.(method, path, body) ?? scenes?.(method, path, body) ?? cot?.(method, path, body); if (held) return held;
  if (method === 'GET') {
    if (path === '/api/me' && !localStorage.getItem('ifc_prod_token')) return ok({ user: null });
    if (path === `/api/studios/${studio}/story`) return ok(story.list());
    if (items.has(path.slice(11)) && path.startsWith('/api/story/')) return ok(story.one(path.slice(11)));
    const own = /^\/api\/projects\/([^/]+)\/story$/.exec(path);
    if (own) return ok({ items: [...items.values()].filter((i) => i.project?.id === own[1] && !i.away), canEdit: true, guide });
    if (/^\/api\/projects\/[^/]+\/list$/.test(path)) { const { people, places, gear } = got.list; return ok(copy({ people, places, gear })); }
    // The recording gave a project's activity no ids; and the switches a studio is offered are the ones its projects have.
    const act = /^\/api\/projects\/([^/]+)\/activity$/.exec(path); if (act && rec[path]) { const { activity } = rec[path]; const who = Object.fromEntries((rec['/api/admin']?.users ?? []).map((u) => [u.name, u.id])); return ok({ activity: activity.map((r, i) => ({ actor_id: who[r.actor_name] ?? null, ...r, id: r.id ?? activity.length - i })) }); }
    if (path === `/api/studios/${studio}`) return ok({ ...copy(rec[path]), modules: copy(rec[`/api/projects/${project}`].modules).map((m) => ({ ...m, on: m.appOn })), apps: { ...rec[path].apps, log: Boolean(rec['/api/admin']?.modules.find((m) => m.id === 'activity_log')?.enabled) } });
    return rec[path] ? ok(copy(rec[path])) : ok({ error: 'That isn\'t part of the sample production.' }, 404);
  }
  window.dispatchEvent(new CustomEvent('ifc-preview-write'));
  if (path === '/api/auth/email/start') return ok({ result: 'sent', devCode: '123456' });
  if (path === '/api/auth/email/verify') return ok({ result: 'ok', token: 'preview-session-token-000000' });
  if (path === '/api/auth/community') return ok({ message: 'Collective sign-in works once the app is live.' }, 503);
  const idea = /^\/api\/story\/([^/]+)(\/project|\/guide)?$/.exec(path);
  if (idea) {
    const i = items.get(idea[1]);
    if (idea[2] === '/guide') return talks.answer(i, body);
    if (idea[2] === '/project') return ok(story.project(i, body));
    if (typeof body.away === 'boolean') i.away = body.away; else Object.assign(i, { title: body.title, body: body.body, version: i.version + 1, updatedAt: new Date().toISOString() });
    return ok({ ok: true, version: i.version });
  }
  if (path === `/api/studios/${studio}/story`) return ok({ id: story.add(body), version: 1 });
  if (path === `/api/studios/${studio}/list`) return got.add(body);
  if (path === '/api/me/gear') return got.add(body, true);
  if (path === '/api/me/profile') return got.profile(body);
  if (path === `/api/studios/${studio}/list/bring`) { const n = got.list.canBring; got.list.canBring = 0; for (const p of rec[`/api/projects/${project}/people`].people) if (!got.list.people.some((x) => x.email === p.email)) got.add({ kind: 'person', name: p.name, email: p.email, roles: p.kind === 'actor' ? ['Actor'] : splitRoles(p.role) }); return ok({ ok: true, added: n }); }
  const card = /^\/api\/list\/([^/]+)$/.exec(path);
  if (card) return method === 'DELETE' ? got.drop(card[1]) : got.change(card[1], body);
  const biz = /^\/api\/projects\/([^/]+)\/business(?:\/(script|answer))?$/.exec(path);
  if (biz && rec[path.replace(/\/(script|answer)$/, '')]) return business(biz[1], biz[2], body);
  const sw = /^\/api\/(?:projects\/([^/]+)\/modules|admin\/modules\/([^/]+))$/.exec(path);
  if (sw && method === 'PUT') {
    const id = sw[1] ? body.module : sw[2]; const flip = (list, key) => { const m = list?.find((x) => x.id === id); if (m) { m[key] = body.enabled; if (key === 'on' && !sw[1]) m.appOn = body.enabled; } };
    if (sw[2]) { flip(rec['/api/admin']?.modules, 'enabled'); const apps = rec[`/api/studios/${studio}`].apps; if (id in apps) apps[id] = body.enabled; }
    for (const k of Object.keys(rec)) if (/^\/api\/projects\/[^/]+$/.test(k) && (!sw[1] || k.endsWith(sw[1]))) flip(rec[k].modules, 'on');
    return ok({ ok: true, modules: rec[`/api/projects/${sw[1]}`]?.modules });
  }
  if (path === '/api/studios') return ok({ id: studio });
  if (method === 'PATCH' && rec[path] && /^\/api\/projects\/[^/]+$/.test(path)) {
    const p = rec[path].project; if (body.settings?.delivery) { people?.pin(p.id); for (const k of ['actor', 'crew']) for (const [f, v] of Object.entries(body.settings.delivery[k] ?? {})) p.settings.delivery[k][f] = /Days$/.test(f) ? Number(v) || 0 : v; }
    for (const [k, v] of Object.entries(body.dates ?? {})) if (v) p.dates[k] = v; else delete p.dates[k];
    if (body.title) p.title = body.title; if (body.type) p.type = body.type; for (const s of Object.values(rec)) for (const x of s.projects ?? []) if (x.id === p.id) Object.assign(x, { title: p.title, type: p.type, dates: p.dates });
    did(p.id, 'project_edited', Object.keys(body)); return ok({ ok: true }); }
  if (/^\/api\/studios\/[^/]+\/projects$/.test(path)) { if (!window.IFC_NATIVE) return ok({ id: project }); const id = `made-project-${rec[`/api/studios/${studio}`].projects.length}`; newProject(id, { ...body, off: Object.keys(body.modules ?? {}).filter((m) => !body.modules[m]) }); return ok({ id }); }
  if (/^\/api\/projects\/[^/]+\/callsheets$/.test(path)) return ok({ id: day1 });
  if (/^\/api\/projects\/[^/]+\/people$/.test(path)) onList(body);   // the sample answers with Rhea's card; the person still lands on the studio's list
  if (/^\/api\/projects\/[^/]+\/people$/.test(path)) return ok({ id: rhea, inviteLink: 'https://ifc-production.example/#/invite/sample' });
  if (/^\/api\/invite\//.test(path)) return ok({ ok: true, personId: rhea });
  if (/^\/api\/people\/[^/]+$/.test(path) && method === 'PATCH') return ok(rec[path] || {});
  if (/^\/api\/callsheets\/[^/]+$/.test(path) && method === 'PATCH') return ok({ ok: true, data: body.data });
  if (/^\/api\/callsheets\/[^/]+\/publish$/.test(path)) return ok({ ok: true, version: 2, sent: 4, emailed: false, links: [{ name: 'Rhea Vance', email: 'rhea@example.test', link: 'https://ifc-production.example/#/c/sample' }], leftOff: 4 });
  if (/^\/api\/editor\/[^/]+\/presence$/.test(path)) return ok({ ok: true, others: [] });
  if (/^\/api\/editor\/[^/]+$/.test(path) && method === 'PUT') return ok({ ok: true, version: (body.baseVersion || 1) + 1, updatedAt: new Date().toISOString(), marks: [] });
  return ok({ ok: true, id: 'preview', code: 'A-1', letter: 'C' });
};
