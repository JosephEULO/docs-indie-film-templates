// Who may see and change what.
// Studios are private to the owner and the teammates they add. Super Admins see and change everything,
// and every change a Super Admin makes in a studio that isn't theirs is written to the activity log.
import { HttpError, parseJson, nowIso } from './lib.js';

export const ROLE_RANK = { viewer: 1, editor: 2, producer: 3, owner: 4 };

export function requireUser(actor) {
  if (!actor) throw new HttpError(401, 'sign_in', 'Please sign in.');
  return actor;
}

/** The rule while Invite only is off (modules/entry.js decides while it is on): members can create studios.
 * Non-members can once they have paid access (or a Super Admin granted it). */
export function canCreateStudios(actor) {
  if (!actor) return false;
  if (actor.role === 'super_admin' || actor.source === 'community') return true;
  return Boolean(actor.paid_until && actor.paid_until > nowIso());
}

/** The asker's role in a studio: owner, producer, editor, viewer, 'admin' for a Super Admin, or null. */
export async function studioRole(env, actor, studioId) {
  if (!actor) return null;
  const row = await env.DB.prepare('select role from studio_members where studio_id = ?1 and user_id = ?2').bind(studioId, actor.id).first();
  if (row) return row.role;
  return actor.role === 'super_admin' ? 'admin' : null;
}

/** Throws unless the asker has at least `need` in the studio. A Super Admin always passes. */
export async function needStudio(env, actor, studioId, need = 'viewer') {
  requireUser(actor);
  const studio = await env.DB.prepare('select * from studios where id = ?1 and archived_at is null').bind(studioId).first();
  if (!studio) throw new HttpError(404, 'not_found', 'That studio does not exist.');
  const role = await studioRole(env, actor, studioId);
  if (!role) throw new HttpError(404, 'not_found', 'That studio does not exist.'); // private: don't say it exists
  if (role !== 'admin' && ROLE_RANK[role] < ROLE_RANK[need]) throw new HttpError(403, 'not_allowed', 'Your role in this studio can\'t do that.');
  return { studio, role, asAdmin: role === 'admin' };
}

export async function needProject(env, actor, projectId, need = 'viewer') {
  requireUser(actor);
  const project = await env.DB.prepare('select * from projects where id = ?1 and archived_at is null').bind(projectId).first();
  if (!project) throw new HttpError(404, 'not_found', 'That project does not exist.');
  const s = await needStudio(env, actor, project.studio_id, need);
  return { project, ...s };
}

/** A module is on for a project when it's on for the app and the project hasn't switched it off. */
export async function moduleOn(env, moduleId, projectId = null) {
  const app = await env.DB.prepare('select enabled from app_modules where id = ?1').bind(moduleId).first();
  if (!app || app.enabled !== 1) return false;
  if (!projectId) return true;
  const p = await env.DB.prepare('select enabled from project_modules where project_id = ?1 and module_id = ?2').bind(projectId, moduleId).first();
  return p ? p.enabled === 1 : true;
}

export async function needModule(env, moduleId, projectId = null) {
  if (!(await moduleOn(env, moduleId, projectId))) throw new HttpError(403, 'module_off', 'This part of the app is switched off.');
}

export function logStatement(env, { actor, studioId = null, projectId = null, action, detail = {} }) {
  return env.DB.prepare('insert into activity_log (actor_id, studio_id, project_id, action, detail) values (?1, ?2, ?3, ?4, ?5)')
    .bind(actor?.id ?? null, studioId, projectId, action, JSON.stringify(detail));
}

export async function log(env, entry) { await logStatement(env, entry).run(); }

export const projectSettings = (p) => parseJson(p.settings, {});
