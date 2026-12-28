// What You Got (module 'studio_list'): one profile per person, and each studio's list of people, places and gear.
// A teammate's card is their own profile, read live and never copied: they keep it, and it shows in every studio they're
// on the team of. Everyone else is a card the studio keeps; once they accept an invite, their own profile and gear show
// on it. A role and an agreement still belong to each project.
import { json, readJson, HttpError, newId, nowIso, cleanText, cleanEmail, EMAIL_RE, parseJson } from '../lib.js';
import { requireUser, needStudio, needProject, needModule, moduleOn, logStatement, ROLE_RANK } from '../access.js';
import { GEAR_TYPES, SOURCES, IMDB_RE, mergeRoles, splitRoles } from '../../../web/src/lib/studioList.js';

const MODULE = 'studio_list';
const MAX_ITEMS = 3000;
const act = (asAdmin, action) => (asAdmin ? `admin_${action}` : action);
const rank = (ctx) => (ctx.asAdmin ? 9 : ROLE_RANK[ctx.role]);
const bad = (message) => { throw new HttpError(400, 'invalid', message); };
const cleanRoles = (v) => mergeRoles((Array.isArray(v) ? v : []).map((r) => cleanText(r, 40).replace(/,/g, ' '))).slice(0, 12);
const cleanNotes = (v) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, 1000);
function cleanImdb(v) {
  const s = String(v ?? '').trim().slice(0, 200);
  if (s && !IMDB_RE.test(s)) bad('Use a full IMDb link starting with https://www.imdb.com/, or leave it empty.');
  return s;
}

/** A card's details, cleaned. Only the fields that were sent change. */
export function cleanDetails(kind, b, old = {}) {
  const out = { ...old };
  const take = (k, f) => { if (k in b) out[k] = f(b[k]); };
  const text = (n) => (v) => cleanText(v, n);
  take('notes', cleanNotes);
  if (kind === 'person') { take('roles', cleanRoles); take('phone', text(40)); take('imdb', cleanImdb); take('available', text(200)); return out; }
  take('source', (v) => (Object.hasOwn(SOURCES, v) ? v : 'own'));
  take('from', text(120));
  if (kind === 'place') { take('address', text(200)); take('parking', text(300)); take('contact', text(80)); take('phone', text(40)); return out; }
  take('type', (v) => (GEAR_TYPES.includes(v) ? v : 'Other'));
  take('count', (v) => Math.max(1, Math.min(999, Math.round(Number(v) || 1))));
  return out;
}

const cardOf = (r) => {
  const d = parseJson(r.details, {});
  const base = { id: r.id, kind: r.kind, name: r.name, notes: d.notes || '', version: r.version, away: Boolean(r.archived_at) };
  if (r.kind === 'person') return { ...base, email: r.email, roles: d.roles || [], phone: d.phone || '', imdb: d.imdb || '', available: d.available || '' };
  const owned = { source: d.source || 'own', from: d.from || '' };
  if (r.kind === 'place') return { ...base, ...owned, address: d.address || '', parking: d.parking || '', contact: d.contact || '', phone: d.phone || '' };
  return { ...base, ...owned, type: d.type || 'Other', count: d.count || 1, owner: r.user_id ? `user:${r.user_id}` : r.owner_id || '' };
};

/**
 * Everything a studio has: teammates, the people it added, places, and gear under whoever it belongs to. Someone who accepted
 * an invite to one of the studio's projects keeps their own profile too, so their roles, contact and gear show here live.
 */
export async function readList(env, studioId) {
  const q = (sql) => env.DB.prepare(sql).bind(studioId);
  const JOINED = `select x.user_id from people x join projects p on p.id = x.project_id where p.studio_id = ?1 and p.archived_at is null and x.user_id is not null
    and not exists (select 1 from people y where y.user_id = x.user_id and y.is_minor = 1)`;
  const [team, joined, rows, own, past] = (await env.DB.batch([
    q(`select m.user_id, m.title, u.name as account_name, u.email, u.source, p.name, p.roles, p.phone, p.imdb, p.available, p.version from studio_members m
      join users u on u.id = m.user_id left join profiles p on p.user_id = m.user_id where m.studio_id = ?1 order by m.added_at`),
    q(`select u.id as user_id, u.email, p.roles, p.phone, p.imdb, p.available from users u left join profiles p on p.user_id = u.id where u.id in (${JOINED})`),
    q(`select * from studio_list where studio_id = ?1 order by name collate nocase limit ${MAX_ITEMS + 1}`),
    q(`select * from studio_list where archived_at is null and (user_id in (select user_id from studio_members where studio_id = ?1) or user_id in (${JOINED})) order by name collate nocase limit ${MAX_ITEMS}`),
    q(`select x.email, x.role, x.kind, x.phone, x.profile, x.is_member, x.is_minor, p.id as project_id, p.title from people x join projects p on p.id = x.project_id
      where p.studio_id = ?1 and p.archived_at is null order by x.created_at desc`),
  ])).map((r) => r.results);
  // Shown, never copied: a box the studio left empty fills from their own profile, then from what they gave a project here.
  const show = (card, profile) => {
    const films = past.filter((x) => card.email && x.email === card.email); const adult = films.filter((x) => !x.is_minor);
    const first = (k, more) => card[k] || profile?.[k] || more || '';
    return { ...card, roles: mergeRoles(card.roles, parseJson(profile?.roles, [])), phone: first('phone', adult.find((x) => x.phone)?.phone), imdb: first('imdb', adult.map((x) => parseJson(x.profile, {}).imdb).find(Boolean)),
      available: first('available'), member: Boolean(card.member || films.some((x) => x.is_member)), films: films.map((x) => ({ id: x.project_id, title: x.title, role: x.role || (x.kind === 'actor' ? 'Cast' : 'Crew') })) };
  };
  const cards = rows.map(cardOf);
  const listed = cards.filter((c) => c.kind === 'person');
  const people = []; const cardFor = new Map();   // one person, one card: which id their gear goes under
  for (const t of team) {
    const id = `user:${t.user_id}`;
    const same = listed.find((c) => c.email && c.email === t.email);   // added by the studio before they joined the team
    if (same) cardFor.set(same.id, id);
    people.push(show({ id, kind: 'person', team: true, userId: t.user_id, title: t.title || '', name: t.name || t.account_name, email: t.email, member: t.source === 'community', hasProfile: t.version !== null,
      roles: parseJson(t.roles, []), phone: t.phone || '', imdb: t.imdb || '', available: t.available || '', notes: same?.notes || '', away: false }, same && { ...same, roles: JSON.stringify(same.roles) }));
  }
  for (const c of listed.filter((x) => !x.away && !cardFor.has(x.id))) {
    const account = c.email && joined.find((u) => u.email === c.email);
    if (account) cardFor.set(`user:${account.user_id}`, c.id);
    people.push({ ...show(c, account), typed: { roles: c.roles, phone: c.phone, imdb: c.imdb, available: c.available } });
  }
  const name = new Map(people.map((p) => [p.id, p.name]));
  const gear = [...cards.filter((c) => c.kind === 'gear' && !c.away), ...own.map(cardOf)].map((g) => ({ ...g, theirs: g.owner.startsWith('user:'), owner: cardFor.get(g.owner) || g.owner }))
    .filter((g) => !g.owner || name.has(g.owner))     // a put-away person's gear is away with them
    .map((g) => ({ ...g, ownerName: name.get(g.owner) || '' }));
  const known = new Set([...listed, ...people].map((p) => p.email).filter(Boolean));
  return { people, places: cards.filter((c) => c.kind === 'place' && !c.away), gear, away: cards.filter((c) => c.away && !cardFor.has(c.id)), canBring: new Set(past.filter((x) => !known.has(x.email)).map((x) => x.email)).size };
}

async function studioListOf({ env, actor, params }) {
  await needModule(env, MODULE);
  const ctx = await needStudio(env, actor, params.id);
  return json({ studio: { id: ctx.studio.id, name: ctx.studio.name }, me: actor.id, canEdit: rank(ctx) >= ROLE_RANK.editor, canDelete: rank(ctx) >= ROLE_RANK.producer,
    pagesOn: await moduleOn(env, 'pages'), storyOn: await moduleOn(env, 'story_dept'), ...(await readList(env, ctx.studio.id)) });
}

/** The same list from inside a project, to add people and places from. */
async function projectListOf({ env, actor, params }) {
  const ctx = await needProject(env, actor, params.id);
  await needModule(env, MODULE, ctx.project.id);
  const { people, places, gear } = await readList(env, ctx.project.studio_id);
  return json({ people, places, gear });
}

async function checkEmail(env, studioId, raw, exceptId = '') {
  const email = cleanEmail(raw);
  if (!email) return '';
  if (!EMAIL_RE.test(email)) bad('That email address doesn\'t look right. Leave it empty if you don\'t have it yet.');
  const mate = await env.DB.prepare('select u.name from studio_members m join users u on u.id = m.user_id where m.studio_id = ?1 and u.email = ?2').bind(studioId, email).first();
  if (mate) bad(`${mate.name} is on the team, so they're already here with their own profile.`);
  const row = await env.DB.prepare(`select name, archived_at from studio_list where studio_id = ?1 and kind = 'person' and email = ?2 and id <> ?3`).bind(studioId, email, exceptId).first();
  if (row) bad(row.archived_at ? `${row.name} has that email and is under Put away. Bring them back instead.` : `${row.name} is already here with that email.`);
  return email;
}

async function checkOwner(env, studioId, owner) {
  if (!owner) return null;
  const row = await env.DB.prepare(`select id from studio_list where id = ?1 and studio_id = ?2 and kind = 'person'`).bind(String(owner), studioId).first();
  if (!row) bad('Pick whose it is from the people on your list. A teammate adds their own gear on their profile.');
  return row.id;
}

function nameFrom(b, kind) {
  const name = cleanText(b.name, 120);
  if (name.length < 2) bad(kind === 'person' ? 'Add their name.' : kind === 'place' ? 'Give the place a name.' : 'Say what it is.');
  return name;
}

export const insert = (env, { studioId = null, userId = null, kind, name, email = '', ownerId = null, details, actorId }) => {
  const id = newId();
  return { id, stmt: env.DB.prepare(`insert into studio_list (id, studio_id, user_id, kind, name, email, owner_id, details, created_by, updated_by) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9)`)
    .bind(id, studioId, userId, kind, name, email, ownerId, JSON.stringify(details), actorId) };
};

async function addItem({ env, request, actor, params }) {
  await needModule(env, MODULE);
  const { studio, asAdmin } = await needStudio(env, actor, params.id, 'editor');
  const b = await readJson(request, 32 * 1024);
  if (!['person', 'place', 'gear'].includes(b.kind)) return json({ error: 'Add a person, a place or a piece of gear.' }, 400);
  if (b.kind === 'gear' && b.owner === `user:${actor.id}`) return addOwnGear(env, actor, b);
  const n = await env.DB.prepare('select count(*) as n from studio_list where studio_id = ?1').bind(studio.id).first();
  if (n.n >= MAX_ITEMS) return json({ error: 'This list is full. Put something away for good to make room.' }, 400);
  const name = nameFrom(b, b.kind);
  const email = b.kind === 'person' ? await checkEmail(env, studio.id, b.email) : '';
  const ownerId = b.kind === 'gear' ? await checkOwner(env, studio.id, b.owner) : null;
  const { id, stmt } = insert(env, { studioId: studio.id, kind: b.kind, name, email, ownerId, details: cleanDetails(b.kind, b), actorId: actor.id });
  await env.DB.batch([stmt, logStatement(env, { actor, studioId: studio.id, action: act(asAdmin, `list_${b.kind}_added`), detail: { item: id, name } })]);
  return json({ id });
}

/** A card and the asker's right to change it: their own gear, or a studio's list with editor or higher. */
async function itemCtx(env, actor, itemId, need = 'editor') {
  requireUser(actor);
  await needModule(env, MODULE);
  const item = await env.DB.prepare('select * from studio_list where id = ?1').bind(itemId).first();
  const gone = () => { throw new HttpError(404, 'not_found', 'That isn\'t on the list.'); };
  if (!item) gone();
  if (item.user_id) { if (item.user_id !== actor.id) gone(); return { item, asAdmin: false, studioId: null }; }
  const { asAdmin } = await needStudio(env, actor, item.studio_id, need);
  return { item, asAdmin, studioId: item.studio_id };
}

/** Saves a card, or puts it away and brings it back. A save from an older copy gets 409 with the newer one. */
async function updateItem({ env, request, actor, params }) {
  const { item, asAdmin, studioId } = await itemCtx(env, actor, params.itemId);
  const b = await readJson(request, 32 * 1024);
  const note = (action) => logStatement(env, { actor, studioId, action: act(asAdmin, action), detail: { item: item.id, name: item.name } });
  if (typeof b.away === 'boolean') {
    await env.DB.batch([env.DB.prepare('update studio_list set archived_at = ?2, updated_by = ?3, updated_at = ?4 where id = ?1').bind(item.id, b.away ? nowIso() : null, actor.id, nowIso()), note(b.away ? 'list_put_away' : 'list_brought_back')]);
    return json({ ok: true });
  }
  const name = 'name' in b ? nameFrom(b, item.kind) : item.name;
  const email = item.kind === 'person' && 'email' in b ? await checkEmail(env, studioId, b.email, item.id) : item.email;
  const ownerId = item.kind === 'gear' && studioId && 'owner' in b ? await checkOwner(env, studioId, b.owner) : item.owner_id;
  const base = Number.isInteger(b.baseVersion) ? b.baseVersion : item.version;
  const r = await env.DB.prepare('update studio_list set name = ?3, email = ?4, owner_id = ?5, details = ?6, version = version + 1, updated_by = ?7, updated_at = ?8 where id = ?1 and version = ?2')
    .bind(item.id, base, name, email, ownerId, JSON.stringify(cleanDetails(item.kind, b, parseJson(item.details, {}))), actor.id, nowIso()).run();
  if (!r.meta?.changes) {
    const now = await env.DB.prepare('select * from studio_list where id = ?1').bind(item.id).first();
    return json({ error: 'Someone else changed this card while you had it open. This is how it looks now.', code: 'conflict', item: cardOf(now) }, 409);
  }
  await note('list_edited').run();
  return json({ ok: true, version: base + 1 });
}

/** Gone for good, for someone who asks to be taken off. Only from Put away; a person's gear goes with them. */
async function deleteItem({ env, actor, params }) {
  const { item, asAdmin, studioId } = await itemCtx(env, actor, params.itemId, 'producer');
  if (!item.archived_at) return json({ error: 'Put it away first.' }, 400);
  await env.DB.batch([
    env.DB.prepare('delete from studio_list where owner_id = ?1').bind(item.id),
    env.DB.prepare('delete from studio_list where id = ?1').bind(item.id),
    logStatement(env, { actor, studioId, action: act(asAdmin, 'list_deleted'), detail: { kind: item.kind } }),
  ]);
  return json({ ok: true });
}

/**
 * Called when someone is added to a project, so the studio has them for the next one: a new card, or their new role on the
 * card they have. Teammates are left alone, because their own profile is their card. Does nothing while the module is off.
 */
export async function keepOnList(env, { project, actor, person }) {
  if (!(await moduleOn(env, MODULE, project.id))) return [];
  const roles = person.kind === 'actor' ? ['Actor'] : splitRoles(person.role);   // a character's name isn't a role to reuse
  const mate = await env.DB.prepare('select 1 from studio_members m join users u on u.id = m.user_id where m.studio_id = ?1 and u.email = ?2').bind(project.studio_id, person.email).first();
  if (mate) return [];
  const row = await env.DB.prepare(`select id, details, archived_at from studio_list where studio_id = ?1 and kind = 'person' and email = ?2`).bind(project.studio_id, person.email).first();
  if (!row) return [newCard(env, { studioId: project.studio_id, name: person.name, email: person.email, roles, actorId: actor.id })];
  const d = parseJson(row.details, {});
  const merged = cleanRoles([...(d.roles || []), ...roles]);
  if (merged.length === (d.roles || []).length && !row.archived_at) return [];
  return [env.DB.prepare('update studio_list set details = ?2, version = version + 1, archived_at = null, updated_by = ?3, updated_at = ?4 where id = ?1').bind(row.id, JSON.stringify({ ...d, roles: merged }), actor.id, nowIso())];
}

/** A person's card from a project. Two people adding them at once leaves one card. */
const newCard = (env, { studioId, name, email, roles, actorId }) => env.DB.prepare(`insert or ignore into studio_list (id, studio_id, kind, name, email, details, created_by, updated_by) values (?1, ?2, 'person', ?3, ?4, ?5, ?6, ?6)`)
  .bind(newId(), studioId, name, email, JSON.stringify({ roles: cleanRoles(roles) }), actorId);

/** Everyone already on this studio's projects who isn't on the list yet. */
async function bringPeople({ env, actor, params }) {
  await needModule(env, MODULE);
  const { studio, asAdmin } = await needStudio(env, actor, params.id, 'editor');
  const past = (await env.DB.prepare(`select x.name, x.email, x.role, x.kind from people x join projects p on p.id = x.project_id where p.studio_id = ?1 and p.archived_at is null
    and not exists (select 1 from studio_list l where l.studio_id = ?1 and l.kind = 'person' and l.email = x.email)
    and not exists (select 1 from studio_members m join users u on u.id = m.user_id where m.studio_id = ?1 and u.email = x.email) order by x.created_at desc`).bind(studio.id).all()).results;
  const each = new Map();
  for (const x of past) {
    const e = each.get(x.email) || { name: x.name, roles: [] };
    e.roles = mergeRoles(e.roles, x.kind === 'actor' ? ['Actor'] : splitRoles(x.role)); each.set(x.email, e);
  }
  const stmts = [...each].slice(0, 500).map(([email, e]) => newCard(env, { studioId: studio.id, name: e.name, email, roles: e.roles, actorId: actor.id }));
  if (stmts.length) await env.DB.batch([...stmts, logStatement(env, { actor, studioId: studio.id, action: act(asAdmin, 'list_brought_from_projects'), detail: { count: stmts.length } })]);
  return json({ ok: true, added: stmts.length });
}

// --- Your own profile ------------------------------------------------------------------------------------

async function readProfile(env, actor) {
  const p = await env.DB.prepare('select * from profiles where user_id = ?1').bind(actor.id).first();
  const gear = (await env.DB.prepare('select * from studio_list where user_id = ?1 and archived_at is null order by name collate nocase').bind(actor.id).all()).results.map(cardOf);
  const studios = (await env.DB.prepare('select s.id, s.name from studio_members m join studios s on s.id = m.studio_id where m.user_id = ?1 and s.archived_at is null order by m.added_at').bind(actor.id).all()).results;
  return { profile: { name: p?.name || actor.name, email: actor.email, roles: parseJson(p?.roles, []), phone: p?.phone || '', imdb: p?.imdb || '', available: p?.available || '', version: p?.version || 0 }, gear, studios };
}

async function getProfile({ env, actor }) {
  requireUser(actor);
  await needModule(env, MODULE);
  return json(await readProfile(env, actor));
}

async function saveProfile({ env, request, actor }) {
  requireUser(actor);
  await needModule(env, MODULE);
  const b = await readJson(request, 32 * 1024);
  const name = cleanText(b.name, 100);
  if (name.length < 2) return json({ error: 'Add your name, the way you want it credited.' }, 400);
  const d = cleanDetails('person', { roles: b.roles, phone: b.phone, imdb: b.imdb, available: b.available });
  // The name on their account stays the source; only a different one is kept here.
  const r = await env.DB.prepare(`insert into profiles (user_id, name, roles, phone, imdb, available, updated_at) select ?1, ?2, ?3, ?4, ?5, ?6, ?7 where true
    on conflict (user_id) do update set name = excluded.name, roles = excluded.roles, phone = excluded.phone, imdb = excluded.imdb, available = excluded.available, version = profiles.version + 1, updated_at = excluded.updated_at
    where profiles.version = ?8`).bind(actor.id, name === actor.name ? '' : name, JSON.stringify(d.roles), d.phone, d.imdb, d.available, nowIso(), Number.isInteger(b.baseVersion) ? b.baseVersion : 0).run();
  if (!r.meta?.changes) return json({ error: 'You changed your profile somewhere else. This is how it looks now.', code: 'conflict', ...(await readProfile(env, actor)) }, 409);
  return json(await readProfile(env, actor));
}

async function addOwnGear(env, actor, b) {
  const n = await env.DB.prepare('select count(*) as n from studio_list where user_id = ?1').bind(actor.id).first();
  if (n.n >= 500) return json({ error: 'That\'s as much gear as one profile holds.' }, 400);
  const { id, stmt } = insert(env, { userId: actor.id, kind: 'gear', name: nameFrom(b, 'gear'), details: cleanDetails('gear', b), actorId: actor.id });
  await stmt.run();
  return json({ id });
}

async function addMyGear({ env, request, actor }) {
  requireUser(actor);
  await needModule(env, MODULE);
  return addOwnGear(env, actor, await readJson(request, 32 * 1024));
}

/** For the signed-in person's own record: null while the module is off, or whether they've filled in their profile. */
export async function profileState(env, userId) {
  if (!(await moduleOn(env, MODULE))) return null;
  return Boolean(await env.DB.prepare('select 1 from profiles where user_id = ?1').bind(userId).first());
}

export const studioListRoutes = [
  { method: 'GET', path: '/api/studios/:id/list', handler: studioListOf },
  { method: 'POST', path: '/api/studios/:id/list', handler: addItem },
  { method: 'POST', path: '/api/studios/:id/list/bring', handler: bringPeople },
  { method: 'GET', path: '/api/projects/:id/list', handler: projectListOf },
  { method: 'PATCH', path: '/api/list/:itemId', handler: updateItem },
  { method: 'DELETE', path: '/api/list/:itemId', handler: deleteItem },
  { method: 'GET', path: '/api/me/profile', handler: getProfile },
  { method: 'PUT', path: '/api/me/profile', handler: saveProfile },
  { method: 'POST', path: '/api/me/gear', handler: addMyGear },
];
