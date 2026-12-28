// Cash in, cash out, and who is owed (module 'obligations'). Producers write down what came in and what was paid. What each person was
// promised is read from their deal memo every time, and what the film cost from Expenses and Timecards. The app never moves money, and no
// bank details are kept. Each person sees their own promises and payments on their own page, and nothing about anyone else.
import { json, readJson, HttpError, nowIso, parseJson, today } from '../lib.js';
import { logStatement, moduleOn, needModule, needProject } from '../access.js';
import { SIGNED_STATUSES } from '../delivery.js';
import { rowOf, save, viewOf } from '../together.js';
import { buildReport } from './money.js';
import { mine } from './people.js';
import * as O from '../../../web/src/lib/obligations.js';

const KEPT = { table: 'film_money', rules: O, part: 'money', said: 'money_changed' };
const ctxFor = async (env, actor, id) => { const ctx = await needProject(env, actor, id, 'producer'); await needModule(env, 'obligations', ctx.project.id); return ctx; };
const personOf = (p) => ({ id: p.id, name: p.name, kind: p.kind, role: p.role, signed: SIGNED_STATUSES.includes(p.status), deal: parseJson(p.deal, {}) });

async function foundFor(env, project) {
  const id = project.id; const [cards, spent, dist] = await Promise.all(['timecards', 'expenses', 'distribution'].map((m) => moduleOn(env, m, id)));
  const [people, report, offers, back] = await Promise.all([env.DB.prepare("select id, name, kind, role, status, deal from people where project_id = ?1 and status not in ('Invited', 'Profile complete') order by kind, name").bind(id).all(), cards || spent ? buildReport(env, project) : null, dist ? env.DB.prepare('select offers from film_offers where project_id = ?1').bind(id).first() : null,
    spent ? env.DB.prepare("select coalesce(sum(amount_cents), 0) as n from expenses where project_id = ?1 and status = 'approved' and paid_with = 'own_money'").bind(id).first() : null]);
  return O.foundFrom({ people: people.results.map(personOf), report, offers: dist ? parseJson(offers?.offers, []) : null, back: back?.n ?? 0 });
}
async function getMoney({ env, actor, params }) { const { project } = await ctxFor(env, actor, params.id); const [row, found] = await Promise.all([rowOf(env, 'film_money', project.id), foundFor(env, project)]); return json({ money: viewOf(O, row), found }); }
async function saveMoney({ env, request, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id); const b = await readJson(request, 2 * 1024 * 1024); let f; try { f = O.cleanMoney(b); } catch (e) { throw new HttpError(400, 'bad_answer', e.message); }
  if (f.paid) f.paid = O.keepGot(f.paid, parseJson((await rowOf(env, 'film_money', ctx.project.id))?.paid, []));   // only the person who was paid can say they got it
  return save(env, { ...KEPT, clean: () => f }, ctx, actor, b);
}

async function mineAt(env, actor, id) { const got = await mine(env, actor, id); await needModule(env, 'obligations', got.project.id); return got; }
async function getMine({ env, actor, params }) {
  const { person, project } = await mineAt(env, actor, params.id); if (!SIGNED_STATUSES.includes(person.status)) return json({ promises: [], payments: [], schedule: '' });
  return json({ ...O.mineFrom(viewOf(O, await rowOf(env, 'film_money', project.id)), personOf(person)), title: project.title });
}
async function gotIt({ env, request, actor, params }) {
  const { person, project } = await mineAt(env, actor, params.id); const { payment } = await readJson(request);
  for (let go = 0; go < 4; go += 1) {
    const row = await rowOf(env, 'film_money', project.id); const paid = parseJson(row?.paid, []); const it = paid.find((p) => p.id === payment && p.who === person.id); if (!it) return json({ error: 'That payment isn\'t here any more. Ask your producer about it.' }, 404); if (it.got) return json({ ok: true });
    const r = await env.DB.prepare('update film_money set paid = ?3, version = version + 1, updated_by = ?4, updated_at = ?5 where project_id = ?1 and version = ?2').bind(project.id, row.version, JSON.stringify(paid.map((p) => (p === it ? { ...p, got: today() } : p))), actor.id, nowIso()).run();
    if (r.meta?.changes) { await logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: 'payment_got' }).run(); return json({ ok: true }); }
  }
  return json({ error: 'Somebody is changing this right now. Try again in a moment.' }, 409);
}

/** Reports to send and the days shares come up, for the dates board and the dashboard. Only for projects this person runs. */
export async function moneyDays(env, projects) {
  return new Map(await Promise.all(projects.map(async (p) => { const row = await rowOf(env, 'film_money', p.id); return [p.id, row ? O.daysOf(viewOf(O, row), await foundFor(env, p)) : []]; })));
}

export const obligationsRoutes = [
  { method: 'GET', path: '/api/projects/:id/obligations', handler: getMoney }, { method: 'PUT', path: '/api/projects/:id/obligations', handler: saveMoney },
  { method: 'GET', path: '/api/me/work/:id/obligations', handler: getMine }, { method: 'POST', path: '/api/me/work/:id/obligations/got', handler: gotIt },
];
