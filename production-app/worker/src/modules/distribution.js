// Distribution (module 'distribution'): where a film is headed and what each place needs. What Chain of Title, the edit, the marketing kit
// and the festival run already know is read from them every time and never copied. Offers and insurance quotes are only for producers.
import { json, readJson, HttpError, parseJson } from '../lib.js';
import { moduleOn, needModule, needProject, ROLE_RANK } from '../access.js';
import { rowOf, save, viewOf } from '../together.js';
import { report } from './cot.js';
import { allOf } from './marketing.js';
import * as D from '../../../web/src/lib/distribution.js';
import * as F from '../../../web/src/lib/festivals.js';
import * as P from '../../../web/src/lib/postPlan.js';
import { haveOf } from '../../../web/src/lib/sendOut.js';

const KEPT = { table: 'film_delivery', rules: D, part: 'sheet', clean: D.cleanSheet, said: 'distribution_changed' }; const OFFERS = { table: 'film_offers', rules: D.OFFERS, part: 'deals', clean: D.cleanOffers, said: 'offers_changed' };
const ctxFor = async (env, actor, id, need = 'editor') => { const ctx = await needProject(env, actor, id, need); await needModule(env, 'distribution', ctx.project.id); return ctx; };
const tidy = (clean, b) => { try { clean(b); } catch (e) { throw new HttpError(400, 'bad_answer', e.message); } };

/** What the other parts of the app say about this film, each only while it's on. */
async function foundFor(env, project, producer) {
  const id = project.id; const [kit, cot, cuts, sound, footage, fests, out] = await Promise.all(['marketing', 'cot', 'cuts', 'sound', 'footage', 'festivals', 'send_out'].map((m) => moduleOn(env, m, id)));
  const [marketing, chain, post, setup, run, offers, films] = await Promise.all([kit ? allOf(env, project) : null, cot ? report(env, project) : null, cuts || sound ? rowOf(env, 'post_plans', id) : null, footage ? env.DB.prepare('select fps, size from footage_setups where project_id = ?1').bind(id).first() : null, kit && fests ? rowOf(env, 'film_festivals', id) : null, producer ? rowOf(env, 'film_offers', id) : null, out ? env.DB.prepare('select kind, facts from film_files where project_id = ?1 and state <> \'loading\'').bind(id).all() : null]);
  return D.foundFrom({ status: project.status, marketing, cot: chain, post: post ? viewOf(P, post) : null, sound, music: chain?.items.filter((i) => i.category === 'music') ?? [], setup, run: kit && fests ? viewOf(F, run) : null, offers: parseJson(offers?.offers, []), files: films ? haveOf(films.results.map((f) => ({ kind: f.kind, facts: parseJson(f.facts, {}) }))) : null });
}
const isProducer = ({ role, asAdmin }) => asAdmin || ROLE_RANK[role] >= ROLE_RANK.producer;
async function getSheet({ env, actor, params }) { const ctx = await ctxFor(env, actor, params.id); const [row, found] = await Promise.all([rowOf(env, 'film_delivery', ctx.project.id), foundFor(env, ctx.project, isProducer(ctx))]); return json({ sheet: viewOf(D, row), found, film: { title: ctx.project.title } }); }
async function saveSheet({ env, request, actor, params }) { const ctx = await ctxFor(env, actor, params.id); const b = await readJson(request, 1024 * 1024); tidy(D.cleanSheet, b); return save(env, KEPT, ctx, actor, b); }
async function getOffers({ env, actor, params }) { const { project } = await ctxFor(env, actor, params.id, 'producer'); return json({ deals: viewOf(D.OFFERS, await rowOf(env, 'film_offers', project.id)) }); }
async function saveOffers({ env, request, actor, params }) { const ctx = await ctxFor(env, actor, params.id, 'producer'); const b = await readJson(request, 1024 * 1024); tidy(D.cleanOffers, b); return save(env, OFFERS, ctx, actor, b); }

/** Every day these films have to deliver something by, for the dates board and the dashboard. `producerOf` are the ones whose offers this person may see. */
export async function deliveryDays(env, ids, producerOf = []) {
  if (!ids.length) return new Map(); const q = (table, col, list) => env.DB.prepare(`select project_id, ${col} as v from ${table} where project_id in (select value from json_each(?1))`).bind(JSON.stringify(list)).all().then((r) => new Map(r.results.map((x) => [x.project_id, parseJson(x.v, [])])));
  const [ticks, offers] = await Promise.all([q('film_delivery', 'ticks', ids), q('film_offers', 'offers', ids.filter((id) => producerOf.includes(id)))]); return new Map(ids.map((id) => [id, D.daysOf({ ticks: ticks.get(id) ?? [] }, offers.get(id) ?? [])]));
}

export const distributionRoutes = [
  { method: 'GET', path: '/api/projects/:id/distribution', handler: getSheet }, { method: 'PUT', path: '/api/projects/:id/distribution', handler: saveSheet },
  { method: 'GET', path: '/api/projects/:id/distribution/offers', handler: getOffers }, { method: 'PUT', path: '/api/projects/:id/distribution/offers', handler: saveOffers },
];
