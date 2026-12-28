// Script & Breakdown, Shot List and Call Sheets.
import { json, readJson, HttpError, newId, nowIso, randomToken, sha256Hex, cleanText, parseJson } from '../lib.js';
import { needProject, needModule, logStatement, moduleOn } from '../access.js';
import { queueMail, flushOutbox, appLink, emailReady } from '../mail.js';
import { SIGNED_STATUSES } from '../delivery.js';
import { looksOf } from '../looks.js';
import { afterPublish, extraLinkRecipient } from './csaddons.js';
import { contactsOf, plusParts, plusYou, testView } from './csplus.js';
import { changesFor, cleanMore, isOff, missing, MORE, rowMore, whatChanged } from '../../../web/src/lib/callPlus.js';

const CATEGORIES = ['cast', 'extras', 'props', 'wardrobe', 'vehicle', 'sfx', 'sound', 'makeup', 'stunts', 'set'];

// --- Script & Breakdown ----------------------------------------------------------------------------------

async function getScript({ env, actor, params }) {
  const { project } = await needProject(env, actor, params.id);
  await needModule(env, 'script', project.id);
  const script = await env.DB.prepare('select * from scripts where project_id = ?1 order by uploaded_at desc limit 1').bind(project.id).first();
  const scenes = (await env.DB.prepare('select * from scenes where project_id = ?1 order by position').bind(project.id).all()).results;
  const items = (await env.DB.prepare('select b.* from breakdown_items b join scenes s on s.id = b.scene_id where s.project_id = ?1 order by b.id').bind(project.id).all()).results;
  const byScene = new Map();
  for (const i of items) { if (!byScene.has(i.scene_id)) byScene.set(i.scene_id, []); byScene.get(i.scene_id).push(i); }
  return json({
    script: script ? { ...script, warnings: parseJson(script.warnings, []) } : null,
    scenes: scenes.map((s) => ({ ...s, characters: parseJson(s.characters, []), items: byScene.get(s.id) ?? [] })), looks: await looksOf(env, project.id),
  });
}

/** A new draft, parsed in the browser into scenes. Breakdown tags carry over to scenes with the same number. */
async function importScript({ env, request, actor, params }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'editor');
  await needModule(env, 'script', project.id);
  const b = await readJson(request, 4 * 1024 * 1024);
  if (!Array.isArray(b.scenes) || !b.scenes.length) return json({ error: 'No scenes were found in that file. Check that it has scene headings like INT. KITCHEN - NIGHT.' }, 400);
  return json({ ok: true, scenes: await saveScript(env, { project, actor, asAdmin, b }) });
}

/** Saves parsed scenes as the project's current draft. Also used when an imported script becomes a project. */
export async function saveScript(env, { project, actor, asAdmin, b }) {
  const scenes = b.scenes.slice(0, 2000);
  const old = (await env.DB.prepare('select id, number from scenes where project_id = ?1').bind(project.id).all()).results;
  const oldItems = (await env.DB.prepare('select b.category, b.label, s.number from breakdown_items b join scenes s on s.id = b.scene_id where s.project_id = ?1').bind(project.id).all()).results;
  const scriptId = newId();
  const stmts = [
    env.DB.prepare('insert into scripts (id, project_id, filename, format, scene_count, page_count, warnings, uploaded_by) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)')
      .bind(scriptId, project.id, cleanText(b.filename, 200) || 'script', cleanText(b.format, 20) || 'unknown', scenes.length, Number(b.pageCount) || null,
        JSON.stringify((Array.isArray(b.warnings) ? b.warnings : []).slice(0, 20).map((w) => cleanText(w, 200))), actor.id),
    ...old.map((s) => env.DB.prepare('delete from scenes where id = ?1').bind(s.id)),
  ];
  scenes.forEach((s, i) => {
    const id = newId();
    const number = cleanText(s.number, 12) || String(i + 1);
    const characters = (Array.isArray(s.characters) ? s.characters : []).map((c) => cleanText(c, 60)).filter(Boolean).slice(0, 60);
    stmts.push(env.DB.prepare(`insert into scenes (id, project_id, script_id, number, heading, int_ext, location, time_of_day, eighths, summary, characters, body, position)
      values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)`).bind(id, project.id, scriptId, number, cleanText(s.heading, 200), cleanText(s.intExt, 12),
      cleanText(s.location, 120), cleanText(s.timeOfDay, 40), Math.max(0, Math.min(9999, Math.round(Number(s.eighths) || 0))), cleanText(s.summary, 300),
      JSON.stringify(characters), String(s.body ?? '').slice(0, 20000), i));
    const carried = oldItems.filter((x) => x.number === number);
    const labels = new Set(carried.map((x) => `${x.category}|${x.label.toLowerCase()}`));
    for (const x of carried) stmts.push(env.DB.prepare('insert into breakdown_items (scene_id, category, label) values (?1, ?2, ?3)').bind(id, x.category, x.label));
    for (const c of characters) if (!labels.has(`cast|${c.toLowerCase()}`)) stmts.push(env.DB.prepare(`insert into breakdown_items (scene_id, category, label) values (?1, 'cast', ?2)`).bind(id, c));
  });
  stmts.push(logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_imported_script' : 'script_imported', detail: { filename: b.filename, scenes: scenes.length } }));
  for (let i = 0; i < stmts.length; i += 90) await env.DB.batch(stmts.slice(i, i + 90));
  return scenes.length;
}

async function sceneProject(env, actor, sceneId, need) {
  const s = await env.DB.prepare('select * from scenes where id = ?1').bind(sceneId).first();
  if (!s) throw new HttpError(404, 'not_found', 'That scene doesn\'t exist.');
  return { scene: s, ...(await needProject(env, actor, s.project_id, need)) };
}

async function addItem({ env, request, actor, params }) {
  const { scene } = await sceneProject(env, actor, params.id, 'editor');
  const b = await readJson(request);
  if (!CATEGORIES.includes(b.category)) return json({ error: 'Pick a category.' }, 400);
  const label = cleanText(b.label, 80);
  if (!label) return json({ error: 'Name the element.' }, 400);
  const r = await env.DB.prepare('insert into breakdown_items (scene_id, category, label) values (?1, ?2, ?3) returning id').bind(scene.id, b.category, label).first();
  return json({ id: r.id });
}

async function removeItem({ env, actor, params }) {
  const item = await env.DB.prepare('select scene_id from breakdown_items where id = ?1').bind(Number(params.id)).first();
  if (!item) return json({ ok: true });
  await sceneProject(env, actor, item.scene_id, 'editor');
  await env.DB.prepare('delete from breakdown_items where id = ?1').bind(Number(params.id)).run();
  return json({ ok: true });
}

async function updateScene({ env, request, actor, params }) {
  const { scene } = await sceneProject(env, actor, params.id, 'editor');
  const b = await readJson(request);
  await env.DB.prepare('update scenes set summary = ?2 where id = ?1').bind(scene.id, cleanText(b.summary ?? scene.summary, 300)).run();
  return json({ ok: true });
}

// --- Shot List: grouped by Camera Setup A-K ----------------------------------------------------------------

const LETTERS = 'ABCDEFGHIJK'.split('');
const GROUPS = ['abc', 'ots', 'icu', 'single'];

async function listShots({ env, actor, params, url }) {
  const { project } = await needProject(env, actor, params.id);
  await needModule(env, 'shots', project.id);
  const day = url.searchParams.get('day');
  return json({ setups: await setupsOf(env, project.id, day), looks: await looksOf(env, project.id) });
}
/** Every setup with its shots. The floor plans and the storyboards read the shot list through this, so there's only ever one of it. */
export async function setupsOf(env, projectId, day = null) {
  const setups = (await env.DB.prepare(`select * from setups where project_id = ?1 and (?2 is null or day_id = ?2) order by day_id, letter, position`).bind(projectId, day || null).all()).results;
  const shots = (await env.DB.prepare('select s.* from shots s join setups x on x.id = s.setup_id where x.project_id = ?1 order by s.position').bind(projectId).all()).results;
  return setups.map((s) => ({ ...s, shots: shots.filter((h) => h.setup_id === s.id).map((h) => ({ ...h, cameras: parseJson(h.cameras, ['A']), done: h.done === 1 })) }));
}

async function addSetup({ env, request, actor, params }) {
  const { project } = await needProject(env, actor, params.id, 'editor');
  await needModule(env, 'shots', project.id);
  const b = await readJson(request);
  const day = cleanText(b.dayId, 40) || null;
  const used = (await env.DB.prepare('select letter from setups where project_id = ?1 and day_id is ?2').bind(project.id, day).all()).results.map((r) => r.letter);
  const letter = LETTERS.includes(b.letter) ? b.letter : LETTERS.find((l) => !used.includes(l));
  if (!letter) return json({ error: 'This day already uses setups A to K.' }, 400);
  if (used.includes(letter)) return json({ error: `Setup ${letter} is already used on this day.` }, 400);
  const id = newId();
  await env.DB.prepare('insert into setups (id, project_id, day_id, letter, scene_number, description, rig, est_minutes, position) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)')
    .bind(id, project.id, day, letter, cleanText(b.sceneNumber, 12), cleanText(b.description, 200), cleanText(b.rig, 80), Math.max(0, Math.round(Number(b.estMinutes) || 0)), LETTERS.indexOf(letter)).run();
  return json({ id, letter });
}

async function setupContext(env, actor, setupId, need) {
  const s = await env.DB.prepare('select * from setups where id = ?1').bind(setupId).first();
  if (!s) throw new HttpError(404, 'not_found', 'That setup doesn\'t exist.');
  return { setup: s, ...(await needProject(env, actor, s.project_id, need)) };
}

async function updateSetup({ env, request, actor, params }) {
  const { setup } = await setupContext(env, actor, params.id, 'editor');
  const b = await readJson(request); const scene = cleanText(b.sceneNumber ?? setup.scene_number, 12);
  await env.DB.batch([
    env.DB.prepare('update setups set scene_number = ?2, description = ?3, rig = ?4, est_minutes = ?5 where id = ?1').bind(setup.id, scene, cleanText(b.description ?? setup.description, 200), cleanText(b.rig ?? setup.rig, 80), Math.max(0, Math.round(Number(b.estMinutes ?? setup.est_minutes) || 0))),
    // A shot is named after its scene, so its name follows. One that's already filmed keeps the name on its slate.
    ...(scene !== setup.scene_number ? [env.DB.prepare("update shots set code = ?2 || substr(code, instr(code, '-')) where setup_id = ?1 and done = 0 and instr(code, '-') > 0").bind(setup.id, `${scene}${setup.letter}`)] : []),
  ]);
  return json({ ok: true });
}

async function removeSetup({ env, actor, params }) {
  const { setup } = await setupContext(env, actor, params.id, 'editor');
  await env.DB.prepare('delete from setups where id = ?1').bind(setup.id).run();
  return json({ ok: true });
}

const cleanCameras = (c) => { const v = (Array.isArray(c) ? c : ['A']).filter((x) => ['A', 'B', 'C'].includes(x)); return v.length ? [...new Set(v)].sort() : ['A']; };

async function addShot({ env, request, actor, params }) {
  const { setup } = await setupContext(env, actor, params.id, 'editor');
  const b = await readJson(request);
  // One after the highest, not one after how many there are, so a name is never used twice when a shot was taken out.
  const n = Math.max(0, ...(await env.DB.prepare('select code, position from shots where setup_id = ?1').bind(setup.id).all()).results.map((r) => Math.max(r.position, Number(/-(\d+)$/.exec(r.code)?.[1]) || 0))) + 1;
  const id = newId();
  const code = `${setup.scene_number || ''}${setup.letter}-${n}`;
  await env.DB.prepare('insert into shots (id, setup_id, group_kind, code, description, size, lens, cameras, movement, position) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)')
    .bind(id, setup.id, GROUPS.includes(b.groupKind) ? b.groupKind : 'single', code, cleanText(b.description, 300), cleanText(b.size, 20), cleanText(b.lens, 30),
      JSON.stringify(cleanCameras(b.cameras)), cleanText(b.movement, 40), n).run();
  return json({ id, code });
}

async function shotContext(env, actor, shotId) {
  const s = await env.DB.prepare('select * from shots where id = ?1').bind(shotId).first();
  if (!s) throw new HttpError(404, 'not_found', 'That shot doesn\'t exist.');
  await setupContext(env, actor, s.setup_id, 'editor');
  return s;
}

async function updateShot({ env, request, actor, params }) {
  const s = await shotContext(env, actor, params.id);
  const b = await readJson(request);
  await env.DB.prepare('update shots set group_kind = ?2, description = ?3, size = ?4, lens = ?5, cameras = ?6, movement = ?7, done = ?8 where id = ?1').bind(s.id,
    GROUPS.includes(b.groupKind) ? b.groupKind : s.group_kind, cleanText(b.description ?? s.description, 300), cleanText(b.size ?? s.size, 20), cleanText(b.lens ?? s.lens, 30),
    JSON.stringify(b.cameras ? cleanCameras(b.cameras) : parseJson(s.cameras, ['A'])), cleanText(b.movement ?? s.movement, 40), 'done' in b ? (b.done ? 1 : 0) : s.done).run();
  return json({ ok: true });
}

async function removeShot({ env, actor, params }) {
  const s = await shotContext(env, actor, params.id);
  await env.DB.prepare('delete from shots where id = ?1').bind(s.id).run();
  return json({ ok: true });
}

// --- Call Sheets ---------------------------------------------------------------------------------------------

export const SECTIONS = ['header', 'banner', 'locations', 'schedule', 'cast', 'crew', 'notes', 'advance', 'walkie'];
export const DEFAULT_DATA = {
  general: 16 * 60 + 30, shooting: 17 * 60 + 45, wrap: 26 * 60, banner: '', location: '', parking: '', hospital: '', medic: '',
  weather: '', sunrise: '', sunset: '', schedule: [], notes: {}, advance: '', walkie: '', layout: SECTIONS, hidden: ['walkie'], precalls: {},
};

export function cleanSheetData(d, old) {
  const out = { ...DEFAULT_DATA, ...old };
  const mins = (v, max = 48 * 60) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
  for (const k of ['general', 'shooting', 'wrap']) if (k in d) out[k] = mins(d[k]);
  for (const k of ['banner', 'location', 'parking', 'hospital', 'medic', 'weather', 'sunrise', 'sunset', 'advance', 'walkie']) if (k in d) out[k] = cleanText(d[k], 400);
  if (Array.isArray(d.schedule)) out.schedule = d.schedule.slice(0, 40).map((r) => ({ time: mins(r.time), scene: cleanText(r.scene, 12), text: cleanText(r.text, 200), setups: cleanText(r.setups, 40), meal: Boolean(r.meal), ...rowMore(r) }));
  if (d.notes && typeof d.notes === 'object') out.notes = Object.fromEntries(Object.entries(d.notes).slice(0, 12).map(([k, v]) => [cleanText(k, 30), cleanText(v, 500)]));
  if (Array.isArray(d.layout)) { const l = d.layout.filter((x) => SECTIONS.includes(x)); if (l[0] === 'header' && new Set(l).size === SECTIONS.length) out.layout = l; }
  if (Array.isArray(d.hidden)) out.hidden = d.hidden.filter((x) => SECTIONS.includes(x) && x !== 'header');
  if (d.precalls && typeof d.precalls === 'object') out.precalls = Object.fromEntries(Object.entries(d.precalls).slice(0, 30).map(([k, v]) => [cleanText(k, 40), Math.max(0, Math.min(120, Math.round(Number(v) || 0)))]));
  if ('more' in d) out.more = cleanMore(d.more, out.more);
  return out;
}

async function listSheets({ env, actor, params }) {
  const { project } = await needProject(env, actor, params.id);
  await needModule(env, 'calls', project.id);
  const rows = (await env.DB.prepare("select id, day_number, total_days, shoot_date, status, version, published_at, coalesce(json_extract(data, '$.more.unit'), '') as unit from call_sheets where project_id = ?1 order by day_number, rowid").bind(project.id).all()).results;
  if (!(await moduleOn(env, 'cs_plus', project.id))) for (const r of rows) r.unit = ''; return json({ sheets: rows });
}

async function addSheet({ env, request, actor, params }) {
  const { project } = await needProject(env, actor, params.id, 'editor');
  await needModule(env, 'calls', project.id);
  const b = await readJson(request);
  const last = await env.DB.prepare('select max(day_number) as n, max(total_days) as t from call_sheets where project_id = ?1').bind(project.id).first();
  const day = Math.max(1, Math.round(Number(b.dayNumber) || (last.n || 0) + 1));
  const total = Math.max(day, Math.round(Number(b.totalDays) || last.t || day));
  const id = newId();
  await env.DB.prepare('insert into call_sheets (id, project_id, day_number, total_days, shoot_date, data) values (?1, ?2, ?3, ?4, ?5, ?6)')
    .bind(id, project.id, day, total, /^\d{4}-\d{2}-\d{2}$/.test(b.date ?? '') ? b.date : '', JSON.stringify(DEFAULT_DATA)).run();
  return json({ id });
}

export async function sheetContext(env, actor, id, need = 'viewer') {
  const sheet = await env.DB.prepare('select * from call_sheets where id = ?1').bind(id).first();
  if (!sheet) throw new HttpError(404, 'not_found', 'That call sheet doesn\'t exist.');
  return { sheet, ...(await needProject(env, actor, sheet.project_id, need)) };
}

/** Everything a call sheet shows: only signed cast and crew are on it; the rest are listed as waiting. */
export async function sheetPayload(env, sheet, project) {
  const data = { ...DEFAULT_DATA, ...parseJson(sheet.data, {}) }; const plus = await moduleOn(env, 'cs_plus', project.id);
  if (plus) data.more = { ...MORE, ...data.more }; else delete data.more;   // switched off, a sheet reads the way it did without it
  const people = (await env.DB.prepare('select id, kind, name, email, phone, role, role_type, department, status, call_offset from people where project_id = ?1 order by kind, created_at').bind(project.id).all()).results;
  const signed = people.filter((p) => SIGNED_STATUSES.includes(p.status)); const onSheet = signed.filter((p) => !isOff(data, p.id));
  const waiting = people.filter((p) => !SIGNED_STATUSES.includes(p.status)).map((p) => ({ name: p.name, kind: p.kind, role: p.role, status: p.status }));
  const team = (await env.DB.prepare(`select m.user_id, m.title, u.name, u.email from studio_members m join users u on u.id = m.user_id where m.studio_id = ?1 order by m.added_at`).bind(project.studio_id).all()).results;
  const setups = (await env.DB.prepare('select letter, scene_number, description, est_minutes from setups where project_id = ?1 and day_id = ?2 order by letter').bind(project.id, sheet.id).all()).results;
  const scenes = (await env.DB.prepare('select number, heading, eighths, characters, summary from scenes where project_id = ?1 order by position').bind(project.id).all()).results
    .map((s) => ({ ...s, characters: parseJson(s.characters, []) }));
  return {
    sheet: { id: sheet.id, dayNumber: sheet.day_number, totalDays: sheet.total_days, date: sheet.shoot_date, status: sheet.status, version: sheet.version, publishedAt: sheet.published_at },
    project: { id: project.id, title: project.title }, data,
    cast: onSheet.filter((p) => p.kind === 'actor').map((p, i) => ({ id: p.id, no: i + 1, name: p.name, character: p.role, offset: p.call_offset })),
    crew: onSheet.filter((p) => p.kind === 'crew').map((p) => ({ id: p.id, name: p.name, role: p.role, department: p.department || 'Crew', offset: p.call_offset })),
    team: team.map((t) => ({ id: t.user_id, name: t.name, title: t.title || 'Production' })), waiting, setups, scenes,
    ...(plus && { idle: signed.filter((p) => isOff(data, p.id)).map((p) => ({ id: p.id, kind: p.kind, name: p.name, role: p.role, department: p.department || 'Crew' })), ...(await plusParts(env, sheet, project, data)) }),
  };
}

async function getSheet({ env, actor, params }) {
  const { sheet, project } = await sheetContext(env, actor, params.id);
  const payload = await sheetPayload(env, sheet, project);
  const recipients = (await env.DB.prepare('select person_id, name, email, version, sent_at, first_viewed_at, view_count, confirmed_at from call_sheet_recipients where call_sheet_id = ?1 order by name').bind(sheet.id).all()).results;
  const on = async (m) => moduleOn(env, m, project.id);
  return json({ ...payload, recipients, emailReady: await emailReady(env), confirmOn: await on('cs_confirm'), smsOn: await on('cs_sms'),
    reportOn: await on('cs_report'), weatherOn: await on('cs_weather'), templatesOn: await on('cs_templates') });
}

async function updateSheet({ env, request, actor, params }) {
  const { sheet } = await sheetContext(env, actor, params.id, 'editor');
  const b = await readJson(request, 128 * 1024);
  const sent = { ...b.data }; if ('more' in sent && !(await moduleOn(env, 'cs_plus', sheet.project_id))) delete sent.more;
  const data = cleanSheetData(sent, parseJson(sheet.data, {}));
  const date = 'date' in b ? (/^\d{4}-\d{2}-\d{2}$/.test(b.date ?? '') ? b.date : '') : sheet.shoot_date;
  const total = 'totalDays' in b ? Math.max(sheet.day_number, Math.round(Number(b.totalDays) || 1)) : sheet.total_days;
  await env.DB.prepare('update call_sheets set data = ?2, shoot_date = ?3, total_days = ?4, updated_at = ?5 where id = ?1').bind(sheet.id, JSON.stringify(data), date, total, nowIso()).run();
  return json({ ok: true, data });
}

export const onIt = (p, id) => (id.startsWith('team:') ? p.team.some((t) => `team:${t.id}` === id) : p.cast.some((c) => c.id === id) || p.crew.some((c) => c.id === id));
/** The sheet as it last went out, or null when it hasn't, or went out before copies were kept. */
export async function sentCopy(env, sheet) {
  if (!sheet.version) return null;
  try { const r = await env.DB.prepare('select payload, changes from cs_sent where call_sheet_id = ?1 and version = ?2').bind(sheet.id, sheet.version).first(); return r ? { payload: parseJson(r.payload, null), changes: parseJson(r.changes, []) } : null; } catch { return null; }   // the table isn't there yet
}
export async function keepCopy(env, sheet, payload, changes) {
  const { waiting, idle, ...p } = payload;   // who hasn't signed is the producer's business
  try { await env.DB.prepare('insert into cs_sent (call_sheet_id, version, payload, changes) values (?1, ?2, ?3, ?4) on conflict (call_sheet_id, version) do update set payload = excluded.payload, changes = excluded.changes').bind(sheet.id, sheet.version, JSON.stringify(p), JSON.stringify(changes)).run(); } catch (e) { console.log(JSON.stringify({ where: 'cs_sent', error: String(e?.message || e).slice(0, 200) })); }
}
/** Emails for this version of the sheet that are still waiting, and who the ones that failed were for. */
export async function mailState(env, sheet) {
  const rows = (await env.DB.prepare("select to_email, sent_at, error from outbox where kind = 'call_sheet' and (dedupe_key like ?1 or dedupe_key like ?2)").bind(`cs:${sheet.id}:${sheet.version}:%`, `csr:${sheet.id}:${sheet.version}:%`).all()).results;
  return { left: rows.filter((r) => !r.sent_at && !r.error).length, failed: [...new Set(rows.filter((r) => r.error).map((r) => r.to_email))].filter((e) => !rows.some((r) => r.to_email === e && r.sent_at)) };
}

/** Sends a new version. `only` holds the ids of who gets it; everyone on it does when it's left out. */
export async function sendOut(env, { sheet, project, asAdmin, actor, only = null }) {
  const payload = await sheetPayload(env, sheet, project); const { data } = payload;
  if (data.more) { const stop = missing(payload).filter((m) => m.stop); if (stop.length) throw new HttpError(400, 'not_ready', stop.map((m) => m.text).join(' ')); }
  const version = sheet.version + 1; const was = await sentCopy(env, sheet);
  payload.sheet = { ...payload.sheet, version, status: 'published', publishedAt: nowIso() }; const changes = data.more ? whatChanged(was?.payload, payload) : [];
  const people = (await env.DB.prepare('select id, name, email from people where project_id = ?1').bind(project.id).all()).results;
  const teamEmails = (await env.DB.prepare('select m.user_id, u.name, u.email from studio_members m join users u on u.id = m.user_id where m.studio_id = ?1').bind(project.studio_id).all()).results;
  const list = [
    ...[...payload.cast, ...payload.crew].map((p) => { const r = people.find((x) => x.id === p.id); return { id: p.id, name: r.name, email: r.email }; }),
    ...teamEmails.map((t) => ({ id: `team:${t.user_id}`, name: t.name, email: t.email })),
  ].filter((r) => !only || only.includes(r.id));
  if (!list.length) throw new HttpError(400, 'nobody', 'Pick at least one person to send it to.');
  // A link someone already has keeps working, and opens the newest version.
  try {
    const old = (await env.DB.prepare('select person_id, token_hash, version from call_sheet_recipients where call_sheet_id = ?1').bind(sheet.id).all()).results.filter((r) => list.some((l) => l.id === r.person_id));
    if (old.length) await env.DB.batch(old.map((r) => env.DB.prepare("insert or ignore into cs_link_tokens (token_hash, call_sheet_id, person_id, version, channel) values (?1, ?2, ?3, ?4, 'resend')").bind(r.token_hash, sheet.id, r.person_id, r.version)));
  } catch (e) { console.log(JSON.stringify({ where: 'cs_link_tokens', error: String(e?.message || e).slice(0, 200) })); }
  const links = [], sent = [];
  const stmts = [env.DB.prepare(`update call_sheets set status = 'published', version = ?2, published_at = ?3 where id = ?1`).bind(sheet.id, version, payload.sheet.publishedAt)];
  for (const r of list) {
    const token = randomToken(24);
    const link = appLink(env, `/c/${token}`);
    links.push({ name: r.name, email: r.email, link });
    sent.push({ ...r, link });
    // Each version is tracked on its own: opens and confirmations start again with a revised sheet.
    stmts.push(env.DB.prepare(`insert into call_sheet_recipients (call_sheet_id, person_id, name, email, token_hash, version) values (?1, ?2, ?3, ?4, ?5, ?6)
      on conflict (call_sheet_id, person_id) do update set name = excluded.name, email = excluded.email, token_hash = excluded.token_hash, version = excluded.version,
        sent_at = excluded.sent_at, confirmed_at = null, first_viewed_at = null, view_count = 0`)
      .bind(sheet.id, r.id, r.name, r.email, await sha256Hex(token), version));
    const news = changesFor(changes, r.id); const unit = data.more?.unit ? `, ${data.more.unit}` : '';
    if (r.email) await queueMail(env, { to: r.email, kind: 'call_sheet', dedupeKey: `cs:${sheet.id}:${version}:${r.id}`,
      subject: `${version > 1 ? 'Revised call sheet' : 'Call sheet'}: ${project.title}, day ${sheet.day_number}${unit}`,
      body: `Your call sheet for ${project.title}, day ${sheet.day_number} of ${sheet.total_days}${sheet.shoot_date ? ` (${sheet.shoot_date})` : ''}: ${link}${news.length ? `\n\nWhat changed: ${news.join(' ')}` : ''}` });
  }
  stmts.push(logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_published_call_sheet' : 'call_sheet_published', detail: { day: sheet.day_number, version, recipients: list.length } }));
  await env.DB.batch(stmts); const now = { ...sheet, version, status: 'published' };
  await keepCopy(env, now, payload, changes);
  await flushOutbox(env, 50);
  const ready = await emailReady(env);
  const extra = await afterPublish(env, { sheet: now, project, payload, sent, emailed: ready, actor });
  return { ok: true, version, sent: list.length, emailed: ready, links: ready ? [] : links, leftOff: payload.waiting.length, left: ready ? (await mailState(env, now)).left : 0, ...extra };
}
async function publishSheet({ env, request, actor, params }) {
  const ctx = await sheetContext(env, actor, params.id, 'producer'); const b = await readJson(request);
  return json(await sendOut(env, { ...ctx, actor, only: Array.isArray(b.only) ? b.only.map(String).slice(0, 1000) : null }));
}
/** The email service takes 50 at a time from one request, so the app asks again until nobody is waiting. */
async function sendRest({ env, actor, params }) {
  const { sheet } = await sheetContext(env, actor, params.id, 'producer'); if (!(await emailReady(env))) return json({ ok: true, went: 0, left: 0, failed: [] });
  const went = await flushOutbox(env, 50); return json({ ok: true, went, ...(await mailState(env, sheet)) });
}

/** A recipient's link: the newest one, or any they were sent before it. */
export async function recipientByToken(env, token) {
  const hash = await sha256Hex(token);
  const r = await env.DB.prepare('select * from call_sheet_recipients where token_hash = ?1').bind(hash).first();
  return r || extraLinkRecipient(env, hash);
}

/** The page a recipient opens from their link. No account needed: the link went only to them. */
async function viewByToken({ env, params }) {
  const r = await recipientByToken(env, params.token);
  if (!r) { const t = await testView(env, await sha256Hex(params.token)); return t ? json(t) : json({ error: 'This call sheet link isn\'t valid any more. Ask whoever sent it for a new one.' }, 404); }
  const sheet = await env.DB.prepare('select * from call_sheets where id = ?1').bind(r.call_sheet_id).first();
  return json(await sheetForPerson(env, sheet, r));
}

/** One recipient's copy of the sheet, as it went out, counted as opened. Their link and their own dashboard both open it. */
export async function sheetForPerson(env, sheet, r) {
  const project = await env.DB.prepare('select * from projects where id = ?1').bind(sheet.project_id).first();
  const kept = await sentCopy(env, sheet); const payload = kept?.payload ?? await sheetPayload(env, sheet, project);
  if (!onIt(payload, r.person_id)) throw new HttpError(404, 'off_sheet', `You're not on the newest call sheet for day ${sheet.day_number}. Ask the producer if that\'s right.`);
  await env.DB.prepare('update call_sheet_recipients set view_count = view_count + 1, first_viewed_at = coalesce(first_viewed_at, ?2) where call_sheet_id = ?1 and person_id = ?3')
    .bind(sheet.id, nowIso(), r.person_id).run();
  delete payload.waiting; delete payload.idle; const plus = await moduleOn(env, 'cs_plus', project.id); if (!plus) delete payload.data.more;
  return { ...payload, you: { name: r.name, personId: r.person_id, confirmedAt: r.confirmed_at, ...(plus && await plusYou(env, sheet, r, kept?.changes ?? [])) }, confirmOn: await moduleOn(env, 'cs_confirm', project.id),
    weatherOn: await moduleOn(env, 'cs_weather', project.id), ...(plus && { plusOn: true, contacts: await contactsOf(env, payload) }) };
}

export async function confirmFor(env, sheetId, personId) {
  await env.DB.prepare('update call_sheet_recipients set confirmed_at = ?3 where call_sheet_id = ?1 and person_id = ?2').bind(sheetId, personId, nowIso()).run();
  try { await env.DB.prepare('delete from cs_answers where call_sheet_id = ?1 and person_id = ?2').bind(sheetId, personId).run(); } catch { /* not there yet */ }
}
async function confirmByToken({ env, params }) {
  const r = await recipientByToken(env, params.token);
  if (!r) return json({ error: 'This call sheet link isn\'t valid any more.' }, 404);
  const sheet = await env.DB.prepare('select project_id from call_sheets where id = ?1').bind(r.call_sheet_id).first();
  if (!(await moduleOn(env, 'cs_confirm', sheet.project_id))) return json({ error: 'Confirmations are switched off for this project.' }, 403);
  await confirmFor(env, r.call_sheet_id, r.person_id);
  return json({ ok: true });
}

export const productionRoutes = [
  { method: 'GET', path: '/api/projects/:id/script', handler: getScript },
  { method: 'POST', path: '/api/projects/:id/script', handler: importScript },
  { method: 'PATCH', path: '/api/scenes/:id', handler: updateScene },
  { method: 'POST', path: '/api/scenes/:id/items', handler: addItem },
  { method: 'DELETE', path: '/api/breakdown/:id', handler: removeItem },
  { method: 'GET', path: '/api/projects/:id/shots', handler: listShots },
  { method: 'POST', path: '/api/projects/:id/setups', handler: addSetup },
  { method: 'PATCH', path: '/api/setups/:id', handler: updateSetup },
  { method: 'DELETE', path: '/api/setups/:id', handler: removeSetup },
  { method: 'POST', path: '/api/setups/:id/shots', handler: addShot },
  { method: 'PATCH', path: '/api/shots/:id', handler: updateShot },
  { method: 'DELETE', path: '/api/shots/:id', handler: removeShot },
  { method: 'GET', path: '/api/projects/:id/callsheets', handler: listSheets },
  { method: 'POST', path: '/api/projects/:id/callsheets', handler: addSheet },
  { method: 'GET', path: '/api/callsheets/:id', handler: getSheet },
  { method: 'PATCH', path: '/api/callsheets/:id', handler: updateSheet },
  { method: 'POST', path: '/api/callsheets/:id/publish', handler: publishSheet },
  { method: 'POST', path: '/api/callsheets/:id/send-rest', handler: sendRest },
  { method: 'GET', path: '/api/c/:token', handler: viewByToken },
  { method: 'POST', path: '/api/c/:token/confirm', handler: confirmByToken },
];
