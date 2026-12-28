// The slate (module 'slate'). The device keeps every take first and sends it when there's a signal, so the same take can arrive twice, late
// or from two devices: it's saved by its own id, and the copy changed last stays. Nothing is ever deleted, only marked as taken back.
import { json, readJson, parseJson } from '../lib.js';
import { needProject, needModule } from '../access.js';
import { note } from '../together.js';
import { setupsOf } from './production.js';
import { SIGNED_STATUSES } from '../delivery.js';
import { cleanTake, LIMITS } from '../../../web/src/lib/slate.js';

async function ctxFor(env, actor, id) { const ctx = await needProject(env, actor, id, 'editor'); await needModule(env, 'slate', ctx.project.id); await needModule(env, 'shots', ctx.project.id); return ctx; }
const takeRow = (r) => ({ id: r.id, shotId: r.shot_id, scene: r.scene, shot: r.shot, take: r.take, rolls: parseJson(r.rolls, {}), sound: r.sound, who: parseJson(r.who, []), mark: r.mark, note: r.note, day: r.day, at: r.slated_at, gone: r.gone === 1, changedAt: r.changed_at });
export async function takesFor(env, projectId) { return (await env.DB.prepare('select * from slate_takes where project_id = ?1 order by slated_at').bind(projectId).all()).results.map(takeRow); }

/** Everything the slate needs for the whole shoot in one read, so the device can go somewhere with no signal afterwards. */
async function getSlate({ env, actor, params }) {
  const { project } = await ctxFor(env, actor, params.id); const id = project.id; const all = (sql) => env.DB.prepare(sql).bind(id).all().then((r) => r.results);
  const [takes, setups, scenes, people, days] = await Promise.all([takesFor(env, id), setupsOf(env, id), all('select number, heading, int_ext, time_of_day, characters from scenes where project_id = ?1 order by position'), all(`select kind, name, role from people where project_id = ?1 and status in (${SIGNED_STATUSES.map((s) => `'${s}'`).join(', ')}) order by created_at`), all('select id, day_number, shoot_date from call_sheets where project_id = ?1 order by day_number')]);
  const job = (re) => people.find((p) => p.kind === 'crew' && re.test(p.role))?.name ?? '';
  return json({ title: project.title, director: job(/^(co-?)?director$/i), dp: job(/director of photography|cinematographer|^d\.?p\.?$/i), takes, setups, scenes: scenes.map((s) => ({ number: s.number, heading: s.heading, intExt: s.int_ext, time: s.time_of_day, characters: parseJson(s.characters, []) })),
    cast: people.filter((p) => p.kind === 'actor').map((p) => ({ name: p.name, character: p.role })), days: days.map((d) => ({ id: d.id, day: d.day_number, date: d.shoot_date })) });
}
async function saveSlate({ env, request, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id); const id = ctx.project.id; const b = await readJson(request, 1024 * 1024); const takes = (Array.isArray(b.takes) ? b.takes : []).slice(0, LIMITS.takes).map(cleanTake).filter(Boolean);
  const stmts = takes.map((t) => env.DB.prepare(`insert into slate_takes (id, project_id, shot_id, scene, shot, take, rolls, sound, who, mark, note, day, slated_at, gone, changed_at, by_user) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)
    on conflict (id) do update set take = excluded.take, rolls = excluded.rolls, sound = excluded.sound, who = excluded.who, mark = excluded.mark, note = excluded.note, gone = excluded.gone, changed_at = excluded.changed_at where slate_takes.project_id = excluded.project_id and excluded.changed_at > slate_takes.changed_at`)
    .bind(t.id, id, t.shotId, t.scene, t.shot, t.take, JSON.stringify(t.rolls), t.sound, JSON.stringify(t.who), t.mark, t.note, t.day, t.at, t.gone ? 1 : 0, t.changedAt, actor.id));
  // "Got it" on the slate ticks the shot off the shot list.
  for (const [shot, done] of Object.entries(b.done && typeof b.done === 'object' ? b.done : {}).slice(0, 200)) stmts.push(env.DB.prepare('update shots set done = ?3 where id = ?1 and setup_id in (select id from setups where project_id = ?2)').bind(String(shot), id, done ? 1 : 0));
  for (let i = 0; i < stmts.length; i += 90) await env.DB.batch(stmts.slice(i, i + 90)); if (takes.length) await note(env, ctx, actor, 'takes_slated');
  return json({ ok: true, takes: await takesFor(env, id) });
}

export const slateRoutes = [{ method: 'GET', path: '/api/projects/:id/slate', handler: getSlate }, { method: 'PUT', path: '/api/projects/:id/slate', handler: saveSlate }];
