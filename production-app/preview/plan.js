// The sample's logline, premise and beats. Changes stay until the page is reloaded. The sample itself was recorded before this
// module existed, so its switch is added here.
import { cleanPlan, EMPTY, tooLong } from '../web/src/lib/storyPlan.js';

const beat = (n, text, does = '', hint = '') => ({ id: `s${n}`, text, hint, moves: does.includes('m'), reveals: does.includes('r') });
const BLOOM = { ...EMPTY, genres: ['Mystery', 'Drama'], type: 'Short', minutes: 12, angle: 'It\'s about why she watches, not about who controls the lights.',
  logline: 'A woman who knows the exact order her city\'s lights come on has one night to find out why they came on wrong.', tries: ['Every night the city lights come on in the same order. Tonight they don\'t, and only Rhea notices.'],
  premise: 'Rhea has watched the lights come on from the same roof every night for six years. It\'s the last thing she and her sister did together. When the order changes, she goes looking for the reason, and finds June waiting at a bus stop, trying to leave without saying so.',
  beats: [beat(1, 'Rhea counts the lights from the roof. One block comes on out of turn.', 'm', 'Where we find them'), beat(2, 'At the diner she trades a matchbook for a name. The cook has noticed it too.', 'm', 'What gets in the way'), beat(3, 'June waits at the bus stop. She\'s the one who changed the lights, so Rhea would come looking.', 'mr', 'What they try'), beat(4, 'Rhea packs a single bag.', '', 'What it costs them'), beat(5, '', '', 'Where we leave them')] };
const FERRY = { ...EMPTY, genres: ['Horror'], angle: 'It\'s about the captain, not the passengers. She could stop any time she wants to.' };

export function makePlans({ rec, items, studio, ok, copy }) {
  const plans = new Map(); const by = 'Sam Rivera';
  for (const k of Object.keys(rec)) if (/^\/api\/projects\/[^/]+$/.test(k) && rec[k].modules && !rec[k].modules.some((m) => m.id === 'story_plan')) { const at = rec[k].modules.findIndex((m) => m.id === 'story_guide'); rec[k].modules.splice(at + 1, 0, { id: 'story_plan', label: 'Logline, premise and beats', phase: 'phase2', appOn: true, on: true }); }
  for (const i of items.values()) if (i.title === 'Static Bloom') plans.set(i.id, { ...copy(BLOOM), version: 1 }); else if (/^A ferry/.test(i.body)) plans.set(i.id, { ...copy(FERRY), version: 1 });
  const project = (i) => (i.project ? rec[`/api/projects/${i.project.id}`]?.project : null);
  const view = (i) => { const p = project(i); return { ...EMPTY, version: 0, updatedAt: null, updatedByName: '', ...copy(plans.get(i.id) ?? {}), ...(p ? { type: p.type === 'Other' ? '' : p.type } : {}) }; };
  const one = (i) => { const p = project(i); return ok({ item: { id: i.id, kind: i.kind, title: i.title, body: i.body, filename: i.filename, sceneCount: i.sceneCount, away: i.away }, project: p ? { id: p.id, title: p.title } : null, studio: { id: studio, name: 'Lantern Street Films' }, plan: view(i), canEdit: true, canType: true, pagesOn: true, listOn: true, guide: { on: true, connected: true, sample: true } }); };
  return {
    type: (id) => plans.get(id)?.type,
    on(method, path, b) {
      const s = /^\/api\/story\/([^/]+)\/plan$/.exec(path); const p = /^\/api\/projects\/([^/]+)\/plan$/.exec(path);
      if (s) {
        const i = items.get(s[1]); if (!i) return ok({ error: 'That idea does not exist.' }, 404); if (method === 'GET') return one(i);
        const { baseVersion, ...f } = b; if (tooLong(f)) return ok({ error: 'That is more than it can hold.' }, 413); const film = project(i); const c = cleanPlan(f); if (film && 'type' in c) film.type = c.type || 'Other';
        plans.set(i.id, { ...view(i), ...c, version: (plans.get(i.id)?.version ?? 0) + 1, updatedAt: new Date().toISOString(), updatedByName: by }); i.updatedAt = new Date().toISOString(); return ok({ ok: true, plan: view(i) });
      }
      if (p) {
        let i = [...items.values()].find((x) => x.project?.id === p[1] && !x.away); if (!i && method === 'GET') return ok({ item: null, canEdit: true });
        if (!i) { const now = new Date().toISOString(); const film = rec[`/api/projects/${p[1]}`].project; i = { id: `new-${items.size + 1}`, studioId: studio, kind: 'napkin', title: film.title, body: '', filename: '', format: '', pageCount: null, sceneCount: 0, scenes: [], warnings: [], version: 1, project: { id: film.id, title: film.title }, createdAt: now, updatedAt: now, updatedByName: by, away: false }; items.set(i.id, i); }
        return one(i);
      }
      return null;
    },
  };
}
