// Casting and the union check in the React Native preview. The made-up film is part way through: one part is given, two people are
// reading for another, and one of them is in the union, so the union check has something to answer. Everyone in it is made up. What's
// changed here stays while the page is open. Same rules as the server. "Check the latest" says the pages were read, and opens nothing.
import * as C from '../web/src/lib/casting.js';
import { addUp } from '../web/src/lib/twoBudgets.js';
import * as U from '../web/src/lib/unionCheck.js';

export function makeCastings({ rec, project, ok, copy, ask }) {
  const SW = [{ id: 'casting', label: 'Casting', phase: 'phase2' }, { id: 'union_check', label: 'Union check', phase: 'phase2' }];
  for (const sw of SW) { for (const k of Object.keys(rec)) if (/^\/api\/projects\/[^/]+$/.test(k) && rec[k].modules && !rec[k].modules.some((m) => m.id === sw.id)) rec[k].modules.push({ ...sw, appOn: true, on: true }); if (!rec['/api/admin'].modules.some((m) => m.id === sw.id)) rec['/api/admin'].modules.push({ ...sw, enabled: true }); }
  const me = rec['/api/me'].user; const on = (p, m) => Boolean(rec[`/api/projects/${p}`]?.modules.find((x) => x.id === m)?.on); const sheets = new Map(); const checks = new Map(); const pages = new Map();
  const ahead = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const blank = (E) => ({ ...copy(E), version: 0, updatedAt: null, updatedByName: '' });
  function sample() {
    const T = (id, more) => C.newTry({ id, ...more });
    return { ...blank(C.EMPTY), version: 1, updatedByName: me.name, place: 'Newark, New Jersey', pay: '$100 a day, meals, and a copy for your reel', roles: [
      { id: 'r-rhea', name: 'Rhea', type: 'Lead', about: 'Late twenties. Works nights and packs light. Wants to leave before anyone notices.', scenes: null, who: 't-rhea' },
      { id: 'r-june', name: 'June', type: 'Supporting', about: 'Rhea\'s older sister. Funny when she\'s scared.', scenes: null, who: '' },
      { id: 'r-cook', name: 'Cook', type: 'Under-five', about: 'Has seen every kind of goodbye from behind that counter.', scenes: null, who: '' }],
    tries: [T('t-rhea', { name: 'Rhea Vance', email: 'rhea@example.test', roles: ['r-rhea'], union: 'no', way: 'tape', tape: 'https://example.test/tapes/rhea' }), T('t-ines', { name: 'Ines Duarte', email: 'ines@example.test', roles: ['r-june'], union: 'yes', way: 'tape', tape: 'https://example.test/tapes/ines' }),
      T('t-nora', { name: 'Nora Bell', email: 'nora@example.test', roles: ['r-june', 'r-rhea'], union: 'no', way: 'tape', tape: 'https://example.test/tapes/nora' }), T('t-tess', { name: 'Tess Okafor', email: 'tess@example.test', roles: ['r-june'], way: 'live', on: ahead(2), at: 1110, where: 'https://example.test/call/june' }), T('t-walt', { name: 'Walt Greer', email: 'walt@example.test', roles: ['r-cook'], union: 'no' })],
    marks: [{ id: `t-rhea|${me.id}`, say: 'yes', note: 'Barely moves and you can\'t look away.', by: me.name }, { id: 't-rhea|u-dana', say: 'yes', note: '', by: 'Dana Cole' }, { id: 't-ines|u-dana', say: 'yes', note: 'The bus stop line got a laugh out of me. It shouldn\'t have worked.', by: 'Dana Cole' }, { id: `t-nora|${me.id}`, say: 'maybe', note: 'Ask her to try it quieter.', by: me.name }],
    posted: [{ id: 'p-1', name: C.FIRST_PLACE, link: '', on: ahead(-6) }] };
  }
  const sheetOf = (p) => { if (!sheets.has(p)) sheets.set(p, p === project ? sample() : blank(C.EMPTY)); return sheets.get(p); }; const checkOf = (p) => { if (!checks.has(p)) checks.set(p, p === project ? { ...blank(U.EMPTY), version: 1, budget: 1800000, minutes: 11, usa: 'yes', shows: ['festivals', 'online'], none: 'yes' } : blank(U.EMPTY)); return checks.get(p); };
  const castOf = async (p) => (on(p, 'cast') ? ((await ask(`/api/projects/${p}/people`))?.people ?? []).filter((x) => x.kind === 'actor').map((x) => ({ id: x.id, name: x.name, email: x.email, role: x.role, status: x.status, union: x.unionStatus === 'SAG-AFTRA' })) : []);
  const plan = async (p) => (on(p, 'story_dept') && on(p, 'story_plan') ? (await ask(`/api/projects/${p}/plan`))?.plan : null); const pagesNow = () => U.PAGES.map((q) => pages.get(q.id) ?? { id: q.id, state: '', triedAt: null, readAt: null });
  const around = (p, cast) => { const now = sheetOf(p); const out = cast.filter((x) => x.union).map((x) => ({ name: x.name, as: 'cast', role: x.role, email: x.email })); if (on(p, 'casting')) for (const t of now.tries.filter((y) => y.union === 'yes')) { if (out.some((q) => q.email === t.email)) continue; const got = now.roles.find((r) => r.who === t.id); out.push({ name: t.name, as: got ? 'chosen' : 'reading', role: got?.name ?? now.roles.filter((r) => t.roles.includes(r.id)).map((r) => r.name).join(', ') }); } return out.map(({ name, as, role }) => ({ name, as, role })); };
  function save(map, p, part, clean, b) {
    const was = map.get(p); if (b.baseVersion !== was.version) return ok({ error: 'Someone else changed this while you were working on it.', code: 'conflict', [part]: copy(was) }, 409);
    let f; try { f = clean(b); } catch (e) { return ok({ error: e.message }, 400); } const next = { ...was, ...f, version: was.version + 1, updatedAt: new Date().toISOString(), updatedByName: me.name }; map.set(p, next); return ok({ ok: true, [part]: copy(next) });
  }
  return (method, path, b) => {
    const m = /^\/api\/projects\/([^/]+)\/(casting|union)(\/pages)?$/.exec(path); const p = m?.[1]; const at = `/api/projects/${p}`; if (!m || !rec[at]) return null; if (!on(p, m[2] === 'casting' ? 'casting' : 'union_check')) return ok({ error: 'This part of the app is switched off.', code: 'module_off' }, 403); const film = rec[at].project; const d = film.dates ?? {};
    if (m[2] === 'casting') {
      const now = sheetOf(p); if (method === 'PUT') return save(sheets, p, 'casting', C.cleanCasting, b);
      return Promise.all([castOf(p), plan(p), on(p, 'script') ? ask(`${at}/script`) : null]).then(([cast, told, script]) => ok(copy({ casting: now, scenes: (script?.scenes ?? []).map((s) => ({ ...s, cast: (s.items ?? []).filter((i) => i.category === 'cast').map((i) => i.label) })), people: (told?.people ?? []).map((q) => ({ name: q.name, about: q.about, want: q.want })),
        film: { title: film.title, type: film.type, studio: rec[at].studio?.name ?? '', logline: told?.logline ?? '', dates: { start: d.shootStart ?? '', end: d.shootEnd ?? '' } }, cast, castOn: on(p, 'cast'), unionOn: on(p, 'union_check'), cleared: checkOf(p).done.some((y) => y.id.endsWith(':cleared')), me: { id: me.id, name: me.name }, canEdit: true })));
    }
    if (m[3]) { const t = new Date().toISOString(); for (const q of U.PAGES) pages.set(q.id, { id: q.id, state: 'same', triedAt: t, readAt: t }); return ok({ ok: true, pages: copy(pagesNow()), missed: 0 }); }
    checkOf(p); if (method === 'PUT') return save(checks, p, 'check', U.cleanCheck, b);
    return Promise.all([castOf(p), plan(p), on(p, 'two_budgets') ? ask(`${at}/budgets`) : null]).then(([cast, told, two]) => { let budgets = null; if (two) { const t = addUp(two.budget, two.shoot); budgets = t.A > 0 ? { a: t.A, b: t.B } : null; } return ok(copy({ check: checks.get(p), people: around(p, cast), pages: pagesNow(), budgets, minutes: told?.minutes ?? null, type: film.type, dates: { shootStart: d.shootStart ?? '', shootEnd: d.shootEnd ?? '' }, me: me.name, canEdit: true })); });
  };
}
