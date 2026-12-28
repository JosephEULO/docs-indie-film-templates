// Getting ready to shoot in the React Native preview. The made-up film is part way through: some of the crew is found, one place is
// locked, and a few props have somewhere to come from. Everyone and everything in it is made up. What's changed here stays while the page
// is open. Same rules as the server.
import * as R from '../web/src/lib/ready.js';

export function makeReadies({ rec, project, ok, copy, list, ask }) {
  const sw = { id: 'ready', label: 'Get ready to shoot', phase: 'phase2' }; for (const k of Object.keys(rec)) if (/^\/api\/projects\/[^/]+$/.test(k) && rec[k].modules && !rec[k].modules.some((m) => m.id === sw.id)) rec[k].modules.push({ ...sw, appOn: true, on: true }); if (!rec['/api/admin'].modules.some((m) => m.id === sw.id)) rec['/api/admin'].modules.push({ ...sw, enabled: true });
  const me = rec['/api/me'].user; const on = (p, m) => Boolean(rec[`/api/projects/${p}`]?.modules.find((x) => x.id === m)?.on); const sheets = new Map(); const blank = () => ({ ...copy(R.EMPTY), version: 0, updatedAt: null, updatedByName: '' });
  const ahead = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  function sample() {
    const card = (kind, name) => list()[kind].find((x) => x.name === name)?.id ?? ''; const B = R.blank;
    return { ...blank(), version: 1, updatedByName: me.name, people: [B('people', { id: 'w-wren', card: card('people', 'Wren Hale'), name: 'Wren Hale', said: 'asked' }), B('people', { id: 'w-sam', card: card('people', 'Sam Rivera'), name: 'Sam Rivera', said: 'yes' })],
      crew: [B('crew', { id: 'director', who: 'w-sam' }), B('crew', { id: 'producer', who: 'w-sam' }), B('crew', { id: 'hmu', who: 'w-wren' }), B('crew', { id: 'wardrobe', who: 'w-wren' }), B('crew', { id: 'driver', skip: true })],
      rehearsals: [B('rehearsals', { id: 'h-1', on: ahead(4), at: 1110, where: 'Our rooftop', who: ['Rhea Vance', 'Mara Lin'], scenes: ['4'] }), B('rehearsals', { id: 'h-2', on: ahead(7), at: 1020, online: true, where: 'https://example.test/call/cook', who: ['Leo Park'], scenes: ['2'] })],
      spots: [B('spots', { id: 's-diner', place: 'place|all-night diner', card: card('places', 'Moonlight Diner'), name: 'Moonlight Diner', state: 'locked' }), B('spots', { id: 's-roof', place: 'place|rooftop', card: card('places', 'Our rooftop'), name: 'Our rooftop', state: 'asked' }), B('spots', { id: 's-stage', place: 'place|rhea\'s apartment', card: card('places', 'Stage B'), name: 'Stage B', state: 'idea' })],
      things: [B('things', { id: 'props|matchbook', name: 'Matchbook', kind: 'props', source: 'make', from: 'Sam Rivera', got: true }), B('things', { id: 'props|coffee pot', name: 'Coffee pot', kind: 'props', source: 'borrow', from: 'Dee at the diner' }), B('things', { id: 'gear|camera', name: 'Camera package', kind: 'gear', source: 'own', from: 'Sony FX6, Cal Ortiz' })],
      papers: [B('papers', { id: 'insurance', state: 'asked', who: 'A broker who covers short films' })], diets: '1 vegetarian, 1 no nuts' };
  }
  const of = (p) => { if (!sheets.has(p)) sheets.set(p, p === project ? sample() : blank()); return sheets.get(p); };
  return (method, path, b) => {
    const m = /^\/api\/projects\/([^/]+)\/ready$/.exec(path); const p = m?.[1]; const at = `/api/projects/${p}`; if (!m || !rec[at]) return null; if (!on(p, 'ready')) return ok({ error: 'This part of the app is switched off.', code: 'module_off' }, 403); const was = of(p);
    if (method === 'PUT') {
      if (b.baseVersion !== was.version) return ok({ error: 'Someone else changed this while you were working on it.', code: 'conflict', ready: copy(was) }, 409); let f; try { f = R.cleanReady(b); } catch (e) { return ok({ error: e.message }, 400); }
      const next = { ...was, ...f, version: was.version + 1, updatedAt: new Date().toISOString(), updatedByName: me.name }; sheets.set(p, next); return ok({ ok: true, ready: copy(next) });
    }
    const film = rec[at].project; const d = film.dates ?? {}; const get = (k, u) => (on(p, k) ? ask(at + u) : null);
    return Promise.all([get('script', '/script'), on(p, 'script') ? get('schedule', '/schedule') : null, get('cast', '/people'), get('casting', '/casting'), get('cot', '/cot'), on(p, 'story_dept') ? get('story_plan', '/plan') : null]).then(([script, plan, people, casting, cot, told]) => {
      const row = (q) => ({ id: q.id, name: q.name, role: q.role, status: q.status, minor: Boolean(q.isMinor) }); const L = on(p, 'studio_list') ? list() : null; const c = casting?.casting;
      return ok(copy({ ready: was, scenes: script?.scenes ?? [], days: plan?.plan.days ?? [], listOn: Boolean(L), castOn: on(p, 'cast'), cotOn: on(p, 'cot'), film: { title: film.title, type: film.type, logline: told?.plan?.logline ?? '', dates: { start: d.shootStart ?? '', end: d.shootEnd ?? '' } },
        list: L ? [...L.people.map((q) => ({ ...q, kind: 'person' })), ...L.places.map((q) => ({ ...q, kind: 'place' })), ...L.gear.map((q) => ({ ...q, kind: 'gear' }))] : [], cast: (people?.people ?? []).filter((q) => q.kind === 'actor').map(row), crewList: (people?.people ?? []).filter((q) => q.kind === 'crew').map((q) => ({ ...row(q), email: q.email })),
        chosen: (c?.roles ?? []).flatMap((r) => { const t = r.who && c.tries.find((y) => y.id === r.who); return t ? [{ id: t.id, name: t.name, role: r.name, status: '', minor: t.minor }] : []; }), cot: (cot?.items ?? []).filter((i) => ['location', 'music', 'appearance'].includes(i.category)), canEdit: true }));
    });
  };
}
