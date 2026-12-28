// Casting and the union check (modules 'casting' and 'union_check'). Casting is one sheet for a film: the roles, the notice, everyone
// auditioning and what the team thought. The script, the character bible and the cast list are read where they are. It holds people's
// phone numbers and opinions about them, so it's for the ones who can edit the film. The union check is about money and the company, so
// it's for producers and owners. Nothing here is sent to anyone: not a notice, not an actor, and nothing about a film to the union.
import { json, readJson, HttpError, nowIso, parseJson } from '../lib.js';
import { needProject, needModule, moduleOn, logStatement } from '../access.js';
import { rowOf, save, viewOf } from '../together.js';
import { budgetTotals } from './budgets.js';
import * as C from '../../../web/src/lib/casting.js';
import * as U from '../../../web/src/lib/unionCheck.js';

const act = (asAdmin, action) => (asAdmin ? `admin_${action}` : action);
const CASTING = { table: 'castings', rules: C, part: 'casting', clean: C.cleanCasting, said: 'casting_changed' }; const CHECK = { table: 'union_checks', rules: U, part: 'check', clean: U.cleanCheck, said: 'union_check_changed' };
async function ctxFor(env, actor, id, module, need) { const ctx = await needProject(env, actor, id, need); await needModule(env, module, ctx.project.id); return ctx; }
const good = (clean, b) => { try { clean(b); } catch (e) { throw new HttpError(400, 'bad_answer', e.message); } };

/** The scenes with their words, for the sides, and who's in each one. */
async function scenesWith(env, id) {
  const [scenes, items] = (await env.DB.batch([env.DB.prepare('select id, number, heading, int_ext, location, time_of_day, eighths, characters, body from scenes where project_id = ?1 order by position').bind(id),
    env.DB.prepare("select b.scene_id, b.label from breakdown_items b join scenes s on s.id = b.scene_id where s.project_id = ?1 and b.category = 'cast' order by b.id").bind(id)])).map((r) => r.results);
  return scenes.map((s) => ({ ...s, characters: parseJson(s.characters, []), cast: items.filter((i) => i.scene_id === s.id).map((i) => i.label) }));
}
const storyOf = (env, id) => env.DB.prepare('select t.logline, t.minutes, t.people from story_plans t join story_items i on i.id = t.item_id where i.project_id = ?1 and i.archived_at is null order by i.created_at limit 1').bind(id).first();
const castOf = async (env, id) => (await env.DB.prepare("select id, name, email, role, status, union_status from people where project_id = ?1 and kind = 'actor' order by created_at").bind(id).all()).results.map((p) => ({ id: p.id, name: p.name, email: p.email, role: p.role, status: p.status, union: p.union_status === 'SAG-AFTRA' }));
const on = (env, id, ...m) => Promise.all(m.map((x) => moduleOn(env, x, id)));

async function getCasting({ env, actor, params }) {
  const { project } = await ctxFor(env, actor, params.id, 'casting', 'editor'); const id = project.id; const [script, story, plan, castOn, unionOn] = await on(env, id, 'script', 'story_dept', 'story_plan', 'cast', 'union_check');
  const [r, scenes, told, cast, studio, check] = await Promise.all([rowOf(env, 'castings', id), script ? scenesWith(env, id) : [], story && plan ? storyOf(env, id) : null, castOn ? castOf(env, id) : [], env.DB.prepare('select name from studios where id = ?1').bind(project.studio_id).first(), unionOn ? rowOf(env, 'union_checks', id) : null]);
  const d = parseJson(project.dates, {});
  return json({ casting: viewOf(C, r), scenes, people: parseJson(told?.people, []).map((p) => ({ name: p.name, about: p.about, want: p.want })), film: { title: project.title, type: project.type, studio: studio?.name ?? '', logline: told?.logline ?? '', dates: { start: d.shootStart || '', end: d.shootEnd || '' } },
    cast, castOn, unionOn, cleared: parseJson(check?.done, []).some((x) => x.id.endsWith(':cleared')), me: { id: actor.id, name: actor.name || actor.email }, canEdit: true });
}
async function saveCasting({ env, request, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id, 'casting', 'editor'); const b = await readJson(request, 1024 * 1024); good(C.cleanCasting, b);
  if (b.marks || b.tries) {
    // Nobody writes someone else's opinion. Theirs is kept as they left it, and goes only when the person it's about is taken off.
    const was = viewOf(C, await rowOf(env, 'castings', ctx.project.id)); const here = new Set((b.tries ?? was.tries).map((t) => t?.id)); const about = (m) => String(m?.id ?? '').split('|')[0]; const mine = (m) => String(m?.id ?? '') === `${about(m)}|${actor.id}`;
    b.marks = [...was.marks.filter((m) => !mine(m)), ...(b.marks ?? was.marks).filter(mine).map((m) => ({ ...m, by: actor.name || actor.email }))].filter((m) => here.has(about(m)));
  }
  return save(env, CASTING, ctx, actor, b);
}

/** The union actors already around the film: on the cast list, picked for a part, or reading for one. */
async function unionPeople(env, id) {
  const [castOn, castingOn] = await on(env, id, 'cast', 'casting'); const [cast, sheet] = await Promise.all([castOn ? castOf(env, id) : [], castingOn ? rowOf(env, 'castings', id) : null]); const now = sheet ? viewOf(C, sheet) : C.EMPTY;
  const out = cast.filter((p) => p.union).map((p) => ({ name: p.name, email: p.email, as: 'cast', role: p.role }));
  for (const t of now.tries.filter((x) => x.union === 'yes')) { if (t.email && out.some((p) => p.email.toLowerCase() === t.email.toLowerCase())) continue; const got = now.roles.find((r) => r.who === t.id); out.push({ name: t.name, email: t.email, as: got ? 'chosen' : 'reading', role: got?.name ?? now.roles.filter((r) => t.roles.includes(r.id)).map((r) => r.name).join(', ') }); }
  return out.map(({ name, as, role }) => ({ name, as, role }));
}
const pagesOf = async (env) => { const rows = (await env.DB.prepare('select * from union_pages').all()).results; return U.PAGES.map((p) => { const r = rows.find((x) => x.id === p.id); return { id: p.id, state: r?.state ?? '', triedAt: r?.tried_at ?? null, readAt: r?.read_at ?? null }; }); };
async function getCheck({ env, actor, params }) {
  const { project } = await ctxFor(env, actor, params.id, 'union_check', 'producer'); const id = project.id; const [two, story, plan] = await on(env, id, 'two_budgets', 'story_dept', 'story_plan'); const d = parseJson(project.dates, {});
  const [r, people, pages, budgets, told] = await Promise.all([rowOf(env, 'union_checks', id), unionPeople(env, id), pagesOf(env), two ? budgetTotals(env, project) : null, story && plan ? storyOf(env, id) : null]);
  return json({ check: viewOf(U, r), people, pages, budgets, minutes: told?.minutes ?? null, type: project.type, dates: { shootStart: d.shootStart || '', shootEnd: d.shootEnd || '' }, me: actor.name || actor.email, canEdit: true });
}
async function saveCheck({ env, request, actor, params }) { const ctx = await ctxFor(env, actor, params.id, 'union_check', 'producer'); const b = await readJson(request, 64 * 1024); good(U.cleanCheck, b); return save(env, CHECK, ctx, actor, b); }

const DAY = 864e5; const MOST = 3e6;
/** Opens a page the way anyone would, and says what it answered. Nothing about the film or the person goes with it. */
async function look(p) {
  const stop = new AbortController(); const t = setTimeout(() => stop.abort(), 12000);
  try { const r = await fetch(p.url, { headers: { Accept: 'text/html' }, signal: stop.signal }); if (!r.ok || !/html/i.test(r.headers.get('content-type') ?? '')) return 'unread'; return U.readPage(p, (await r.text()).slice(0, MOST)); } catch { return 'unread'; } finally { clearTimeout(t); }
}
/** Reads the union's pages again. They're the same for everyone, so a page that was read today isn't opened twice. */
async function checkPages({ env, actor, params }) {
  const { project, asAdmin } = await ctxFor(env, actor, params.id, 'union_check', 'producer'); const had = new Map((await pagesOf(env)).map((p) => [p.id, p])); const now = nowIso(); const old = (p) => { const x = had.get(p.id); return !x.triedAt || Date.parse(now) - Date.parse(x.triedAt) > (x.state === 'unread' ? DAY / 24 : DAY); };
  const due = U.PAGES.filter(old); const got = await Promise.all(due.map(async (p) => [p.id, await look(p)]));
  if (got.length) await env.DB.batch([...got.map(([id, state]) => env.DB.prepare("insert into union_pages (id, state, tried_at, read_at) values (?1, ?2, ?3, case when ?2 = 'unread' then null else ?3 end) on conflict (id) do update set state = case when excluded.state = 'unread' and union_pages.state <> 'unread' then union_pages.state else excluded.state end, tried_at = excluded.tried_at, read_at = coalesce(excluded.read_at, union_pages.read_at)").bind(id, state, now)),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'union_pages_checked'), detail: { changed: got.filter(([, s]) => s === 'changed').length } })]);
  return json({ ok: true, pages: await pagesOf(env), missed: got.filter(([, s]) => s === 'unread').length });
}

export const castingRoutes = [
  { method: 'GET', path: '/api/projects/:id/casting', handler: getCasting }, { method: 'PUT', path: '/api/projects/:id/casting', handler: saveCasting },
  { method: 'GET', path: '/api/projects/:id/union', handler: getCheck }, { method: 'PUT', path: '/api/projects/:id/union', handler: saveCheck }, { method: 'POST', path: '/api/projects/:id/union/pages', handler: checkPages },
];
