// The production binder (module 'binder'): the whole project as folders in one ZIP. The app puts it together from what this person can
// already open, so nothing leaves here that they couldn't read one screen at a time, and no copy is kept. This says what each folder
// would hold, keeps where the footage is stored, and writes down that a binder was taken. It holds pay and everyone's details, so it's
// for producers and owners.
import { json, readJson, parseJson, nowIso } from '../lib.js';
import { needProject, needModule, moduleOn, logStatement } from '../access.js';
import { cleanFolders, cleanFootage } from '../../../web/src/lib/binderRules.js';

const act = (asAdmin, action) => (asAdmin ? `admin_${action}` : action);
async function ctxFor(env, actor, id) { const ctx = await needProject(env, actor, id, 'producer'); await needModule(env, 'binder', ctx.project.id); return ctx; }
const read = (env, id) => env.DB.prepare('select b.*, coalesce(nullif(u.name, \'\'), u.email) as by_name from binders b left join users u on u.id = b.taken_by where b.project_id = ?1').bind(id).first();
const view = (r) => ({ footage: parseJson(r?.footage, []), version: r?.version ?? 0, taken: r?.taken_at ? { at: r.taken_at, by: r.by_name ?? '' } : null });

// How many of each thing there is, module by module. A module that's off isn't counted, and its papers aren't in the binder.
const OF_PROJECT = (table, more = '') => `select count(*) as n from ${table} where project_id = ?1${more}`;
const OF_STORY = (table, what) => `select ${what} as n from ${table} t join story_items i on i.id = t.item_id where i.project_id = ?1 and i.archived_at is null`;
const COUNTS = [
  [['marketing'], { kitPics: 'select coalesce(sum(json_array_length(pics)), 0) as n from film_kits where project_id = ?1', kitWords: "select count(*) as n from film_kits where project_id = ?1 and (tagline <> '' or logline <> '' or short <> '' or long <> '' or statement <> '' or treatment <> '')", faces: "select count(*) as n from film_faces where project_id = ?1 and small <> '' and ok_at is not null" }], [['marketing', 'film_page'], { filmPage: OF_PROJECT('film_pages') }],
  [['marketing', 'festivals'], { festivals: 'select coalesce(sum(json_array_length(list)), 0) as n from film_festivals where project_id = ?1' }],
  [['distribution'], { places: 'select coalesce(sum(json_array_length(places)), 0) as n from film_delivery where project_id = ?1', cues: 'select coalesce(sum(json_array_length(cues)), 0) as n from film_delivery where project_id = ?1' }],
  [['send_out'], { sends: "select coalesce(sum((select count(*) from json_each(s.sends) j where json_extract(j.value, '$.state') <> '' or json_extract(j.value, '$.on') <> '')), 0) + (select count(*) from film_jobs where project_id = ?1 and state = 'done') as n from film_sends s where s.project_id = ?1", films: OF_PROJECT('film_files') }],
  [['story_dept'], { ideas: OF_PROJECT('story_items', ' and archived_at is null') }],
  [['story_dept', 'story_plan'], { beats: OF_STORY('story_plans', 'coalesce(sum(json_array_length(t.beats)), 0)'), plans: OF_STORY('story_plans', "coalesce(sum(t.logline <> '' or t.premise <> ''), 0)"), characters: OF_STORY('story_plans', 'coalesce(sum(json_array_length(t.people)), 0)') }],
  [['story_dept', 'vision_book'], { looks: OF_STORY('vision_books', 'coalesce(sum(json_array_length(t.looks)), 0)'), refs: OF_STORY('vision_books', 'coalesce(sum(json_array_length(t.refs)), 0)'), statements: OF_STORY('vision_books', "coalesce(sum(t.statement <> '' or t.feel <> ''), 0)") }],
  [['editor'], { scripts: OF_PROJECT('editor_docs', ' and archived_at is null') }], [['script'], { scenes: OF_PROJECT('scenes') }], [['script', 'schedule'], { shootDays: "select count(*) as n from shoot_plans p, json_each(p.days) d where p.project_id = ?1 and json_array_length(d.value, '$.scenes') > 0" }], [['shots'], { setups: OF_PROJECT('setups') }],
  [['script', 'shots', 'floor_plans'], { floors: "select coalesce(sum(json_array_length(rooms)), 0) as n from floor_plans where project_id = ?1" }], [['shots', 'storyboards'], { boards: 'select count(*) as n from shots s join setups x on x.id = s.setup_id where x.project_id = ?1' }],
  [['casting'], { roles: 'select coalesce(sum(json_array_length(roles)), 0) as n from castings where project_id = ?1' }], [['union_check'], { union: "select count(*) as n from union_checks where project_id = ?1 and (picked <> '' or json_array_length(done) > 0)" }],
  [['ready'], { ready: "select count(*) as n from readies where project_id = ?1" }],
  [['footage'], { clips: OF_PROJECT('footage_clips', ' and gone = 0') }], [['cuts'], { cuts: 'select coalesce(sum(json_array_length(cuts)), 0) as n from post_plans where project_id = ?1' }], [['effects'], { effects: 'select coalesce(sum(json_array_length(shots)), 0) as n from post_plans where project_id = ?1' }], [['color'], { graded: 'select coalesce(sum(json_array_length(looks)), 0) as n from post_plans where project_id = ?1' }], [['sound'], { music: 'select coalesce(sum(json_array_length(music)), 0) as n from post_plans where project_id = ?1' }],
  [['cast'], { people: OF_PROJECT('people'), signed: "select count(distinct s.person_id) as n from signatures s join people p on p.id = s.person_id where p.project_id = ?1 and s.signer = 'person'" }],
  [['script_registry'], { registered: OF_PROJECT('script_registrations', " and status = 'registered'") }], [['cot'], { rights: OF_PROJECT('cot_items') }], [['biz_setup'], { business: OF_PROJECT('biz_setups', " and answer = 'yes'") }], [['dates_board'], { dates: OF_PROJECT('date_cards') }],
  [['info_page'], { info: 'select coalesce(sum(json_array_length(places) + json_array_length(vendors)), 0) as n from film_infos where project_id = ?1' }], [['shots', 'slate'], { takes: OF_PROJECT('slate_takes', ' and gone = 0') }],
  [['calls'], { sheets: OF_PROJECT('call_sheets') }], [['cs_report'], { reports: OF_PROJECT('production_reports') }],
  [['obligations'], { money: 'select coalesce(sum(json_array_length(came) + json_array_length(went) + json_array_length(paid)), 0) as n from film_money where project_id = ?1' }],
  [['rates'], { rates: OF_PROJECT('deal_rates') }], [['timecards'], { timecards: OF_PROJECT('timecards', " and status <> 'draft'") }], [['expenses'], { expenses: OF_PROJECT('expenses') }], [['budget_report'], { budget: OF_PROJECT('budget_lines') }], [['two_budgets'], { budgets: 'select coalesce(sum(json_array_length(lines)), 0) as n from budgets where project_id = ?1' }],
];
async function counts(env, id) {
  const has = {};
  await Promise.all(COUNTS.map(async ([needs, list]) => {
    if (!(await Promise.all(needs.map((m) => moduleOn(env, m, id)))).every(Boolean)) return;
    const keys = Object.keys(list); const rows = await env.DB.batch(keys.map((k) => env.DB.prepare(list[k]).bind(id))); keys.forEach((k, i) => { has[k] = rows[i].results[0]?.n ?? 0; });
  }));
  return has;
}

async function getBinder({ env, actor, params }) {
  const { project } = await ctxFor(env, actor, params.id); const [has, row] = await Promise.all([counts(env, project.id), read(env, project.id)]); return json({ has, ...view(row) });
}
async function saveFootage({ env, request, actor, params }) {
  const { project, asAdmin } = await ctxFor(env, actor, params.id); const b = await readJson(request, 256 * 1024); const row = await read(env, project.id); const from = Number.isInteger(b.baseVersion) ? b.baseVersion : row?.version ?? 0; const list = JSON.stringify(cleanFootage(b.footage));
  const stmt = row ? env.DB.prepare('update binders set footage = ?3, version = version + 1, updated_by = ?4, updated_at = ?5 where project_id = ?1 and version = ?2').bind(project.id, from, list, actor.id, nowIso())
    : env.DB.prepare('insert or ignore into binders (project_id, footage, version, updated_by) select ?1, ?3, 1, ?4 where ?2 = 0').bind(project.id, from, list, actor.id);
  if (!(await stmt.run()).meta?.changes) return json({ error: 'Someone else changed this list while you were on it. It shows their version now, so add yours again.', code: 'conflict', ...view(await read(env, project.id)) }, 409);
  await logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'footage_list_saved') }).run(); return json(view(await read(env, project.id)));
}
/** The app says so once the ZIP is made. */
async function markTaken({ env, request, actor, params }) {
  const { project, asAdmin } = await ctxFor(env, actor, params.id); const folders = cleanFolders((await readJson(request)).folders); if (!folders.length) return json({ error: 'Say which folders were taken.' }, 400);
  await env.DB.batch([
    env.DB.prepare('insert into binders (project_id, taken_at, taken_by) values (?1, ?2, ?3) on conflict (project_id) do update set taken_at = excluded.taken_at, taken_by = excluded.taken_by').bind(project.id, nowIso(), actor.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'binder_taken'), detail: { folders } }),
  ]);
  return json(view(await read(env, project.id)));
}

export const binderRoutes = [
  { method: 'GET', path: '/api/projects/:id/binder', handler: getBinder },
  { method: 'PUT', path: '/api/projects/:id/binder/footage', handler: saveFootage },
  { method: 'POST', path: '/api/projects/:id/binder/taken', handler: markTaken },
];
