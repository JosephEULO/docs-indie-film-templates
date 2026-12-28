// Floor plans, the storyboard and previs in the React Native preview: two scenes of the made-up film are already laid out, and what you
// move, draw or put in stays while the page is open. Same rules as the server.
import * as F from '../web/src/lib/floorPlan.js';
import * as B from '../web/src/lib/previs.js';

const MODULES = [['floor_plans', 'Floor plans'], ['storyboards', 'Storyboards'], ['previs', 'Previs']];
let n = 0; const id = (k) => `${k}s${n += 1}`; const thing = (scene, kind, x, y, r = 0, more = {}) => ({ id: id('t'), scene, kind, x, y, r, w: F.KINDS[kind].w, d: F.KINDS[kind].d, name: '', ...more });
const DINER = (a, a2) => ({
  rooms: [{ id: '2', w: 26, d: 18 }],
  things: [thing('2', 'wall', 13, 0, 0, { w: 26 }), thing('2', 'wall', 26, 9, 90, { w: 18 }), thing('2', 'wall', 13, 18, 0, { w: 26 }), thing('2', 'wall', 0, 9, 90, { w: 18 }), thing('2', 'window', 7, 0, 0, { w: 6 }), thing('2', 'window', 17, 0, 0, { w: 6 }), thing('2', 'door', 26, 13, 90, { name: 'Street door' }),
    thing('2', 'counter', 21, 6, 90, { w: 9, d: 2, name: 'Counter' }), thing('2', 'table', 9, 6.5, 0, { w: 3, d: 4, name: 'Booth' }), thing('2', 'sofa', 5.5, 6.5, 90, { w: 4.4, d: 2 }), thing('2', 'sofa', 12.5, 6.5, 90, { w: 4.4, d: 2 })],
  people: [{ id: 'rhea2', scene: '2', name: 'RHEA', x: 6, y: 6.5, r: 90, sits: true, moves: [] }, { id: 'cook2', scene: '2', name: 'COOK', x: 17.5, y: 10, r: 285, sits: false, moves: [{ x: 13, y: 9.5, r: 310, shot: a }] }],
  cams: [{ id: 'cam2a', scene: '2', setup: a2, letter: 'A', x: 1.6, y: 6, r: 95, high: 5, at: 'all', move: null }, { id: 'cam2b', scene: '2', setup: a2, letter: 'B', x: 14.5, y: 3.5, r: 260, high: 4.5, at: 'rhea2', move: null }],
});
const ROOF = (b, shot) => ({
  rooms: [{ id: '1', w: 30, d: 24 }],
  things: [thing('1', 'counter', 15, 0.5, 0, { w: 30, d: 1, name: 'Ledge' }), thing('1', 'box', 24, 15, 0, { w: 6, d: 5, name: 'Stairwell' }), thing('1', 'box', 5, 14, 15, { w: 3, d: 3, name: 'Air vent' })],
  people: [{ id: 'rhea1', scene: '1', name: 'RHEA', x: 14, y: 3, r: 0, sits: false, moves: [] }], cams: [{ id: 'cam1b', scene: '1', setup: b, letter: 'A', x: 16, y: 20, r: 352, high: 5, at: '', move: { x: 15, y: 11, r: 352, shot } }],
});

export function makePrevis({ rec, project, ok, copy }) {
  for (const k of Object.keys(rec)) if (/^\/api\/projects\/[^/]+$/.test(k) && rec[k].modules) for (const [m, label] of MODULES) if (!rec[k].modules.some((x) => x.id === m)) rec[k].modules.push({ id: m, label, phase: 'phase2', appOn: true, on: true });
  for (const [m, label] of MODULES) if (!rec['/api/admin'].modules.some((x) => x.id === m)) rec['/api/admin'].modules.push({ id: m, label, phase: 'phase2', enabled: true });
  const setups = (p) => rec[`/api/projects/${p}/shots`]?.setups ?? []; const [a, b] = ['A', 'B'].map((l) => setups(project).find((s) => s.letter === l)); const shot = (s, i) => s?.shots[i]?.id ?? '';
  const both = (x, y) => Object.fromEntries(F.FIELDS.map((k) => [k, [...x[k], ...y[k]]])); const stamp = () => ({ updatedAt: new Date().toISOString(), updatedByName: rec['/api/me'].user.name });
  const floors = new Map(a && b ? [[project, { ...both(ROOF(b.id, shot(b, 0)), DINER(shot(a, 1), a.id)), version: 1, updatedAt: null, updatedByName: 'Sam Rivera' }]] : []); const boards = new Map(); const frames = new Map();
  if (a && b) {
    if (b.shots.length === 1) b.shots.push({ id: 'roofclose', setup_id: b.id, group_kind: 'single', code: '1B-2', description: 'Rhea hears the door behind them', size: 'MCU', lens: '85mm', cameras: ['A'], movement: '', done: false, position: 2 });
    boards.set(project, { ...B.EMPTY, frames: [{ id: shot(a, 1), aim: 'cook2', out: false, ai: false }, { id: shot(a, 2), aim: boothIn(floors.get(project)), out: false, ai: false }], version: 1, updatedAt: null, updatedByName: 'Sam Rivera' });
    frames.set(shot(a, 2), { small: '', large: '', lines: [{ c: '#1c1914', w: 7, p: [130, 250, 290, 236, 304, 372, 146, 388, 130, 250] }, { c: '#1c1914', w: 5, p: [134, 290, 294, 275] }, { c: '#c0392b', w: 9, p: [350, 330, 380, 350, 470, 352, 560, 340, 650, 318] }, { c: '#c0392b', w: 9, p: [610, 292, 652, 317, 622, 356] }] });
  }
  const floor = (p) => floors.get(p) ?? { ...F.EMPTY, version: 0, updatedAt: null, updatedByName: '' }; const board = (p) => boards.get(p) ?? { ...B.EMPTY, version: 0, updatedAt: null, updatedByName: '' };
  const on = (p, m) => Boolean(rec[`/api/projects/${p}`]?.modules.find((x) => x.id === m)?.on); const scenes = (p) => (rec[`/api/projects/${p}/script`]?.scenes ?? []).map((s) => ({ id: s.id, number: s.number, heading: s.heading, int_ext: s.int_ext, location: s.location, time_of_day: s.time_of_day, eighths: s.eighths, summary: s.summary, cast: [...new Set(s.items.filter((i) => i.category === 'cast').map((i) => i.label))] }));
  const save = (map, was, clean, part, p, x) => { if (x.baseVersion !== was.version) return ok({ error: 'Someone else changed this while you were working on it.', code: 'conflict', [part]: copy(was) }, 409); const next = { ...was, ...clean(x), version: was.version + 1, ...stamp() }; map.set(p, next); return ok({ ok: true, [part]: copy(next) }); };
  const uri = (t) => (t ? `data:image/jpeg;base64,${t}` : '');
  return (method, path, x) => {
    let m = /^\/api\/shots\/([^/]+)\/frame$/.exec(path);
    if (m) { const f = frames.get(m[1]) ?? { small: '', large: '', lines: [] }; if (method === 'GET') return f.large ? ok({ picture: uri(f.large) }) : ok({ error: 'There\'s no picture on this frame any more.' }, 404); frames.set(m[1], { ...f, ...('lines' in x ? { lines: B.cleanLines(x.lines) } : {}), ...('large' in x ? { small: x.large ? x.small : '', large: x.large } : {}) }); return ok({ ok: true }); }
    m = /^\/api\/projects\/([^/]+)\/(floors|boards)(\/pictures)?$/.exec(path); const p = m?.[1]; if (!m || !rec[`/api/projects/${p}`]) return null;
    if (m[3]) return ok({ pictures: Object.fromEntries([...frames].filter(([, f]) => f.small).map(([k, f]) => [k, uri(f.small)])) });
    if (m[2] === 'floors') return method === 'GET' ? ok(copy({ plan: floor(p), scenes: scenes(p), setups: setups(p), boardsOn: on(p, 'storyboards'), boards: on(p, 'storyboards') ? board(p) : null, canEdit: true })) : save(floors, floor(p), F.cleanFloor, 'plan', p, x);
    const mine = new Set(setups(p).flatMap((s) => s.shots.map((h) => h.id)));
    return method === 'GET' ? ok(copy({ boards: board(p), scenes: on(p, 'script') ? scenes(p) : [], setups: setups(p), floorsOn: on(p, 'floor_plans'), floors: on(p, 'floor_plans') ? floor(p) : null, previsOn: on(p, 'previs'), drawn: Object.fromEntries([...frames].filter(([k]) => mine.has(k)).map(([k, f]) => [k, { lines: f.lines, picture: Boolean(f.large), at: null }])), canEdit: true })) : save(boards, board(p), B.cleanBoards, 'boards', p, x);
  };
}
const boothIn = (plan) => plan.things.find((t) => t.name === 'Booth').id;
