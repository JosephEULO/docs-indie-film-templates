// Something two people can write at once: one row for a project, a few JSON or number columns, and a version. Floor plans, storyboards and
// the two budgets are all kept this way. The app puts two people's changes together (see mergeFields in web/src/lib/storyPlan.js).
import { json, nowIso, parseJson } from './lib.js';

export const rowOf = (env, table, id) => env.DB.prepare(`select t.*, u.name as by_name from ${table} t left join users u on u.id = t.updated_by where t.project_id = ?1`).bind(id).first();
export const viewOf = (rules, r) => ({ ...Object.fromEntries(rules.FIELDS.map((k) => [k, Array.isArray(rules.EMPTY[k]) ? parseJson(r?.[k], []) : r?.[k] ?? rules.EMPTY[k]])), version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedByName: r?.by_name ?? '' });

const act = (asAdmin, action) => (asAdmin ? `admin_${action}` : action);
/** Saves only the parts that were sent. Someone else's newer version comes back with a 409, and the app puts the two together. */
export async function save(env, { table, rules, part, clean, said }, ctx, actor, b) {
  const { project } = ctx; const f = clean(b); const keys = Object.keys(f); if (!keys.length) return json({ ok: true, [part]: viewOf(rules, await rowOf(env, table, project.id)) });
  const was = await rowOf(env, table, project.id); const from = Number.isInteger(b.baseVersion) ? b.baseVersion : was?.version ?? 0; const vals = keys.map((k) => (Array.isArray(f[k]) ? JSON.stringify(f[k]) : f[k]));
  const stmt = was
    ? env.DB.prepare(`update ${table} set ${keys.map((k, i) => `${k} = ?${i + 3}`).join(', ')}, version = version + 1, updated_by = ?${keys.length + 3}, updated_at = ?${keys.length + 4} where project_id = ?1 and version = ?2`).bind(project.id, from, ...vals, actor.id, nowIso())
    : env.DB.prepare(`insert or ignore into ${table} (project_id, ${keys.join(', ')}, updated_by) select ?1, ${keys.map((_, i) => `?${i + 3}`).join(', ')}, ?${keys.length + 3} where ?2 = 0`).bind(project.id, from, ...vals, actor.id);
  if (!(await stmt.run()).meta?.changes) return json({ error: 'Someone else changed this while you were working on it.', code: 'conflict', [part]: viewOf(rules, await rowOf(env, table, project.id)) }, 409);
  await note(env, ctx, actor, said); return json({ ok: true, [part]: viewOf(rules, await rowOf(env, table, project.id)) });
}
/** It's saved on every move, so an hour of work is one line in the log. */
export const note = (env, { project, asAdmin }, actor, action) => env.DB.prepare(`insert into activity_log (actor_id, studio_id, project_id, action, detail) select ?1, ?2, ?3, ?4, '{}' where not exists (select 1 from activity_log where actor_id = ?1 and project_id = ?3 and action = ?4 and at > ?5)`)
  .bind(actor.id, project.studio_id, project.id, act(asAdmin, action), nowIso(-3600e3)).run();
