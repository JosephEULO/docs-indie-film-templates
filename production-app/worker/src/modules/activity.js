// The activity log (module 'activity_log'): everything done in the app, by studio and by account, for Super Admins only. Studios keep
// the list each project already has. What's worth hearing about without looking (activity.js, NEWS) is counted from the last entry read.
import { json, readJson, HttpError, nowIso, parseJson } from '../lib.js';
import { requireUser, needModule, moduleOn } from '../access.js';
import { actionsOf, KINDS, NEWS } from '../../../web/src/lib/activity.js';

const PAGE = 60; const NEW_DAYS = 14;   // before their first look, new means the last two weeks
const quoted = (names) => names.map((n) => `'${n}'`).join(', ');   // names from our own list, never from a request
const COLS = `a.id, a.action, a.detail, a.at, a.actor_id, a.studio_id, a.project_id, u.name as actor_name, s.name as studio_name, p.title as project_title, t.name as about_name`;
const FROM = `from activity_log a left join users u on u.id = a.actor_id left join studios s on s.id = a.studio_id left join projects p on p.id = a.project_id
  left join users t on t.id = json_extract(a.detail, '$.userId')`;
// What was done to an account by someone else. These entries name it by its address, or by its id.
const ABOUT = ['admin_user_changed', 'admin_access_invited', 'admin_access_invite_cancelled', 'admin_access_let_in', 'admin_access_dismiss', 'admin_access_remove', 'teammate_added', 'admin_added_teammate', 'teammate_removed', 'admin_removed_teammate'];
const rowOf = (r) => ({ ...r, detail: parseJson(r.detail, {}) });

function needAdmin(actor) {
  requireUser(actor);
  if (actor.role !== 'super_admin') throw new HttpError(403, 'not_allowed', 'Only Super Admins can open this.');
}
async function fresh(env, actor) {
  const seen = await env.DB.prepare('select last_id from activity_seen where user_id = ?1').bind(actor.id).first();
  return { sql: `a.action in (${quoted(NEWS)}) and a.actor_id is not ?1 and ${seen ? 'a.id > ?2' : 'a.at > ?2'}`, bind: [actor.id, seen ? seen.last_id : nowIso(-NEW_DAYS * 86400e3)] };
}
const news = async (env, actor) => { const f = await fresh(env, actor); return (await env.DB.prepare(`select ${COLS} ${FROM} where ${f.sql} order by a.id desc limit 50`).bind(...f.bind).all()).results.map(rowOf); };

/** For their dashboard and the count beside Super Admin: how many, and the newest one. Nothing while it's switched off. */
export async function activityNews(env, actor) {
  if (actor.role !== 'super_admin' || !(await moduleOn(env, 'activity_log'))) return null;
  const rows = await news(env, actor); return { n: rows.length, latest: rows[0] ?? null };
}

async function readLog({ env, actor, url }) {
  needAdmin(actor); await needModule(env, 'activity_log');
  const q = (k) => url.searchParams.get(k) || ''; const where = []; const bind = []; const v = (x) => `?${bind.push(x)}`;
  if (q('studio')) where.push(`a.studio_id = ${v(q('studio'))}`);
  if (q('person')) {
    const u = await env.DB.prepare('select id, email from users where id = ?1').bind(q('person')).first(); if (!u) throw new HttpError(404, 'not_found', 'That account doesn\'t exist.');
    const id = v(u.id); const email = v(u.email);
    where.push(`(a.actor_id = ${id} or (a.action in (${quoted(ABOUT)}) and (json_extract(a.detail, '$.userId') = ${id} or ${email} in (json_extract(a.detail, '$.user'), json_extract(a.detail, '$.person'), json_extract(a.detail, '$.email')))))`);
  }
  if (KINDS.some(([k]) => k === q('kind'))) where.push(`a.action in (${quoted(actionsOf(q('kind')))})`);
  const before = Number(q('before')); if (before > 0) where.push(`a.id < ${v(before)}`);
  const rows = (await env.DB.prepare(`select ${COLS} ${FROM} ${where.length ? `where ${where.join(' and ')}` : ''} order by a.id desc limit ${PAGE + 1}`).bind(...bind).all()).results;
  const first = !where.length;
  return json({ rows: rows.slice(0, PAGE).map(rowOf), more: rows.length > PAGE, ...(first ? { news: await news(env, actor), newest: rows[0]?.id ?? 0 } : {}) });
}

/** They've looked: what was new up to here isn't any more. It never moves back. */
async function markSeen({ env, request, actor }) {
  needAdmin(actor); await needModule(env, 'activity_log');
  const { upTo } = await readJson(request); if (!Number.isInteger(upTo) || upTo < 0) return json({ error: 'Say how far they\'ve read.' }, 400);
  const top = (await env.DB.prepare('select max(id) as id from activity_log').first())?.id ?? 0;
  await env.DB.prepare('insert into activity_seen (user_id, last_id, at) values (?1, ?2, ?3) on conflict (user_id) do update set last_id = max(last_id, excluded.last_id), at = excluded.at').bind(actor.id, Math.min(upTo, top), nowIso()).run();
  return json({ ok: true });
}

export const activityRoutes = [
  { method: 'GET', path: '/api/admin/log', handler: readLog },
  { method: 'PUT', path: '/api/admin/log/seen', handler: markSeen },
];
