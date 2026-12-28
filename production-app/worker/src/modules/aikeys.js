// Each person's own AI key (module 'story_guide'). They bring one from Claude, Gemini or OpenAI, their account there pays for what they
// ask, and only their own guide uses it: a teammate never does, and neither does a Super Admin working in their studio. A key goes in
// and never comes out again. What anyone sees afterwards is which service it's for and its last four characters.
import { json, readJson, HttpError, nowIso, seal, unseal, sha256Hex, underLimit } from '../lib.js';
import { requireUser, needModule, moduleOn, logStatement } from '../access.js';
import { looksLike, serviceOf } from '../../../web/src/lib/guide.js';
import { problem, tryKey } from '../ai.js';

const USE = 'ai-key'; const rowOf = (userId, service) => `${userId}/${service}`;
const shown = (r) => ({ service: r.service, last4: r.last4, inUse: r.in_use === 1, trouble: r.trouble, addedAt: r.added_at, usedAt: r.used_at });
const mine = async (env, userId) => (await env.DB.prepare('select * from ai_keys where user_id = ?1 order by added_at').bind(userId).all()).results;
const answer = async (env, actor) => json({ keys: (await mine(env, actor.id)).map(shown) });

/** Which service their guide answers with, or null. Also null on a database that doesn't have the table yet. */
export async function guideService(env, actor) {
  if (!actor) return null;
  try { return (await env.DB.prepare('select service from ai_keys where user_id = ?1 and in_use = 1').bind(actor.id).first())?.service ?? null; } catch { return null; }
}
/** What a story screen needs to know: whether the guide is on here, and whether the person asking can use it. */
export async function guideState(env, actor, projectId = null) {
  const on = await moduleOn(env, 'story_guide', projectId); const service = on ? await guideService(env, actor) : null;
  return { on, connected: Boolean(service), service };
}
/** The key itself, for the one request being made with it. */
export async function openKey(env, actor) {
  const r = await env.DB.prepare('select service, sealed from ai_keys where user_id = ?1 and in_use = 1').bind(actor.id).first();
  if (!r) throw new HttpError(409, 'ai_no_key', 'Add your own AI key first, and the guide can answer.');
  const key = await unseal(env, USE, rowOf(actor.id, r.service), r.sealed);
  if (!key) { await setTrouble(env, actor, r.service, 'key'); throw problem(r.service, 'key'); }
  return { service: r.service, key };
}
export const setTrouble = (env, actor, service, trouble) => env.DB.prepare('update ai_keys set trouble = ?3, used_at = case when ?3 = \'\' then ?4 else used_at end where user_id = ?1 and service = ?2').bind(actor.id, service, trouble, nowIso()).run();

async function listKeys({ env, actor }) { requireUser(actor); await needModule(env, 'story_guide'); return answer(env, actor); }

async function addKey({ env, request, actor, params }) {
  requireUser(actor); await needModule(env, 'story_guide');
  const s = serviceOf(params.service); if (!s) throw new HttpError(404, 'not_found', 'Pick Claude, Gemini or OpenAI.');
  const key = String((await readJson(request, 4096)).key ?? '').trim();
  if (!/^[\x21-\x7e]{20,400}$/.test(key)) return json({ error: `That doesn't look like a whole ${s.name} key. Copy it again from ${s.name}'s own page.`, code: 'ai_key_shape' }, 400);
  const other = looksLike(key); if (other && other !== s.id) return json({ error: `That looks like a key from ${serviceOf(other).name}. Pick ${serviceOf(other).name} above and add it there.`, code: 'ai_key_shape' }, 400);
  if (!(await underLimit(env, 'ai_key', await sha256Hex(actor.id), 20, 40))) throw new HttpError(429, 'slow_down', 'You\'ve tried a lot of keys. Wait an hour and try again.');
  const said = await tryKey(s.id, key); if (said === 'key') throw problem(s.id, 'key');
  // Anything else (no answer, a key that may only write, an empty account) isn't proof the key is wrong, so it's kept and the guide says what it finds.
  await env.DB.batch([
    env.DB.prepare('update ai_keys set in_use = 0 where user_id = ?1').bind(actor.id),
    env.DB.prepare(`insert into ai_keys (user_id, service, sealed, last4, in_use, trouble, added_at) values (?1, ?2, ?3, ?4, 1, ?5, ?6)
      on conflict (user_id, service) do update set sealed = excluded.sealed, last4 = excluded.last4, in_use = 1, trouble = excluded.trouble, added_at = excluded.added_at, used_at = null`)
      .bind(actor.id, s.id, await seal(env, USE, rowOf(actor.id, s.id), key), key.slice(-4), said === 'credit' ? 'credit' : '', nowIso()),
    logStatement(env, { actor, action: 'ai_key_added', detail: { service: s.name } }),
  ]);
  const r = await answer(env, actor); return said && said !== 'credit' ? json({ ...(await r.json()), unchecked: true }) : r;
}
async function useKey({ env, actor, params }) {
  requireUser(actor); await needModule(env, 'story_guide');
  if (!(await env.DB.prepare('select 1 from ai_keys where user_id = ?1 and service = ?2').bind(actor.id, params.service).first())) throw new HttpError(404, 'not_found', 'You haven\'t added a key for that one.');
  await env.DB.prepare('update ai_keys set in_use = (service = ?2) where user_id = ?1').bind(actor.id, params.service).run(); return answer(env, actor);
}
/** Works with the switch off too, so someone can always take their key back. */
async function dropKey({ env, actor, params }) {
  requireUser(actor);
  try {
    const r = await env.DB.prepare('delete from ai_keys where user_id = ?1 and service = ?2').bind(actor.id, params.service).run();
    if (r.meta?.changes) await env.DB.batch([
      env.DB.prepare('update ai_keys set in_use = 1 where user_id = ?1 and not exists (select 1 from ai_keys where user_id = ?1 and in_use = 1) and service = (select service from ai_keys where user_id = ?1 order by added_at desc limit 1)').bind(actor.id),
      logStatement(env, { actor, action: 'ai_key_removed', detail: { service: serviceOf(params.service)?.name ?? '' } }),
    ]);
  } catch (e) { if (/no such table/i.test(String(e?.message))) return json({ keys: [] }); throw e; }
  return answer(env, actor);
}

export const aiKeyRoutes = [
  { method: 'GET', path: '/api/me/ai', handler: listKeys },
  { method: 'PUT', path: '/api/me/ai/:service', handler: addKey },
  { method: 'POST', path: '/api/me/ai/:service/use', handler: useKey },
  { method: 'DELETE', path: '/api/me/ai/:service', handler: dropKey },
];
