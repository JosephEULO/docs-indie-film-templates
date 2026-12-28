// Reporting something or someone, blocking someone, and accepting the terms.
// Apple (guideline 1.2) and Google (user-generated content) both ask for these where people see each other's words.
//   Reporting: anyone who can see the thing can report it. Super Admins get the list and close each one.
//   Blocking: the blocked person's comments are hidden from whoever blocked them, and they can't add them to a studio or
//   a project. Work already shared goes on. Nobody is told they were blocked.
//   Terms: with the switch on and a version published, a signed-in person has to accept it before they add or change
//   anything. Reading, signing out and deleting the account always work.
import { json, readJson, HttpError, nowIso, newId, sha256Hex, underLimit, cleanText } from '../lib.js';
import { requireUser, needStudio, needProject, needModule, moduleOn, logStatement } from '../access.js';
import { queueMail, flushOutbox, emailReady, appLink } from '../mail.js';

export const REASONS = {
  harassment: 'Harassment or bullying', hate: 'Hate', sexual: 'Sexual content', child_safety: 'A child may be at risk',
  violence: 'Threats or violence', private_info: 'Someone\'s private details', stolen_work: 'Work used without permission',
  spam: 'Spam', other: 'Something else',
};
const OUTCOMES = ['removed', 'warned', 'nothing_wrong'];

function needAdmin(actor) {
  requireUser(actor);
  if (actor.role !== 'super_admin') throw new HttpError(403, 'not_allowed', 'Only Super Admins can open this.');
}
const gone = () => new HttpError(404, 'not_found', 'That isn\'t there any more.');

/** Two people who share a studio team or a project can see each other. */
const together = (env, a, b) => env.DB.prepare(`with places as (
    select studio_id, user_id from studio_members where user_id in (?1, ?2)
    union select x.studio_id, p.user_id from people p join projects x on x.id = p.project_id where p.user_id in (?1, ?2))
  select a.studio_id from places a join places b on b.studio_id = a.studio_id where a.user_id = ?1 and b.user_id = ?2 limit 1`).bind(a, b).first();

/** What is being reported, checked against what the asker can see. A thing they can't see answers like a missing one. */
async function target(env, actor, kind, id) {
  if (kind === 'person') {
    const u = await env.DB.prepare('select id, name from users where id = ?1').bind(id).first();
    if (!u || u.id === actor.id || !(await together(env, actor.id, u.id))) throw gone();
    return { about: u.id, studioId: null, excerpt: u.name };
  }
  if (kind === 'studio') { const { studio } = await needStudio(env, actor, id); return { about: studio.owner_id, studioId: studio.id, excerpt: studio.name }; }
  if (kind === 'project') {
    // Cast and crew only see their own page on it, and can still report it.
    const on = await env.DB.prepare('select x.* from projects x join people p on p.project_id = x.id where x.id = ?1 and p.user_id = ?2 and x.archived_at is null limit 1').bind(id, actor.id).first();
    const project = on ?? (await needProject(env, actor, id)).project;
    return { about: project.created_by, studioId: project.studio_id, excerpt: project.title };
  }
  if (kind === 'story') {
    const i = await env.DB.prepare('select studio_id, created_by, title, body from story_items where id = ?1').bind(id).first();
    if (!i) throw gone();
    await needStudio(env, actor, i.studio_id);
    return { about: i.created_by, studioId: i.studio_id, excerpt: `${i.title}: ${i.body}` };
  }
  if (kind === 'comment') {
    const c = await env.DB.prepare('select c.body, c.author_id, d.project_id from editor_comments c join editor_docs d on d.id = c.doc_id where c.id = ?1').bind(Number(id) || 0).first();
    if (!c) throw gone();
    const { project } = await needProject(env, actor, c.project_id);
    return { about: c.author_id, studioId: project.studio_id, excerpt: c.body };
  }
  throw new HttpError(400, 'bad_kind', 'That can\'t be reported here.');
}

async function report({ env, request, actor }) {
  requireUser(actor);
  await needModule(env, 'safety');
  const b = await readJson(request);
  if (!Object.hasOwn(REASONS, String(b.reason))) return json({ error: 'Pick what\'s wrong.' }, 400);
  const id = String(b.id ?? '');
  const t = await target(env, actor, b.kind, id);
  if (!(await underLimit(env, 'report', await sha256Hex(actor.id), 20, 50))) throw new HttpError(429, 'slow_down', 'You\'ve sent a lot of reports. Try again later.');
  const row = await env.DB.prepare(`insert or ignore into content_reports (id, reporter_id, kind, target_id, about_user_id, studio_id, reason, note, excerpt, created_at)
    values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10) returning id`)
    .bind(newId(), actor.id, b.kind, id, t.about, t.studioId, b.reason, cleanText(b.note, 1000), cleanText(t.excerpt, 300), nowIso()).first();
  if (row) await tellAdmins(env, row.id, b.reason);
  return json({ ok: true, already: !row });   // the same thing reported twice is one report
}

async function tellAdmins(env, id, reason) {
  if (!(await emailReady(env))) return;
  const admins = (await env.DB.prepare(`select id, email from users where role = 'super_admin'`).all()).results;
  for (const a of admins) {
    await queueMail(env, { to: a.email, kind: 'report', dedupeKey: `report:${id}:${a.id}`, subject: `${reason === 'child_safety' ? 'Urgent report' : 'New report'}: ${REASONS[reason]}`,
      body: `Someone reported something in Indie Film Studio. Look at it in Super Admin: ${appLink(env, '/admin')}` });
  }
  await flushOutbox(env, 5);
}

export async function reportsOpen(env) {
  try { return (await env.DB.prepare(`select count(*) as n from content_reports where status = 'open'`).first())?.n ?? 0; } catch { return 0; }
}

/** Works with the switch off too, so reports already made still get an answer. A child's safety comes first. */
async function listReports({ env, actor }) {
  needAdmin(actor);
  let rows;
  try {
    rows = (await env.DB.prepare(`select r.*, a.name as reporter, u.name as about, s.name as studio from content_reports r join users a on a.id = r.reporter_id
      left join users u on u.id = r.about_user_id left join studios s on s.id = r.studio_id
      order by r.status = 'closed', r.reason <> 'child_safety', case when r.status = 'open' then r.created_at end, r.closed_at desc limit 200`).all()).results;
  } catch { return json({ reports: [], reasons: REASONS }); }
  return json({ reasons: REASONS, reports: rows.map((r) => ({ id: r.id, kind: r.kind, targetId: r.target_id, reason: r.reason, note: r.note, excerpt: r.excerpt, status: r.status, outcome: r.outcome,
    reporter: { id: r.reporter_id, name: r.reporter }, about: r.about_user_id ? { id: r.about_user_id, name: r.about } : null, studio: r.studio_id ? { id: r.studio_id, name: r.studio } : null,
    createdAt: r.created_at, closedAt: r.closed_at })) });
}

/** Closing clears the reported words and the note. "Removed" takes a reported comment away; anything else is removed where it lives. */
async function closeReport({ env, request, actor, params }) {
  needAdmin(actor);
  const b = await readJson(request);
  if (!OUTCOMES.includes(b.outcome)) return json({ error: 'Pick what you did about it.' }, 400);
  const r = await env.DB.prepare(`select * from content_reports where id = ?1 and status = 'open'`).bind(params.id).first();
  if (!r) return json({ error: 'That report is already closed.' }, 404);
  await env.DB.batch([
    env.DB.prepare(`update content_reports set status = 'closed', outcome = ?2, excerpt = '', note = '', closed_at = ?3, closed_by = ?4 where id = ?1`).bind(r.id, b.outcome, nowIso(), actor.id),
    ...(r.kind === 'comment' && b.outcome === 'removed' ? [env.DB.prepare(`update editor_comments set body = '(Comment removed)', quote = '' where id = ?1`).bind(Number(r.target_id))] : []),
    logStatement(env, { actor, studioId: r.studio_id, action: 'admin_report_closed', detail: { report: r.id, kind: r.kind, outcome: b.outcome } }),
  ]);
  return json({ ok: true });
}

// --- Blocking ------------------------------------------------------------------------------------------------

/** The people this person blocked. Empty while the switch is off or the table isn't there. */
export async function blockedBy(env, userId) {
  try {
    if (!(await moduleOn(env, 'safety'))) return new Set();
    return new Set((await env.DB.prepare('select blocked_id from user_blocks where user_id = ?1').bind(userId).all()).results.map((r) => r.blocked_id));
  } catch { return new Set(); }
}

/** Stops someone from adding a person who blocked them. Super Admins pass. */
export async function refuseIfBlocked(env, actor, email) {
  if (actor.role === 'super_admin') return;
  const them = await env.DB.prepare('select id from users where email = ?1').bind(email).first();
  if (them && (await blockedBy(env, them.id)).has(actor.id)) throw new HttpError(403, 'cant_add', 'That person can\'t be added.');
}

/** Comments as this reader should get them: a blocked person's words and name are left out, the thread stays whole. */
export async function hideBlocked(env, userId, comments) {
  const blocked = await blockedBy(env, userId);
  if (!blocked.size) return comments;
  return comments.map((c) => (blocked.has(c.author_id) ? { ...c, body: '', quote: '', author_name: '', hidden: true } : c));
}

async function listBlocks({ env, actor }) {
  requireUser(actor);
  await needModule(env, 'safety');
  const rows = (await env.DB.prepare('select u.id, u.name, b.created_at from user_blocks b join users u on u.id = b.blocked_id where b.user_id = ?1 order by b.created_at desc').bind(actor.id).all()).results;
  return json({ blocked: rows.map((r) => ({ id: r.id, name: r.name, since: r.created_at })) });
}

async function block({ env, actor, params }) {
  requireUser(actor);
  await needModule(env, 'safety');
  if (params.userId === actor.id) return json({ error: 'You can\'t block yourself.' }, 400);
  if (!(await together(env, actor.id, params.userId))) throw gone();
  await env.DB.prepare('insert or ignore into user_blocks (user_id, blocked_id) values (?1, ?2)').bind(actor.id, params.userId).run();
  return json({ ok: true });
}

async function unblock({ env, actor, params }) {
  requireUser(actor);
  await needModule(env, 'safety');
  await env.DB.prepare('delete from user_blocks where user_id = ?1 and blocked_id = ?2').bind(actor.id, params.userId).run();
  return json({ ok: true });
}

// --- Terms ---------------------------------------------------------------------------------------------------

/** The version in force and whether this person accepted it. Null while the switch is off or nothing is published. */
async function termsState(env, userId) {
  try {
    if (!(await moduleOn(env, 'terms'))) return null;
    const v = await env.DB.prepare(`select v.*, a.accepted_at from terms_versions v left join terms_accepted a on a.version = v.version and a.user_id = ?1
      order by v.published_at desc, v.version desc limit 1`).bind(userId).first();
    return v ? { version: v.version, termsUrl: v.terms_url, privacyUrl: v.privacy_url, acceptedAt: v.accepted_at } : null;
  } catch { return null; }
}

// Always open: signing in and out, the terms themselves, deleting the account, reports, blocks, a Super Admin's own pages.
const TERMS_FREE = [/^\/api\/auth\//, /^\/api\/me\/(terms|deletion|blocks)(\/|$)/, /^\/api\/reports$/, /^\/api\/admin(\/|$)/];

/** Called for every request that changes something. */
export async function needTerms(env, actor, method, pathname) {
  if (!actor || method === 'GET' || TERMS_FREE.some((re) => re.test(pathname))) return;
  const t = await termsState(env, actor.id);
  if (t && !t.acceptedAt) throw new HttpError(403, 'terms_needed', 'Read and accept the terms first.');
}

async function myTerms({ env, actor }) {
  requireUser(actor);
  return json({ terms: await termsState(env, actor.id) });
}

async function acceptTerms({ env, request, actor }) {
  requireUser(actor);
  const b = await readJson(request);
  const t = await termsState(env, actor.id);
  if (!t) return json({ error: 'There is nothing to accept right now.' }, 404);
  if (b.accept !== true || b.version !== t.version) return json({ error: 'The terms changed. Read the new ones first.', code: 'terms_changed', terms: t }, 409);
  await env.DB.prepare('insert or ignore into terms_accepted (user_id, version, accepted_at) values (?1, ?2, ?3)').bind(actor.id, t.version, nowIso()).run();
  return json({ ok: true });
}

/** Publishing a version asks everyone to accept it again. */
async function publishTerms({ env, request, actor }) {
  needAdmin(actor);
  const b = await readJson(request);
  const link = (u) => (/^https:\/\/[^\s"'<>]{4,300}$/.test(String(u ?? '')) ? String(u) : null);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.version ?? ''))) return json({ error: 'Use the date of the terms as the version, like 2027-01-15.' }, 400);
  if (!link(b.termsUrl) || !link(b.privacyUrl)) return json({ error: 'Add full https links to the terms and the privacy policy.' }, 400);
  const row = await env.DB.prepare('insert or ignore into terms_versions (version, terms_url, privacy_url, published_by, published_at) values (?1, ?2, ?3, ?4, ?5) returning version')
    .bind(b.version, link(b.termsUrl), link(b.privacyUrl), actor.id, nowIso()).first();
  if (!row) return json({ error: 'That version is already published. A change needs a new date.' }, 409);
  await logStatement(env, { actor, action: 'admin_terms_published', detail: { version: b.version } }).run();
  return json({ ok: true });
}

export const safetyRoutes = [
  { method: 'POST', path: '/api/reports', handler: report },
  { method: 'GET', path: '/api/admin/reports', handler: listReports },
  { method: 'POST', path: '/api/admin/reports/:id/close', handler: closeReport },
  { method: 'GET', path: '/api/me/blocks', handler: listBlocks },
  { method: 'PUT', path: '/api/me/blocks/:userId', handler: block },
  { method: 'DELETE', path: '/api/me/blocks/:userId', handler: unblock },
  { method: 'GET', path: '/api/me/terms', handler: myTerms },
  { method: 'POST', path: '/api/me/terms', handler: acceptTerms },
  { method: 'POST', path: '/api/admin/terms', handler: publishTerms },
];
