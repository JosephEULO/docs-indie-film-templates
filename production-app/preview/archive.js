// The archive in the React Native preview: Static Bloom ready to be kept, two older made-up films already on the shelf, and one from a
// studio that's gone, which only the Super Admin page shows. What goes in is read off the other sample screens by the app's own rules.
import * as A from '../web/src/lib/archive.js';
import { creditsOf, heldBack, posterOf, said } from '../web/src/lib/marketing.js';
import { addSwitch } from './info.js';
import { art } from './vision.js';

const type = 'font-family="League Gothic, Oswald, Impact, sans-serif"';
/** A pier at low water, with the tide drawn as the lines on a chart. */
const tide = () => art(900, 1334, `<rect width="900" height="1334" fill="#d9e2dc"/>${Array.from({ length: 19 }, (_, i) => `<path d="M0 ${620 + i * 34}q225 ${-46 + i * 5} 450 0t450 0" fill="none" stroke="#1d4a57" stroke-width="${3 + i * 1.3}"/>`).join('')}<path d="M560 250h26v560h-26zM700 250h26v610h-26zM520 236h380v24H520z" fill="#1c2324"/><circle cx="250" cy="300" r="92" fill="#e2683c"/><text x="60" y="150" ${type} font-size="150" fill="#1c2324">LOW TIDE</text>`);
/** One lit window in a wall of dark ones. */
const window1 = () => art(900, 1334, `<rect width="900" height="1334" fill="#2b2140"/>${Array.from({ length: 48 }, (_, i) => `<rect x="${70 + (i % 6) * 132}" y="${90 + Math.floor(i / 6) * 118}" width="96" height="84" fill="${i === 27 ? '#ffd27a' : '#3b2f55'}"/>`).join('')}<text x="66" y="1180" ${type} font-size="128" fill="#f4e8d0">THE LAST</text><text x="66" y="1290" ${type} font-size="128" fill="#f4e8d0">TENANT</text>`);

export function makeArchive({ rec, studio, project, ok, copy, ask, reasons }) {
  addSwitch(rec, 'archive', 'Archive copy'); const s = rec[`/api/studios/${studio}`]; if (s.apps) s.apps.archive = true; const me = rec['/api/me'].user; const on = (p) => Boolean(rec[`/api/projects/${p}`]?.modules.find((x) => x.id === 'archive')?.on); const live = () => rec['/api/admin'].modules.find((m) => m.id === 'archive').enabled; let n = 0; const from = new Map();
  const here = { id: studio, name: s.studio.name }; const c = (job, ...names) => ({ job, names: names.map((x) => (Array.isArray(x) ? { name: x[0], as: x[1] } : { name: x, as: '' })) });
  let copies = [
    { id: 'old-1', projectId: 'gone-1', studio: here, title: 'Low Tide', year: '2025', type: 'Short', minutes: '14', logline: 'Two brothers have until the water comes back to dig up what their father buried under the pier.', credits: [c('directed by', 'Priya Shah'), c('written by', 'Priya Shah'), c('starring', ['Theo Marsh', 'Dale'], ['Ruben Achebe', 'Kit']), c('produced by', 'Sam Rivera'), c('director of photography', 'Cal Ortiz'), c('editor', 'Imani Brooks')], script: { title: 'Low Tide', pages: 13 }, film: { name: 'Low Tide, final.mp4', size: 5.2e9 }, poster: tide(), how: 'producer', by: 'Sam Rivera', keptAt: '2025-10-04T16:00:00Z', live: false },
    { id: 'old-2', projectId: 'gone-2', studio: here, title: 'Nobody Called It a Rehearsal', year: '2024', type: 'Documentary', minutes: '31', logline: 'A church basement, eleven actors and the play they never opened.', credits: [c('directed by', 'Imani Brooks'), c('produced by', 'Sam Rivera')], script: null, film: { name: 'Rehearsal, festival cut.mov', size: 11.8e9 }, poster: '', how: 'producer', by: 'Imani Brooks', keptAt: '2024-12-11T16:00:00Z', live: false },
    { id: 'old-3', projectId: 'gone-3', studio: { id: 'gone-studio', name: 'Fifth Floor Walkup' }, title: 'The Last Tenant', year: '2025', type: 'Short', minutes: '9', logline: 'Everyone has moved out of the building except the man who says he never moved in.', credits: [c('directed by', 'Noor Haddad'), c('starring', ['Ed Pell', 'The tenant'])], script: { title: 'The Last Tenant', pages: 8 }, film: { name: 'last_tenant_v7.mp4', size: 2.9e9 }, poster: window1(), how: 'deletion', by: '', keptAt: '2026-08-19T16:00:00Z', live: false },
  ];
  async function next(p, pick = {}) {
    const at = `/api/projects/${p}`; const has = (m) => rec[at].modules.find((x) => x.id === m)?.on; const get = (m, u) => (has(m) ? ask(at + u) : null); const [kit, sent, ed] = await Promise.all([get('marketing', '/marketing'), get('send_out', '/send'), get('editor', '/editor')]);
    const films = (sent?.files ?? []).filter((f) => f.kind === 'film' && f.state === 'here'); const film = films.find((f) => f.id === pick.film) ?? films[0] ?? null; const docs = [...(ed?.docs ?? [])].sort((a, b) => Boolean(b.lockedAt) - Boolean(a.lockedAt)); const doc = docs.find((d) => d.id === pick.script) ?? docs[0]; const full = doc && (await ask(`/api/editor/${doc.id}`))?.doc; const script = full && { title: full.title, pages: full.pageCount }; const front = full ? Object.values(A.cleanScript(full.content).titlePage).filter(Boolean) : [];
    const first = kit && posterOf(kit.kit); const held = first ? heldBack(first, kit.people) : ''; const poster = first && !held ? (await ask(`${at}/marketing/pictures/${first.id}`))?.picture ?? '' : ''; const credits = kit ? creditsOf(kit.kit, kit.people) : []; const get1 = (k) => (kit ? said(kit.kit, kit.from, k) : '') || '';
    return { film, films: films.map(({ id, name }) => ({ id, name })), script: script && { id: doc.id, ...script, front }, scripts: docs.map((d) => ({ id: d.id, title: d.title, locked: Boolean(d.lockedAt) })), poster, posterHeld: held, credits, sends: Boolean(has('send_out')), more: { year: kit?.kit.year ?? '', minutes: String(get1('minutes')), logline: String(get1('logline')) }, src: { film: film?.id ?? '', script: doc?.id ?? '', scriptAt: full?.updatedAt ?? '', poster: poster ? first.id : '', credits: credits.length ? JSON.stringify(credits) : '' } };
  }
  async function mine(p) { const k = copies.find((x) => x.projectId === p) ?? null; const { sends, src, more, ...rest } = await next(p); return ok(copy({ copy: k, newer: k ? A.newer(from.get(p), src) : [], next: rest, sends, canKeep: true })); } // eslint-disable-line no-unused-vars
  function answer(method, path, b) {
    let m = /^\/api\/projects\/([^/]+)\/archive$/.exec(path); const off = () => ok({ error: 'This part of the app is off for this project.', code: 'module_off' }, 403);
    if (m) {
      const p = m[1]; const f = rec[`/api/projects/${p}`]?.project; if (!f) return null; if (!on(p)) return off(); if (method === 'GET') return mine(p);
      return next(p, b).then((g) => { const was = copies.find((x) => x.projectId === p); from.set(p, g.src); const k = { id: was?.id ?? `copy-${n += 1}`, projectId: p, studio: here, title: f.title, type: f.type, ...g.more, credits: g.credits, script: g.script && { title: g.script.title, pages: g.script.pages }, film: g.film && { name: g.film.name, size: g.film.size }, poster: g.poster, how: 'producer', by: me.name, keptAt: new Date().toISOString(), live: true }; copies = [k, ...copies.filter((x) => x !== was)]; return mine(p); });
    }
    if (path === `/api/studios/${studio}/archive`) return live() ? ok(copy({ studio: here, copies: copies.filter((k) => k.studio.id === studio) })) : off();
    if (path === '/api/admin/archive') return ok(copy({ copies }));
    m = /^\/api\/admin\/archive\/([^/]+)$/.exec(path); if (m && method === 'DELETE') { copies = copies.filter((k) => k.id !== m[1]); return ok({ ok: true }); }
    m = /^\/api\/archive\/([^/]+)(\/watch)?$/.exec(path); if (m) { const k = copies.find((x) => x.id === m[1]); if (!k) return ok({ error: 'That copy isn\'t here.' }, 404); return m[2] ? ok({ url: '/film', hours: 6 }) : ok(copy({ copy: k, script: null, poster: k.poster })); }
    return null;
  }
  return Object.assign(answer, { need: (p) => on(p) && !copies.some((k) => k.projectId === p) && Boolean(rec[`/api/projects/${p}`]?.modules.find((x) => x.id === 'send_out')?.on) && reasons(p) });
}
