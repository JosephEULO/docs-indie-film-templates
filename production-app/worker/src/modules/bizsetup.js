// Production business setup (module 'biz_setup'): when the script is done the app asks whether to prepare the project for
// pre-production; a yes opens LLC, EIN, project bank account and Wrapbook, one after the other. The producer does every
// filing and sign-up on the official sites. This keeps the step, the date and which papers are on hand, and nothing more.
import { json, readJson, HttpError, nowIso, today, cleanText, parseJson } from '../lib.js';
import { needProject, needModule, logStatement, ROLE_RANK } from '../access.js';
import { STEPS, PAPERS, STATES, STATUSES, looksLikeNumber, isDate } from '../../../web/src/lib/bizSetup.js';

const act = (asAdmin, action) => (asAdmin ? `admin_${action}` : action);

async function ctxFor(env, actor, projectId, need = 'viewer') {
  const ctx = await needProject(env, actor, projectId, need);
  await needModule(env, 'biz_setup', ctx.project.id);
  return ctx;
}

async function read(env, projectId) {
  const r = await env.DB.prepare(`select b.*, d.name as done_by, u.name as saved_by from biz_setups b left join users d on d.id = b.script_done_by left join users u on u.id = b.updated_by where b.project_id = ?1`).bind(projectId).first();
  return { scriptDoneAt: r?.script_done_at || null, scriptDoneBy: r?.done_by || '', answer: r?.answer || '', companyKind: r?.company_kind || '', companyName: r?.company_name || '', state: r?.state || '',
    steps: parseJson(r?.steps, {}), papers: parseJson(r?.papers, {}), version: r?.version || 0, updatedAt: r?.updated_at || null, updatedByName: r?.saved_by || '' };
}

async function answerWith(env, ctx) {
  const rank = ctx.asAdmin ? 9 : ROLE_RANK[ctx.role];
  return json({ setup: await read(env, ctx.project.id), canEdit: rank >= ROLE_RANK.producer, canMark: rank >= ROLE_RANK.editor });
}

const ensure = (env, projectId) => env.DB.prepare('insert or ignore into biz_setups (project_id) values (?1)').bind(projectId);

async function getSetup({ env, actor, params }) { return answerWith(env, await ctxFor(env, actor, params.id)); }

/** "The script is done", or back to writing. Saying done again asks the question again, unless the answer was already yes. */
async function scriptDone({ env, request, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id, 'editor');
  const done = Boolean((await readJson(request)).done);
  await env.DB.batch([
    ensure(env, ctx.project.id),
    env.DB.prepare(`update biz_setups set script_done_at = ?2, script_done_by = ?3, answer = case when answer = 'yes' then 'yes' else '' end where project_id = ?1`).bind(ctx.project.id, done ? nowIso() : null, done ? actor.id : null),
    logStatement(env, { actor, studioId: ctx.project.studio_id, projectId: ctx.project.id, action: act(ctx.asAdmin, done ? 'script_marked_done' : 'script_reopened') }),
  ]);
  return answerWith(env, ctx);
}

/** The answer to "Do you want to prepare this for pre-production?" A yes also moves a project in Development on to Pre-production. */
async function answer({ env, request, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id, 'producer');
  const a = (await readJson(request)).answer;
  if (a !== 'yes' && a !== 'later') return json({ error: 'Answer yes or not yet.' }, 400);
  const moves = a === 'yes' && ctx.project.status === 'Development' && parseJson(ctx.project.phases, []).includes(1);
  await env.DB.batch([
    ensure(env, ctx.project.id),
    env.DB.prepare('update biz_setups set answer = ?2 where project_id = ?1').bind(ctx.project.id, a),
    ...(moves ? [env.DB.prepare(`update projects set status = 'Pre-production' where id = ?1 and status = 'Development'`).bind(ctx.project.id)] : []),
    logStatement(env, { actor, studioId: ctx.project.studio_id, projectId: ctx.project.id, action: act(ctx.asAdmin, a === 'yes' ? 'pre_production_started' : 'pre_production_later') }),
  ]);
  return answerWith(env, ctx);
}

/** Saves the company, a step or a paper. A save from an older copy gets 409 with the newer one. */
async function save({ env, request, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id, 'producer');
  const b = await readJson(request, 16 * 1024);
  await ensure(env, ctx.project.id).run();
  const s = await read(env, ctx.project.id);
  const changed = [];
  if ('companyKind' in b) { if (!['', 'film', 'existing'].includes(b.companyKind)) throw new HttpError(400, 'bad_company', 'Pick one of the two.'); s.companyKind = b.companyKind; changed.push('company'); }
  if ('companyName' in b) {
    if (looksLikeNumber(b.companyName)) throw new HttpError(400, 'no_numbers', 'That looks like an ID or account number. Type only the company\'s name; those numbers stay out of the app.');
    s.companyName = cleanText(b.companyName, 120); changed.push('name');
  }
  if ('state' in b) { if (b.state !== '' && !Object.hasOwn(STATES, b.state)) throw new HttpError(400, 'bad_state', 'Pick a state from the list.'); s.state = b.state; changed.push('state'); }
  if (b.step) {
    const step = STEPS.find((x) => x.id === b.step.id);
    if (!step || !Object.hasOwn(STATUSES, b.step.status)) throw new HttpError(400, 'bad_step', 'That step does not exist.');
    if (b.step.date && !isDate(b.step.date)) throw new HttpError(400, 'bad_date', 'Pick a real date.');
    const status = b.step.status;
    s.steps[step.id] = { status, date: status === 'todo' ? '' : b.step.date || (status === 'done' ? today() : '') };
    changed.push(`${step.id}: ${status}`);
  }
  if (b.paper) { if (!Object.hasOwn(PAPERS, b.paper.id)) throw new HttpError(400, 'bad_paper', 'That paper is not on the list.'); s.papers[b.paper.id] = Boolean(b.paper.on); changed.push(b.paper.id); }
  if (!changed.length) return answerWith(env, ctx);
  const base = Number.isInteger(b.baseVersion) ? Math.max(1, b.baseVersion) : s.version;
  const r = await env.DB.prepare(`update biz_setups set company_kind = ?3, company_name = ?4, state = ?5, steps = ?6, papers = ?7, version = version + 1, updated_by = ?8, updated_at = ?9 where project_id = ?1 and version = ?2`)
    .bind(ctx.project.id, base, s.companyKind, s.companyName, s.state, JSON.stringify(s.steps), JSON.stringify(s.papers), actor.id, nowIso()).run();
  if (!r.meta?.changes) return json({ error: 'Someone else changed this while you had it open. Here is the latest; make your change again.', code: 'conflict', setup: await read(env, ctx.project.id) }, 409);
  await logStatement(env, { actor, studioId: ctx.project.studio_id, projectId: ctx.project.id, action: act(ctx.asAdmin, 'business_setup_saved'), detail: { changed } }).run();
  return answerWith(env, ctx);
}

export const bizSetupRoutes = [
  { method: 'GET', path: '/api/projects/:id/business', handler: getSetup },
  { method: 'PATCH', path: '/api/projects/:id/business', handler: save },
  { method: 'PUT', path: '/api/projects/:id/business/script', handler: scriptDone },
  { method: 'PUT', path: '/api/projects/:id/business/answer', handler: answer },
];
