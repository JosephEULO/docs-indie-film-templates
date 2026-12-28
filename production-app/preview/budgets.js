// The two budgets in the React Native preview. The made-up film's budget is part way there, so every kind of line can be seen: priced and
// not, answered and not. Every price in it is made up. What's changed here stays while the page is open. Same rules as the server.
import * as T from '../web/src/lib/twoBudgets.js';

const D = 100;   // dollars
export function makeBudgets({ rec, project, ok, copy, money, list, ask }) {
  const sw = { id: 'two_budgets', label: 'Two budgets', phase: 'phase2' };
  for (const k of Object.keys(rec)) if (/^\/api\/projects\/[^/]+$/.test(k) && rec[k].modules && !rec[k].modules.some((m) => m.id === sw.id)) rec[k].modules.push({ ...sw, appOn: true, on: true });
  if (!rec['/api/admin'].modules.some((m) => m.id === sw.id)) rec['/api/admin'].modules.push({ ...sw, enabled: true });
  const kept = new Map(); const by = rec['/api/me'].user.name; const on = (p, m) => Boolean(rec[`/api/projects/${p}`]?.modules.find((x) => x.id === m)?.on); const inPlan = new Map();
  async function around(p) {
    const at = `/api/projects/${p}`; const script = on(p, 'script'); const schedule = script && on(p, 'schedule'); const [s, plan] = await Promise.all([script ? ask(`${at}/script`) : null, schedule ? ask(`${at}/schedule`) : null]);
    const scenes = (s?.scenes ?? []).map((x) => ({ id: x.id, number: x.number, heading: x.heading, int_ext: x.int_ext, location: x.location, time_of_day: x.time_of_day, eighths: x.eighths, items: x.items.map((i) => ({ category: i.category, label: i.label })) }));
    const shoot = T.shootOf({ days: plan?.plan.days ?? [], perDay: plan?.plan.perDay, off: plan?.plan.off, scenes, dates: rec[at].project.dates ?? {} }); const L = on(p, 'studio_list') ? list() : null;
    return { script, schedule, listOn: Boolean(L), reportOn: on(p, 'budget_report'), scenes, shoot, list: L ? [...L.gear.map((g) => ({ id: g.id, kind: 'gear', name: g.name, type: g.type, source: g.source, count: g.count, whose: g.ownerName || '' })), ...L.places.map((x) => ({ id: x.id, kind: 'place', name: x.name, source: x.source })), ...L.people.map((x) => ({ id: x.id, kind: 'person', name: x.name, roles: x.roles }))] : [] };
  }
  /** Part of what a film like this could cost. The figures aren't anybody's. */
  function sample(x) {
    const put = { writer: [2000 * D, 'have', null, 'Sam Rivera'], producer: [3000 * D, 'have', null, 'Sam Rivera'], director: [800 * D, 'have', null, 'Sam Rivera'], dp: [750 * D, 'price', 300 * D], ad: [500 * D, ''], gaffer: [450 * D, 'price', 200 * D], sound: [600 * D, 'price', 250 * D], art: [350 * D, 'without'], wardrobe: [350 * D, ''], hmu: [400 * D, 'price', 200 * D], pa: [200 * D, 'price', 100 * D], driver: [250 * D, 'without'], editor: [4000 * D, 'have', null, 'Sam Rivera'],
      camera: [550 * D, 'have', null, 'Sony FX6, Cal Ortiz'], lenses: [220 * D, 'have', null, 'Prime lenses, 24 35 50 85, Cal Ortiz'], lights: [400 * D, ''], mics: [175 * D, 'full'], permits: [300 * D, 'full'], insurance: [900 * D, 'full'], food: [25 * D, 'price', 14 * D], van: [140 * D, ''], drives: [180 * D, 'full'], color: [1500 * D, ''], mix: [null, ''], titles: [null, 'have', null, 'Sam Rivera'], music: [null, ''], poster: [600 * D, 'without'], entries: [450 * D, 'full'] };
    const script = { 'cast|rhea': [400 * D, 'price', 150 * D], 'cast|cook': [300 * D, 'price', 125 * D], 'cast|june': [300 * D, 'price', 125 * D], 'extras|2 diner patrons': [120 * D, 'have', null, 'Friends of the crew'], 'place|rooftop': [900 * D, 'have', null, 'Our rooftop'], 'place|all-night diner': [1400 * D, ''], 'place|bus stop': [0, 'full'], 'sfx|rain on windows': [350 * D, ''] };
    const lines = T.offersOf({ scenes: x.scenes, shoot: x.shoot, now: T.EMPTY }).flatMap((g) => g.lines).filter((l) => l.from !== 'props|coffee pot').map((l) => { const [rate = null, b = '', ours = null, have = ''] = script[l.from] ?? put[l.from.split('|')[1]] ?? []; return { ...l, rate, b, ours, have }; });
    return { lines, cushion: 10, skipped: [], version: 1, updatedAt: null, updatedByName: 'Sam Rivera' };
  }
  const of = (p, x) => { if (!kept.has(p)) kept.set(p, p === project ? sample(x) : { ...copy(T.EMPTY), version: 0, updatedAt: null, updatedByName: '' }); return kept.get(p); };
  return (method, path, b) => {
    const m = /^\/api\/projects\/([^/]+)\/budgets(\/plan)?$/.exec(path); const p = m?.[1]; if (!m || !rec[`/api/projects/${p}`]) return null; const off = (x) => ok({ error: 'This part of the app is switched off.', code: 'module_off', ...x }, 403); if (!on(p, 'two_budgets')) return off();
    return around(p).then((x) => {
      const was = of(p, x);
      if (m[2]) { if (!x.reportOn) return off(); const lines = T.planOf(was, x.shoot); if (!lines.length) return ok({ error: 'The B budget has nothing with a price on it yet.' }, 400); money.plan(p, lines); inPlan.set(p, { lines: lines.length, cents: lines.reduce((n, l) => n + l.cents, 0) }); return ok({ ok: true, inPlan: inPlan.get(p) }); }
      if (method === 'GET') return ok(copy({ budget: was, ...x, inPlan: x.reportOn ? inPlan.get(p) ?? { lines: 0, cents: 0 } : null, canEdit: true }));
      if (b.baseVersion !== was.version) return ok({ error: 'Someone else changed this while you were working on it.', code: 'conflict', budget: copy(was) }, 409);
      let f; try { f = T.cleanBudget(b); } catch (e) { return ok({ error: e.message }, 400); } const next = { ...was, ...f, version: was.version + 1, updatedAt: new Date().toISOString(), updatedByName: by }; kept.set(p, next); return ok({ ok: true, budget: copy(next) });
    });
  };
}
