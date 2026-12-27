// Cast & Crew and their onboarding: invite, profile, deal memo, signing (with the guardian path for minors,
// cast and crew), production, delivery clocks, delivery, credit.
// Agreements are the Collective's PDFs (agreements.js), word for word. The app records the filled-in fields and each
// signature next to the exact file signed (its SHA-256); it never rewrites the agreement text.
import { json, readJson, HttpError, newId, nowIso, today, randomToken, sha256Hex, keyedHash, cleanText, cleanEmail, EMAIL_RE, parseJson, clientIp } from '../lib.js';
import { requireUser, needProject, needModule, logStatement, moduleOn } from '../access.js';
import { queueMail, flushOutbox, appLink, emailReady } from '../mail.js';
import { ACTOR_STANDARD, actorStandard, countsFromShootEnd, deliveryPlan, loadEvents, personState, shootEnd, SIGNED_STATUSES } from '../delivery.js';
import { cleanDelivery } from './studios.js';
import { cotGate, loadDefaults } from './cot.js';
import { DOCUMENTS, documentFor } from '../agreements.js';

const CREW_ROLES = ['Writer', 'Director', 'Producer', 'Cinematographer', 'Editor/Colorist', 'Sound Designer', 'Actor', 'PA', '1st AD', 'Grip/Electric',
  'Sound Mixer', 'Boom Op', 'HMU', '1st AC', 'Craft Services', 'Script Supervisor', 'Other'];
const ROLE_TYPES = ['Lead', 'Supporting', 'Background', 'Under-five'];
const COMP = ['ownership_equity', 'credit', 'deferred', 'profit', 'work_exchange', 'investment', 'day_rate'];

/** The deal memo's fields, cleaned. Computed: crew total contribution and the investment payout (total x 1.3). */
export function cleanDeal(kind, d) {
  const t = (k, n = 200) => cleanText(d?.[k], n);
  const num = (k) => { if (d?.[k] === null || d?.[k] === undefined || d?.[k] === '') return null; const v = Number(d[k]); return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null; };
  const out = {
    compensation: (Array.isArray(d?.compensation) ? d.compensation : []).filter((c) => COMP.includes(c)),
    equityPct: num('equityPct'), deferredAmount: num('deferredAmount'), profitPct: num('profitPct'), workExchange: t('workExchange', 400),
    payoutSchedule: ['quarterly', 'semi-annually', 'annually'].includes(d?.payoutSchedule) ? d.payoutSchedule : '',
    productionCompany: t('productionCompany'), producerName: t('producerName'), locations: t('locations', 300),
    jurisdictionState: t('jurisdictionState', 60), jurisdictionCounty: t('jurisdictionCounty', 60), ipOwner: t('ipOwner'),
    workCopyDate: /^\d{4}-\d{2}-\d{2}$/.test(d?.workCopyDate ?? '') ? d.workCopyDate : '',
  };
  if (/^\d{4}-\d{2}-\d{2}$/.test(d?.agreement ?? '')) out.agreement = d.agreement; // the version sent to them; the server sets it
  if (kind === 'crew') {
    Object.assign(out, {
      roles: (Array.isArray(d?.roles) ? d.roles : []).filter((r) => CREW_ROLES.includes(r)), scopeOfWork: t('scopeOfWork', 1000),
      laborValue: num('laborValue'), kitValue: num('kitValue'), creditAs: t('creditAs', 80), terminationDays: num('terminationDays'),
      arbitrationRules: t('arbitrationRules', 80),
    });
    out.totalContribution = Math.round(((out.laborValue || 0) + (out.kitValue || 0)) * 100) / 100;
    out.investmentPayout = Math.round(out.totalContribution * 1.3 * 100) / 100;
  } else {
    out.workCopyTimeframe = t('workCopyTimeframe', 80); // April 8, 2025 version only
    // The December 23, 2026 version's blanks (memo, and sections 1.1, 1.5 and 1.6).
    for (const k of Object.keys(ACTOR_STANDARD)) { const n = num(k); out[k] = n === null ? null : Math.max(1, Math.min(3650, Math.round(n))); }
    Object.assign(out, { deliverBy: ['email', 'portal'].includes(d?.deliverBy) ? d.deliverBy : '',
      fileQuality: t('fileQuality', 80) });
    out.dayRateLine = 'SAG-AFTRA Current Minimum Day Rate'; // as the memo prints it
  }
  return out;
}

async function loadContext(env, personId) {
  const person = await env.DB.prepare('select * from people where id = ?1').bind(personId).first();
  if (!person) throw new HttpError(404, 'not_found', 'That person is not on this project.');
  const project = await env.DB.prepare('select * from projects where id = ?1').bind(person.project_id).first();
  return { person, project };
}

async function enrich(env, person, project, eventsCache) {
  const events = eventsCache ?? await loadEvents(env, project.id);
  const deliveries = (await env.DB.prepare('select * from deliveries where person_id = ?1 order by id').bind(person.id).all()).results;
  const plan = deliveryPlan(person, project, events, deliveries, today());
  const state = personState(person, plan);
  return {
    id: person.id, kind: person.kind, name: person.name, email: person.email, phone: person.phone, role: person.role, roleType: person.role_type,
    department: person.department, unionStatus: person.union_status, isMember: person.is_member === 1, isMinor: person.is_minor === 1,
    guardianName: person.guardian_name, guardianEmail: person.guardian_email, linked: Boolean(person.user_id), storedStatus: person.status,
    ...state, profile: parseJson(person.profile, {}), deal: parseJson(person.deal, {}), credit: parseJson(person.credit, {}), callOffset: person.call_offset,
    agreementName: documentFor(person).name, memoComment: person.memo_comment, delivery: plan, deliveries,
  };
}

// --- Producer side -------------------------------------------------------------------------------------

async function listPeople({ env, actor, params }) {
  const { project } = await needProject(env, actor, params.id);
  await needModule(env, 'cast', project.id);
  const rows = (await env.DB.prepare('select * from people where project_id = ?1 order by kind, created_at').bind(project.id).all()).results;
  const events = await loadEvents(env, project.id);
  const people = [];
  for (const r of rows) people.push(await enrich(env, r, project, events));
  const counts = {
    toSign: people.filter((p) => ['Invited', 'Profile complete', 'Memo sent', 'Memo agreed', 'Awaiting countersign'].includes(p.status)).length,
    awaitingGuardian: people.filter((p) => p.status === 'Awaiting guardian').length,
    due30: people.filter((p) => p.delivery.items.some((i) => i.daysLeft !== null && i.daysLeft >= 0 && i.daysLeft <= 30)).length,
    overdue: people.filter((p) => p.side === 'Deadline missed' || p.side === 'Delivery overdue').length,
    creditsPending: people.filter((p) => ['Received', 'Credit submitted'].includes(p.status)).length,
  };
  const allEvents = (await env.DB.prepare('select e.*, u.name as by_name from project_events e left join users u on u.id = e.created_by where project_id = ?1 order by happened_on').bind(project.id).all()).results;
  return json({ people, counts, events: allEvents, shoot: shootEnd(project, events), today: today(), emailReady: await emailReady(env), documents: DOCUMENTS });
}

async function addPerson({ env, request, actor, params }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'editor');
  await needModule(env, 'cast', project.id);
  const b = await readJson(request);
  const kind = b.kind === 'crew' ? 'crew' : 'actor';
  const name = cleanText(b.name, 80);
  const email = cleanEmail(b.email);
  if (name.length < 2) return json({ error: 'Add their name.' }, 400);
  if (!EMAIL_RE.test(email)) return json({ error: 'Add their email address so they can get the invite.' }, 400);
  const dup = await env.DB.prepare('select 1 from people where project_id = ?1 and email = ?2 and kind = ?3').bind(project.id, email, kind).first();
  if (dup) return json({ error: 'They\'re already on this project.' }, 400);
  const id = newId();
  const token = randomToken(24);
  const member = await env.DB.prepare(`select 1 from users where email = ?1 and source = 'community'`).bind(email).first();
  const roleType = ROLE_TYPES.includes(b.roleType) ? b.roleType : '';
  // With Chain of Title on, the project's shared details (company, producer, governing law...) start the deal memo.
  // An actor's memo also starts with the project's standard delivery days.
  const start = { ...(kind === 'actor' ? actorStandard(project) : {}), ...((await moduleOn(env, 'cot', project.id)) ? await loadDefaults(env, project.id) : {}) };
  const deal = Object.keys(start).length ? JSON.stringify(cleanDeal(kind, start)) : '{}';
  await env.DB.batch([
    env.DB.prepare(`insert into people (id, project_id, kind, name, email, role, role_type, department, union_status, is_member, invite_token_hash, deal)
      values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`).bind(id, project.id, kind, name, email, cleanText(b.role, 80), roleType,
      cleanText(b.department || (kind === 'actor' ? 'Cast' : ''), 60), b.unionStatus === 'SAG-AFTRA' ? 'SAG-AFTRA' : 'Non-Union', member ? 1 : 0, await sha256Hex(token), deal),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_invited_person' : 'person_invited', detail: { name, kind } }),
  ]);
  const link = appLink(env, `/invite/${token}`);
  await queueMail(env, { to: email, kind: 'invite', subject: `You're invited to ${project.title}`,
    body: `${actor.name} invited you to join ${project.title} as ${b.role || (kind === 'actor' ? 'cast' : 'crew')}.\n\nOpen this link to set up your profile and see your deal memo: ${link}\n\nSign in with this email address (${email}).` });
  await flushOutbox(env, 5);
  return json({ id, inviteLink: link });
}

async function needPerson(env, actor, personId, need = 'viewer') {
  const { person, project } = await loadContext(env, personId);
  const access = await needProject(env, actor, project.id, need);
  return { person, project, ...access };
}

async function getPerson({ env, actor, params }) {
  const { person, project } = await needPerson(env, actor, params.id);
  const signatures = (await env.DB.prepare('select document, signer, signer_name, method, signed_at from signatures where person_id = ?1 order by id').bind(person.id).all()).results;
  return json({ person: await enrich(env, person, project), signatures, document: documentFor(person), crewAddendumOn: await moduleOn(env, 'crew_addendum', project.id) });
}

async function updatePerson({ env, request, actor, params }) {
  const { person, project, asAdmin } = await needPerson(env, actor, params.id, 'editor');
  const b = await readJson(request, 64 * 1024);
  const signed = SIGNED_STATUSES.includes(person.status) || person.status === 'Awaiting countersign' || person.status === 'Awaiting guardian';
  const sets = []; const vals = [];
  const set = (col, v) => { vals.push(v); sets.push(`${col} = ?${vals.length + 1}`); };
  if ('role' in b) set('role', cleanText(b.role, 80));
  if ('roleType' in b) set('role_type', ROLE_TYPES.includes(b.roleType) ? b.roleType : '');
  if ('department' in b) set('department', cleanText(b.department, 60));
  if ('phone' in b) set('phone', cleanText(b.phone, 40));
  if ('unionStatus' in b) set('union_status', b.unionStatus === 'SAG-AFTRA' ? 'SAG-AFTRA' : 'Non-Union');
  if ('callOffset' in b) set('call_offset', Math.max(-600, Math.min(600, Math.round(Number(b.callOffset) || 0))));
  if ('deal' in b) {
    if (signed) return json({ error: 'The deal memo is signed. Changes after signing go to the person as a request (coming with Agreements).' }, 400);
    const deal = cleanDeal(person.kind, { ...b.deal, agreement: parseJson(person.deal, {}).agreement });
    if (countsFromShootEnd(person)) deal.workCopyDays ??= actorStandard(project).workCopyDays; // the agreement's deadline is never left blank
    set('deal', JSON.stringify(deal));
  }
  if ('delivery' in b) {
    const cur = parseJson(person.delivery, {});
    if (signed) return json({ error: 'The delivery setting is part of the signed agreement now. A change needs the person\'s acceptance.' }, 400);
    set('delivery', JSON.stringify({ ...cur, ...cleanDelivery(b.delivery) }));
  }
  if (!sets.length) return json({ error: 'Nothing to save.' }, 400);
  set('updated_at', nowIso());
  await env.DB.batch([
    env.DB.prepare(`update people set ${sets.join(', ')} where id = ?1`).bind(person.id, ...vals),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_edited_person' : 'person_edited', detail: { person: person.name, fields: Object.keys(b) } }),
  ]);
  return getPerson({ env, actor, params });
}

async function transition(env, actor, person, project, asAdmin, status, action, extra = {}) {
  await env.DB.batch([
    env.DB.prepare('update people set status = ?2, updated_at = ?3 where id = ?1').bind(person.id, status, nowIso()),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? `admin_${action}` : action, detail: { person: person.name, ...extra } }),
  ]);
}

async function sendMemo({ env, actor, params }) {
  const { person, project, asAdmin } = await needPerson(env, actor, params.id, 'producer');
  if (!['Profile complete', 'Memo sent'].includes(person.status)) return json({ error: 'The deal memo goes out once their profile is complete.' }, 400);
  const deal = parseJson(person.deal, {});
  if (!deal.compensation?.length) return json({ error: 'Fill in the compensation on the deal memo first.' }, 400);
  if (countsFromShootEnd(person)) {
    const { wrapped, scheduled } = shootEnd(project, await loadEvents(env, project.id));
    if (!wrapped && !scheduled) return json({ error: 'Add the last shoot day first (project Settings, Key dates). Their delivery date counts from it, and they need to see a real date before they agree.', code: 'no_shoot_end' }, 400);
  }
  const gate = await cotGate(env, person, project);
  if (gate) return json({ error: gate, code: 'cot_blocked' }, 400);
  // The version they're sent is theirs from here on: a newer agreement later doesn't change it.
  const doc = documentFor(person);
  // A delivery blank left empty goes out as the project's standard, so the memo and the app's dates always say the same.
  if (countsFromShootEnd(person)) for (const [k, v] of Object.entries(actorStandard(project))) deal[k] ??= v;
  await env.DB.prepare('update people set deal = ?2 where id = ?1').bind(person.id, JSON.stringify({ ...deal, agreement: doc.version })).run();
  await transition(env, actor, person, project, asAdmin, 'Memo sent', 'memo_sent', { agreement: doc.version });
  if (person.user_id) {
    await queueMail(env, { to: person.email, kind: 'memo', subject: `Your deal memo for ${project.title} is ready`,
      body: `Your deal memo for ${project.title} is ready to review: ${appLink(env, `/work/${person.id}`)}` });
    await flushOutbox(env, 5);
  }
  return json({ ok: true });
}

async function resendInvite({ env, actor, params }) {
  const { person, project } = await needPerson(env, actor, params.id, 'editor');
  if (person.user_id) return json({ error: 'They already accepted the invite.' }, 400);
  const token = randomToken(24);
  await env.DB.prepare('update people set invite_token_hash = ?2 where id = ?1').bind(person.id, await sha256Hex(token)).run();
  const link = appLink(env, `/invite/${token}`);
  await queueMail(env, { to: person.email, kind: 'invite', subject: `You're invited to ${project.title}`, body: `Open this link to join ${project.title}: ${link}` });
  await flushOutbox(env, 5);
  return json({ ok: true, inviteLink: link });
}

async function countersign({ env, request, actor, params }) {
  const { person, project, asAdmin } = await needPerson(env, actor, params.id, 'producer');
  if (person.status !== 'Awaiting countersign') return json({ error: 'The producer countersigns after the person (and guardian, for a minor) has signed.' }, 400);
  const b = await readJson(request);
  const typed = cleanText(b.typedName, 80);
  if (typed.length < 2 || !b.confirm) return json({ error: 'Type your full name and tick the box to countersign.' }, 400);
  const doc = documentFor(person);
  await env.DB.batch([
    env.DB.prepare(`insert into signatures (person_id, document, doc_sha256, signer, signer_name, signer_user_id, method, fields, ip_hash)
      values (?1, ?2, ?3, 'producer', ?4, ?5, 'in_app', ?6, ?7)`).bind(person.id, doc.key, doc.sha256, typed, actor.id, person.deal, await sha256Hex(clientIp(request))),
    env.DB.prepare(`update people set status = 'Signed', updated_at = ?2 where id = ?1`).bind(person.id, nowIso()),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_countersigned' : 'countersigned', detail: { person: person.name } }),
  ]);
  await queueMail(env, { to: person.email, kind: 'signed', subject: `Signed: ${project.title}`, body: `Your agreement for ${project.title} is signed by everyone. Your copy: ${appLink(env, `/work/${person.id}`)}` });
  await flushOutbox(env, 5);
  return json({ ok: true });
}

async function wrapPerson({ env, actor, params }) {
  const { person, project, asAdmin } = await needPerson(env, actor, params.id, 'producer');
  if (person.status !== 'Signed') return json({ error: 'Only signed cast and crew can be marked wrapped.' }, 400);
  await transition(env, actor, person, project, asAdmin, 'Wrapped', 'wrapped');
  return json({ ok: true });
}

async function addDelivery({ env, request, actor, params }) {
  const { person, project, asAdmin } = await needPerson(env, actor, params.id, 'producer');
  if (!['Signed', 'Wrapped'].includes(person.status)) return json({ error: 'Deliveries start once they\'re signed.' }, 400);
  const b = await readJson(request);
  const kind = ['scenes', 'full', 'unfinished'].includes(b.kind) ? b.kind : 'full';
  const link = String(b.link ?? '').trim();
  if (!/^https:\/\/\S{4,}$/.test(link) || link.length > 1000) return json({ error: 'Paste a full https:// link to the files.' }, 400);
  await env.DB.batch([
    env.DB.prepare('insert into deliveries (person_id, kind, link, note) values (?1, ?2, ?3, ?4)').bind(person.id, kind, link, cleanText(b.note, 300)),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_delivered' : 'delivered', detail: { person: person.name, kind } }),
  ]);
  await queueMail(env, { to: person.email, kind: 'delivery', subject: `Your copy from ${project.title} is ready`, body: `Your ${kind === 'scenes' ? 'scenes' : 'copy'} from ${project.title} is on your page. Please confirm you got it: ${appLink(env, `/work/${person.id}`)}` });
  await flushOutbox(env, 5);
  return json({ ok: true });
}

async function grantExtension({ env, actor, params }) {
  const { person, project, asAdmin } = await needPerson(env, actor, params.id, 'producer');
  const events = await loadEvents(env, project.id);
  const plan = deliveryPlan(person, project, events, [], today());
  const item = plan.items.find((i) => i.kind === (plan.setting.fromShootEnd ? 'scenes' : 'full'));
  if (plan.extensionUsed) return json({ error: 'The one extension has already been used.' }, 400);
  if (!item?.due) return json({ error: 'There\'s no deadline to extend yet.' }, 400);
  if (item.releaseCap && item.due >= item.releaseCap) return json({ error: 'They have to get their copy before the release, and an extension can\'t move it past that.' }, 400);
  if (item.daysLeft === null || item.daysLeft < 7) return json({ error: 'The extension had to be requested at least 7 days before the deadline.' }, 400);
  const d = parseJson(person.delivery, {});
  d.extensionUsedDays = plan.setting.extensionDays;
  d.extensionNoticeAt = nowIso();
  await env.DB.batch([
    env.DB.prepare('update people set delivery = ?2, updated_at = ?3 where id = ?1').bind(person.id, JSON.stringify(d), nowIso()),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_extension' : 'extension', detail: { person: person.name, days: d.extensionUsedDays } }),
  ]);
  const moved = deliveryPlan({ ...person, delivery: JSON.stringify(d) }, project, events, [], today()).items.find((i) => i.kind === item.kind);
  await queueMail(env, { to: person.email, kind: 'extension', subject: `Written notice: delivery extension for ${project.title}`,
    body: `This is written notice that the delivery deadline for your copy from ${project.title} is extended by ${plan.setting.fromShootEnd ? 'up to ' : ''}${d.extensionUsedDays} days, as your agreement allows once.${plan.setting.fromShootEnd ? ` The ${moved.expected ? 'expected ' : ''}date is now ${moved.due}. It can't move past the release.` : ''}` });
  await flushOutbox(env, 5);
  return json({ ok: true });
}

async function creditSubmitted({ env, actor, params }) {
  const { person, project, asAdmin } = await needPerson(env, actor, params.id, 'producer');
  const credit = { ...parseJson(person.credit, {}), submitted: nowIso() };
  await env.DB.batch([
    env.DB.prepare('update people set credit = ?2 where id = ?1').bind(person.id, JSON.stringify(credit)),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_credit_submitted' : 'credit_submitted', detail: { person: person.name } }),
  ]);
  return json({ ok: true });
}

async function removePerson({ env, actor, params }) {
  const { person, project, asAdmin } = await needPerson(env, actor, params.id, 'producer');
  const signed = (await env.DB.prepare('select count(*) as n from signatures where person_id = ?1').bind(person.id).first()).n;
  if (signed) return json({ error: 'Someone has signed for this person, so the record stays.' }, 400);
  await env.DB.batch([
    env.DB.prepare('delete from people where id = ?1').bind(person.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_removed_person' : 'person_removed', detail: { person: person.name } }),
  ]);
  return json({ ok: true });
}

async function addEvent({ env, request, actor, params }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'producer');
  const b = await readJson(request);
  const kinds = ['scene_cut', 'picture_lock', 'festival', 'release', 'not_releasing', 'wrap'];
  if (!kinds.includes(b.kind)) return json({ error: 'Pick what happened.' }, 400);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date ?? '') ? b.date : today();
  await env.DB.batch([
    env.DB.prepare('insert into project_events (project_id, kind, scene_number, happened_on, note, created_by) values (?1, ?2, ?3, ?4, ?5, ?6)')
      .bind(project.id, b.kind, cleanText(b.scene, 20) || null, date, cleanText(b.note, 200), actor.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_logged_event' : 'event_logged', detail: { kind: b.kind, date } }),
  ]);
  return json({ ok: true });
}

// --- The invited person's side --------------------------------------------------------------------------

async function inviteInfo({ env, params }) {
  const person = await env.DB.prepare('select p.*, x.title as project_title from people p join projects x on x.id = p.project_id where p.invite_token_hash = ?1')
    .bind(await sha256Hex(params.token)).first();
  if (!person) return json({ error: 'This invite link isn\'t valid any more. Ask the producer to send a new one.' }, 404);
  const [u, d] = person.email.split('@');
  return json({ projectTitle: person.project_title, name: person.name, kind: person.kind, role: person.role, emailHint: `${u.slice(0, 2)}…@${d}`, accepted: Boolean(person.user_id) });
}

async function acceptInvite({ env, actor, params }) {
  requireUser(actor);
  const person = await env.DB.prepare('select * from people where invite_token_hash = ?1').bind(await sha256Hex(params.token)).first();
  if (!person) return json({ error: 'This invite link isn\'t valid any more.' }, 404);
  if (person.user_id && person.user_id !== actor.id) return json({ error: 'This invite was already accepted by someone else.' }, 403);
  if (person.email.toLowerCase() !== actor.email.toLowerCase()) {
    return json({ error: 'Sign in with the email address the invite was sent to.', code: 'wrong_email' }, 403);
  }
  await env.DB.prepare('update people set user_id = ?2, is_member = ?3, updated_at = ?4 where id = ?1')
    .bind(person.id, actor.id, actor.source === 'community' ? 1 : person.is_member, nowIso()).run();
  return json({ ok: true, personId: person.id });
}

async function mine(env, actor, personId) {
  requireUser(actor);
  const { person, project } = await loadContext(env, personId);
  if (person.user_id !== actor.id) throw new HttpError(404, 'not_found', 'That isn\'t one of your projects.');
  return { person, project };
}

async function myWorkList({ env, actor }) {
  requireUser(actor);
  const rows = (await env.DB.prepare('select p.id, p.kind, p.role, p.status, x.title as project_title from people p join projects x on x.id = p.project_id where p.user_id = ?1 order by p.created_at desc').bind(actor.id).all()).results;
  return json({ work: rows });
}

async function myWork({ env, actor, params }) {
  const { person, project } = await mine(env, actor, params.id);
  const signatures = (await env.DB.prepare('select signer, signer_name, signed_at from signatures where person_id = ?1 order by id').bind(person.id).all()).results;
  const p = await enrich(env, person, project);
  delete p.memoComment;
  return json({ person: p, project: { title: project.title, type: project.type }, signatures, document: documentFor(person) });
}

async function saveProfile({ env, request, actor, params }) {
  const { person, project } = await mine(env, actor, params.id);
  if (!['Invited', 'Profile complete'].includes(person.status)) return json({ error: 'Your profile is locked once the deal memo is out. Ask the producer for changes.' }, 400);
  const b = await readJson(request);
  const legalName = cleanText(b.legalName, 100);
  if (legalName.length < 2) return json({ error: 'Add your legal name as it should appear on the agreement.' }, 400);
  const imdb = String(b.imdb ?? '').trim();
  if (imdb && !/^https:\/\/(www\.|m\.)?imdb\.com\/\S+$/.test(imdb)) return json({ error: 'Use a full IMDb link starting with https://www.imdb.com/, or tick "No IMDb page yet".' }, 400);
  const minor = Boolean(b.under18);
  const gName = cleanText(b.guardianName, 80);
  const gEmail = cleanEmail(b.guardianEmail);
  if (minor && (gName.length < 2 || !EMAIL_RE.test(gEmail))) return json({ error: 'Add your parent or guardian\'s name and email. They sign with you.' }, 400);
  if (minor && gEmail === person.email.toLowerCase()) return json({ error: 'Your guardian needs their own email address.' }, 400);
  const profile = { legalName, imdb, noImdb: !imdb && Boolean(b.noImdb), address: cleanText(b.address, 200) };
  await env.DB.batch([
    env.DB.prepare(`update people set profile = ?2, phone = ?3, is_minor = ?4, guardian_name = ?5, guardian_email = ?6, status = 'Profile complete', updated_at = ?7 where id = ?1`)
      .bind(person.id, JSON.stringify(profile), cleanText(b.phone, 40), minor ? 1 : 0, minor ? gName : '', minor ? gEmail : '', nowIso()),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: 'profile_completed', detail: { person: person.name } }),
  ]);
  return json({ ok: true });
}

async function respondMemo({ env, request, actor, params }) {
  const { person, project } = await mine(env, actor, params.id);
  if (person.status !== 'Memo sent') return json({ error: 'There\'s no deal memo waiting for you.' }, 400);
  const b = await readJson(request);
  if (b.comment) {
    await env.DB.prepare('update people set memo_comment = ?2, updated_at = ?3 where id = ?1').bind(person.id, cleanText(b.comment, 1000), nowIso()).run();
    return json({ ok: true });
  }
  if (!b.agree) return json({ error: 'Agree to the memo, or leave a comment asking for a change.' }, 400);
  await env.DB.batch([
    env.DB.prepare(`update people set status = 'Memo agreed', updated_at = ?2 where id = ?1`).bind(person.id, nowIso()),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: 'memo_agreed', detail: { person: person.name } }),
  ]);
  return json({ ok: true });
}

async function signAsPerson({ env, request, actor, params }) {
  const { person, project } = await mine(env, actor, params.id);
  if (person.status !== 'Memo agreed') return json({ error: 'You can sign once you\'ve agreed to the deal memo.' }, 400);
  const b = await readJson(request);
  const typed = cleanText(b.typedName, 100);
  const legal = parseJson(person.profile, {}).legalName || person.name;
  if (typed.toLowerCase() !== legal.toLowerCase() || !b.confirm) return json({ error: `Type your legal name exactly (${legal}) and tick the box to sign.` }, 400);
  const doc = documentFor(person);
  const minor = person.is_minor === 1;
  const stmts = [
    env.DB.prepare(`insert into signatures (person_id, document, doc_sha256, signer, signer_name, signer_user_id, method, fields, ip_hash)
      values (?1, ?2, ?3, 'person', ?4, ?5, 'in_app', ?6, ?7)`).bind(person.id, doc.key, doc.sha256, typed, actor.id, person.deal, await sha256Hex(clientIp(request))),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: 'person_signed', detail: { person: person.name } }),
  ];
  let guardianLink = null;
  if (minor) {
    const token = randomToken(24);
    guardianLink = appLink(env, `/guardian/${token}`);
    stmts.push(env.DB.prepare(`update people set status = 'Awaiting guardian', guardian_token_hash = ?2, updated_at = ?3 where id = ?1`).bind(person.id, await sha256Hex(token), nowIso()));
    await env.DB.batch(stmts);
    await queueMail(env, { to: person.guardian_email, kind: 'guardian', subject: `Please sign for ${person.name}: ${project.title}`,
      body: `${person.name} is under 18 and has signed their agreement for ${project.title}. As their parent or guardian, please read and sign it here: ${guardianLink}\n\nNothing counts as signed until you sign.` });
    await flushOutbox(env, 5);
  } else {
    stmts.push(env.DB.prepare(`update people set status = 'Awaiting countersign', updated_at = ?2 where id = ?1`).bind(person.id, nowIso()));
    await env.DB.batch(stmts);
  }
  return json({ ok: true, guardianLink: (await emailReady(env)) ? null : guardianLink });
}

async function confirmReceipt({ env, request, actor, params }) {
  const { person, project } = await mine(env, actor, params.id);
  const b = await readJson(request);
  const d = await env.DB.prepare('select * from deliveries where id = ?1 and person_id = ?2').bind(Number(b.deliveryId), person.id).first();
  if (!d) return json({ error: 'That delivery isn\'t on your page.' }, 404);
  if (b.problem) await env.DB.prepare('update deliveries set problem = ?2 where id = ?1').bind(d.id, cleanText(b.problem, 500)).run();
  else await env.DB.prepare('update deliveries set received_at = ?2, problem = null where id = ?1').bind(d.id, nowIso()).run();
  await env.DB.batch([logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: b.problem ? 'delivery_problem' : 'delivery_received', detail: { person: person.name } })]);
  return json({ ok: true });
}

/** Actors only: once a late copy arrives, one click restores the producer's use of their image. */
async function restoreImageUse({ env, actor, params }) {
  const { person, project } = await mine(env, actor, params.id);
  if (person.kind !== 'actor') return json({ error: 'Only actors have this button.' }, 400);
  const events = await loadEvents(env, project.id);
  const deliveries = (await env.DB.prepare('select * from deliveries where person_id = ?1').bind(person.id).all()).results;
  const plan = deliveryPlan(person, project, events, deliveries, today());
  if (!plan.items.some((i) => i.revokes && i.deliveredLate) || plan.items.some((i) => i.revokes && i.late)) return json({ error: 'This button works once a late copy has arrived.' }, 400);
  await env.DB.batch([
    env.DB.prepare(`update people set side_status = 'Image use restored', updated_at = ?2 where id = ?1`).bind(person.id, nowIso()),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: 'image_use_restored', detail: { person: person.name } }),
  ]);
  return json({ ok: true });
}

async function creditLive({ env, actor, params }) {
  const { person, project } = await mine(env, actor, params.id);
  const credit = parseJson(person.credit, {});
  if (!credit.submitted) return json({ error: 'The producer hasn\'t submitted the credit yet.' }, 400);
  credit.live = nowIso();
  await env.DB.batch([
    env.DB.prepare('update people set credit = ?2 where id = ?1').bind(person.id, JSON.stringify(credit)),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: 'credit_live', detail: { person: person.name } }),
  ]);
  return json({ ok: true });
}

// --- Guardian (no account needed: the link went only to the guardian's email) -------------------------

async function guardianContext(env, token) {
  const person = await env.DB.prepare('select * from people where guardian_token_hash = ?1').bind(await sha256Hex(token)).first();
  if (!person) throw new HttpError(404, 'not_found', 'This signing link isn\'t valid any more.');
  const project = await env.DB.prepare('select * from projects where id = ?1').bind(person.project_id).first();
  return { person, project };
}

async function guardianInfo({ env, params }) {
  const { person, project } = await guardianContext(env, params.token);
  return json({ minorName: person.name, guardianName: person.guardian_name, projectTitle: project.title, kind: person.kind, role: person.role,
    deal: parseJson(person.deal, {}), document: documentFor(person), status: person.status });
}

async function guardianSign({ env, request, params }) {
  const { person, project } = await guardianContext(env, params.token);
  if (person.status !== 'Awaiting guardian') return json({ error: 'There\'s nothing waiting for your signature.' }, 400);
  const b = await readJson(request);
  const typed = cleanText(b.typedName, 100);
  if (typed.toLowerCase() !== person.guardian_name.toLowerCase() || !b.confirm) return json({ error: `Type your full name exactly (${person.guardian_name}) and tick the box to sign.` }, 400);
  const doc = documentFor(person);
  await env.DB.batch([
    env.DB.prepare(`insert into signatures (person_id, document, doc_sha256, signer, signer_name, method, fields, ip_hash) values (?1, ?2, ?3, 'guardian', ?4, 'in_app', ?5, ?6)`)
      .bind(person.id, doc.key, doc.sha256, typed, person.deal, await sha256Hex(clientIp(request))),
    env.DB.prepare(`update people set status = 'Awaiting countersign', guardian_token_hash = null, updated_at = ?2 where id = ?1`).bind(person.id, nowIso()),
    logStatement(env, { actor: null, studioId: project.studio_id, projectId: project.id, action: 'guardian_signed', detail: { person: person.name } }),
  ]);
  return json({ ok: true });
}

export const peopleRoutes = [
  { method: 'GET', path: '/api/projects/:id/people', handler: listPeople },
  { method: 'POST', path: '/api/projects/:id/people', handler: addPerson },
  { method: 'POST', path: '/api/projects/:id/events', handler: addEvent },
  { method: 'GET', path: '/api/people/:id', handler: getPerson },
  { method: 'PATCH', path: '/api/people/:id', handler: updatePerson },
  { method: 'DELETE', path: '/api/people/:id', handler: removePerson },
  { method: 'POST', path: '/api/people/:id/send-memo', handler: sendMemo },
  { method: 'POST', path: '/api/people/:id/resend-invite', handler: resendInvite },
  { method: 'POST', path: '/api/people/:id/countersign', handler: countersign },
  { method: 'POST', path: '/api/people/:id/wrap', handler: wrapPerson },
  { method: 'POST', path: '/api/people/:id/deliveries', handler: addDelivery },
  { method: 'POST', path: '/api/people/:id/extension', handler: grantExtension },
  { method: 'POST', path: '/api/people/:id/credit-submitted', handler: creditSubmitted },
  { method: 'GET', path: '/api/invite/:token', handler: inviteInfo },
  { method: 'POST', path: '/api/invite/:token/accept', handler: acceptInvite },
  { method: 'GET', path: '/api/me/work', handler: myWorkList },
  { method: 'GET', path: '/api/me/work/:id', handler: myWork },
  { method: 'POST', path: '/api/me/work/:id/profile', handler: saveProfile },
  { method: 'POST', path: '/api/me/work/:id/memo', handler: respondMemo },
  { method: 'POST', path: '/api/me/work/:id/sign', handler: signAsPerson },
  { method: 'POST', path: '/api/me/work/:id/receipt', handler: confirmReceipt },
  { method: 'POST', path: '/api/me/work/:id/restore', handler: restoreImageUse },
  { method: 'POST', path: '/api/me/work/:id/credit-live', handler: creditLive },
  { method: 'GET', path: '/api/guardian/:token', handler: guardianInfo },
  { method: 'POST', path: '/api/guardian/:token/sign', handler: guardianSign },
];
