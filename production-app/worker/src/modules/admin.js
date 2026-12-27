// Super Admin: every studio, every user, the app-wide module switches and the activity log.
// Plus the daily reminder run (delivery deadlines, unsigned memos, guardians).
import { json, readJson, HttpError, nowIso, today, parseJson } from '../lib.js';
import { requireUser, log } from '../access.js';
import { queueMail, flushOutbox, appLink } from '../mail.js';
import { deliveryPlan, loadEvents, PRODUCER_CHECKPOINTS, PERSON_CHECKPOINTS } from '../delivery.js';

function needAdmin(actor) {
  requireUser(actor);
  if (actor.role !== 'super_admin') throw new HttpError(403, 'not_allowed', 'Only Super Admins can open this.');
}

async function overview({ env, actor }) {
  needAdmin(actor);
  const [users, modules, studios, activity] = await Promise.all([
    env.DB.prepare('select id, email, name, source, role, paid_until, created_at, last_seen_at from users order by created_at desc limit 500').all(),
    env.DB.prepare('select * from app_modules order by rowid').all(),
    env.DB.prepare(`select s.id, s.name, u.name as owner_name, (select count(*) from projects p where p.studio_id = s.id) as projects,
      (select count(*) from studio_members m where m.studio_id = s.id) as team from studios s join users u on u.id = s.owner_id where s.archived_at is null order by s.created_at desc`).all(),
    env.DB.prepare(`select a.action, a.detail, a.at, a.studio_id, a.project_id, u.name as actor_name from activity_log a left join users u on u.id = a.actor_id order by a.id desc limit 200`).all(),
  ]);
  return json({ users: users.results, modules: modules.results.map((m) => ({ ...m, enabled: m.enabled === 1 })), studios: studios.results,
    activity: activity.results.map((r) => ({ ...r, detail: parseJson(r.detail, {}) })) });
}

async function setModule({ env, request, actor, params }) {
  needAdmin(actor);
  const b = await readJson(request);
  const m = await env.DB.prepare('select * from app_modules where id = ?1').bind(params.id).first();
  if (!m) return json({ error: 'No such module.' }, 404);
  if (m.phase === 'core') return json({ error: 'The core can\'t be switched off.' }, 400);
  await env.DB.prepare('update app_modules set enabled = ?2, updated_at = ?3 where id = ?1').bind(m.id, b.enabled ? 1 : 0, nowIso()).run();
  await log(env, { actor, action: 'admin_app_module', detail: { module: m.id, enabled: Boolean(b.enabled) } });
  return json({ ok: true });
}

async function updateUser({ env, request, actor, params }) {
  needAdmin(actor);
  const b = await readJson(request);
  const u = await env.DB.prepare('select * from users where id = ?1').bind(params.id).first();
  if (!u) return json({ error: 'No such user.' }, 404);
  if ('role' in b) {
    if (u.id === actor.id && b.role !== 'super_admin') return json({ error: 'You can\'t remove your own Super Admin access.' }, 400);
    await env.DB.prepare('update users set role = ?2 where id = ?1').bind(u.id, b.role === 'super_admin' ? 'super_admin' : 'user').run();
  }
  if ('paidUntil' in b) {
    const v = b.paidUntil && /^\d{4}-\d{2}-\d{2}$/.test(b.paidUntil) ? `${b.paidUntil}T23:59:59.000Z` : null;
    await env.DB.prepare('update users set paid_until = ?2 where id = ?1').bind(u.id, v).run();
  }
  await log(env, { actor, action: 'admin_user_changed', detail: { user: u.email, ...b } });
  return json({ ok: true });
}

const what = (it) => (it.label.startsWith('Work copy') ? 'footage and scenes' : it.label === 'Final film' ? 'final film' : it.kind === 'scenes' ? 'scenes' : 'copy');

/** Daily: queue reminders that are due today, then send what's waiting (if email is on). */
export async function runReminders(env) {
  const day = today();
  const projects = (await env.DB.prepare('select * from projects where archived_at is null').all()).results;
  let queued = 0;
  for (const project of projects) {
    const events = await loadEvents(env, project.id);
    const people = (await env.DB.prepare(`select * from people where project_id = ?1 and status in ('Signed', 'Wrapped')`).bind(project.id).all()).results;
    const producers = (await env.DB.prepare(`select u.email from studio_members m join users u on u.id = m.user_id where m.studio_id = ?1 and m.role in ('owner', 'producer')`).bind(project.studio_id).all()).results;
    for (const p of people) {
      const deliveries = (await env.DB.prepare('select * from deliveries where person_id = ?1').bind(p.id).all()).results;
      const plan = deliveryPlan(p, project, events, deliveries, day);
      for (const it of plan.items) {
        if (!it.due || it.deliveredAt) continue;
        const left = it.daysLeft;
        if (PRODUCER_CHECKPOINTS.includes(left)) {
          for (const pr of producers) {
            await queueMail(env, { to: pr.email, kind: 'reminder', dedupeKey: `due:${p.id}:${it.kind}:${it.due}:${left}:${pr.email}`,
              subject: `${left === 0 ? 'Due today' : `Due in ${left} days`}: ${p.name}'s ${what(it)} (${project.title})`,
              body: `${p.name}'s ${what(it)} for ${project.title} is ${it.expected ? 'expected to be ' : ''}due ${it.due}. Upload it from Cast & Crew: ${appLink(env, `/p/${project.id}/cast`)}` });
            queued++;
          }
        }
        // An expected date can still move, so the person only hears about a firm one.
        if (!it.expected && PERSON_CHECKPOINTS.includes(left)) {
          await queueMail(env, { to: p.email, kind: 'reminder', dedupeKey: `due-person:${p.id}:${it.kind}:${it.due}:${left}`,
            subject: `Your ${what(it)} from ${project.title} is due ${left === 0 ? 'today' : `in ${left} days`}`, body: `The producer's deadline to send you your ${what(it)} is ${it.due}.` });
          queued++;
        }
        // Crew: weekly reminders to the producer while a delivery is overdue (no revocation for crew).
        if (it.late && p.kind === 'crew' && (-left) % 7 === 0) {
          for (const pr of producers) await queueMail(env, { to: pr.email, kind: 'reminder', dedupeKey: `overdue:${p.id}:${it.kind}:${day}:${pr.email}`,
            subject: `Overdue: ${p.name}'s copy (${project.title})`, body: `${p.name}'s copy was due ${it.due}. Their work-for-hire and release stay in force; please deliver as soon as you can.` });
        }
      }
    }
  }
  const sent = await flushOutbox(env, 200);
  return { queued, sent };
}

async function runNow({ env, actor }) {
  needAdmin(actor);
  return json(await runReminders(env));
}

export const adminRoutes = [
  { method: 'GET', path: '/api/admin', handler: overview },
  { method: 'PUT', path: '/api/admin/modules/:id', handler: setModule },
  { method: 'PUT', path: '/api/admin/users/:id', handler: updateUser },
  { method: 'POST', path: '/api/admin/reminders', handler: runNow },
];
