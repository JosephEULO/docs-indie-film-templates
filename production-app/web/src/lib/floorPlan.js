// Floor plans (module 'floor_plans'), shared by the server, the app and the preview: what a plan holds, how it's drawn from above, and
// what a camera standing on it would see. Everything is in feet and degrees. North is up, 0 degrees looks up the page and turning goes
// clockwise. Nothing here asks an AI or a paid service: the picture is worked out from where things stand.
import { idOf, line, listOf, mergeFields, same } from './storyPlan.js';

/** What can stand on a plan: its size along, its size deep, how high it is, and how far off the floor it starts. */
export const KINDS = {
  wall: { name: 'Wall', w: 10, d: 0.5, h: 8 }, door: { name: 'Door', w: 3, d: 0.7, h: 6.8 }, window: { name: 'Window', w: 4, d: 0.7, h: 6.6, up: 2.8 },
  table: { name: 'Table', w: 4, d: 2.5, h: 2.5 }, chair: { name: 'Chair', w: 1.6, d: 1.6, h: 1.6 }, counter: { name: 'Counter', w: 8, d: 2, h: 3.4 }, sofa: { name: 'Sofa', w: 6, d: 3, h: 2.6 },
  bed: { name: 'Bed', w: 5, d: 6.6, h: 2 }, car: { name: 'Car', w: 6, d: 15, h: 4.6 }, tree: { name: 'Tree', w: 4, d: 4, h: 13 }, light: { name: 'Light', w: 1.4, d: 1.4, h: 7 }, box: { name: 'Something else', w: 3, d: 3, h: 3 },
};
export const LETTERS = ['A', 'B', 'C'];
export const LIMITS = { things: 1500, people: 600, cams: 600, rooms: 400, name: 60, moves: 5, room: 200 };
export const EMPTY = { rooms: [], things: [], people: [], cams: [] };
export const FIELDS = Object.keys(EMPTY); export const NAMES = { rooms: 'size of a plan', things: 'things on a plan', people: 'people on a plan', cams: 'cameras on a plan' };
export const ROOM = { w: 24, d: 18 };

const num = (v, lo, hi, or) => { const n = Number(v); return Number.isFinite(n) ? Math.round(Math.max(lo, Math.min(hi, n)) * 100) / 100 : or; };
const deg = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? ((n % 360) + 360) % 360 : 0; };
const spot = (x) => ({ x: num(x?.x, -50, 250, 0), y: num(x?.y, -50, 250, 0), r: deg(x?.r) });
const move = (m) => ({ ...spot(m), shot: idOf(m?.shot) });
/** Only the parts that were sent, with nothing in them the app doesn't know. */
export function cleanFloor(b) {
  const out = {}; const scene = (x) => line(x?.scene, 12);
  if ('rooms' in b) { const seen = new Set(); out.rooms = (Array.isArray(b.rooms) ? b.rooms : []).slice(0, LIMITS.rooms).map((r) => ({ id: line(r?.id, 12), w: num(r?.w, 6, LIMITS.room, ROOM.w), d: num(r?.d, 6, LIMITS.room, ROOM.d) })).filter((r) => r.id && !seen.has(r.id) && seen.add(r.id)); }
  if ('things' in b) out.things = listOf(b.things, LIMITS.things, (x, id) => { const kind = KINDS[x.kind] ? x.kind : 'box'; const k = KINDS[kind]; return { id, scene: scene(x), kind, ...spot(x), w: num(x.w, 0.5, LIMITS.room, k.w), d: num(x.d, 0.3, LIMITS.room, k.d), name: line(x.name, LIMITS.name) }; });
  if ('people' in b) out.people = listOf(b.people, LIMITS.people, (x, id) => ({ id, scene: scene(x), name: line(x.name, LIMITS.name), ...spot(x), sits: Boolean(x.sits), moves: (Array.isArray(x.moves) ? x.moves : []).slice(0, LIMITS.moves).map(move) }));
  if ('cams' in b) out.cams = listOf(b.cams, LIMITS.cams, (x, id) => ({ id, scene: scene(x), setup: idOf(x.setup), letter: LETTERS.includes(x.letter) ? x.letter : 'A', ...spot(x), high: num(x.high, 0.3, 40, 5), at: idOf(x.at), move: x.move ? move(x.move) : null }));
  return out;
}
export const changesIn = (from, to) => Object.fromEntries(FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]]));
export const mergeFloors = (from, mine, theirs) => mergeFields({ fields: FIELDS, byId: FIELDS }, from, mine, theirs);
let made = 0; export const newId = (p) => `${p}${Date.now().toString(36)}${(made += 1).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// --- one scene's plan --------------------------------------------------------------------------------------------------------------
export const isInside = (s) => !/ext/i.test(s?.int_ext ?? '') || /int/i.test(s?.int_ext ?? '');
export const roomOf = (now, scene) => now.rooms.find((r) => r.id === scene) ?? { id: scene, ...ROOM };
export const planOf = (now, scene) => ({ room: roomOf(now, scene), ...Object.fromEntries(['things', 'people', 'cams'].map((k) => [k, now[k].filter((x) => x.scene === scene)])) });
export const hasPlan = (now, scene) => now.rooms.some((r) => r.id === scene);
/** Somewhere to start: the walls and a door when it's inside, open ground when it's not, and the scene's cast facing each other. */
export function startPlan(now, scene) {
  const n = scene.number; const { w, d } = ROOM; const wall = (x, y, r, len) => ({ id: newId('t'), scene: n, kind: 'wall', x, y, r, w: len, d: KINDS.wall.d, name: '' });
  const walls = isInside(scene) ? [wall(w / 2, 0, 0, w), wall(w, d / 2, 90, d), wall(w / 2, d, 0, w), wall(0, d / 2, 90, d), { id: newId('t'), scene: n, kind: 'door', x: w - 4, y: d, r: 0, w: KINDS.door.w, d: KINDS.door.d, name: '' }] : [];
  const cast = [...new Set(scene.cast ?? [])].slice(0, 8); const m = cast.length; const people = cast.map((name, i) => { const left = i % 2 === 0; const row = Math.floor(i / 2); return { id: newId('p'), scene: n, name, x: m === 1 ? w / 2 : w / 2 + (left ? -2.5 : 2.5), y: d / 2 - Math.floor((m - 1) / 2) * 1.5 + row * 3, r: m === 1 ? 180 : left ? 90 : 270, sits: false, moves: [] }; });
  return { rooms: [...now.rooms.filter((r) => r.id !== n), { id: n, w, d }], things: [...now.things, ...walls], people: [...now.people, ...people] };
}
/** Another scene's room, for a place the film comes back to. Its things come along; its people and cameras belong to that scene. */
export function copyRoom(now, from, scene) {
  const cast = startPlan({ ...EMPTY }, scene).people; const r = roomOf(now, from);
  return { rooms: [...now.rooms.filter((x) => x.id !== scene.number), { ...r, id: scene.number }], things: [...now.things, ...now.things.filter((t) => t.scene === from).map((t) => ({ ...t, id: newId('t'), scene: scene.number }))], people: [...now.people, ...cast.map((p) => ({ ...p, x: Math.min(p.x, r.w - 1), y: Math.min(p.y, r.d - 1) }))] };
}
export const clearPlan = (now, scene) => ({ rooms: now.rooms.filter((r) => r.id !== scene), ...Object.fromEntries(['things', 'people', 'cams'].map((k) => [k, now[k].filter((x) => x.scene !== scene)])) });
/** Where a new camera starts: at the foot of the plan, looking at the people, and a step along from any camera already there. */
export function newCam(now, scene, setup, letter = 'A') {
  const p = planOf(now, scene); const mid = middleOf(p); const taken = p.cams.length; const x = Math.max(1.5, Math.min(p.room.w - 1.5, mid.x + (taken % 2 ? -1 : 1) * Math.ceil(taken / 2) * 3)); const y = Math.max(mid.y + 2, p.room.d - 2);
  return { id: newId('c'), scene, setup, letter, x: snap(x), y: snap(y), r: deg(bearing({ x, y }, mid)), high: 5, at: '', move: null };
}
export const snap = (n) => Math.round(n * 2) / 2;
const middleOf = (p) => (p.people.length ? { x: p.people.reduce((n, q) => n + q.x, 0) / p.people.length, y: p.people.reduce((n, q) => n + q.y, 0) / p.people.length } : { x: p.room.w / 2, y: p.room.d / 2 });
const RAD = Math.PI / 180; export const bearing = (a, b) => ((Math.atan2(b.x - a.x, a.y - b.y) / RAD) + 360) % 360;
const turn = (a, b) => ((b - a + 540) % 360) - 180;   // the short way round from one direction to another

// --- where everyone is, shot by shot -----------------------------------------------------------------------------------------------
const ease = (t) => t * t * (3 - 2 * t); const between = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, r: a.r + turn(a.r, b.r) * t });
/** The plan as it stands `t` of the way through a shot. `order` is the scene's shots as they're cut. A move belongs to a shot: before it they're where they started, after it they've arrived. */
export function during(plan, order = [], shot = '', t = 0) {
  const i = Math.max(0, order.indexOf(shot)); const when = (m) => { const j = Math.max(0, order.indexOf(m.shot)); return j < i ? 1 : j > i ? 0 : ease(Math.max(0, Math.min(1, t))); };
  const people = plan.people.map((p) => { let at = { x: p.x, y: p.y, r: p.r }; for (const m of p.moves) { const k = when(m); if (!k) break; at = between(at, m, k); } return { ...p, ...at }; });
  // A camera is reset for every shot, so its move only shows in the shot it's for.
  const cams = plan.cams.map((c) => (c.move && Math.max(0, order.indexOf(c.move.shot)) === i ? { ...c, ...between(c, c.move, ease(Math.max(0, Math.min(1, t)))) } : c));
  return { ...plan, people, cams };
}

// --- what a camera sees ------------------------------------------------------------------------------------------------------------
export const FRAME = { w: 160, h: 90 }; const HALF = 12.45;   // half the width of a Super 35 frame, in millimeters
const TALL = { ECU: 0.85, Insert: 1.1, CU: 1.7, MCU: 2.5, OTS: 3, MS: 3.6, '2-shot': 4.2, MWS: 5.2, POV: 6, WS: 10 };   // how many feet of the world each size holds, top to bottom
export const lensOf = (text) => { const m = /(\d{1,3}(?:\.\d)?)\s*(?:mm)?\b/i.exec(String(text ?? '')); const n = m ? Number(m[1]) : 0; return n >= 8 && n <= 600 ? n : 0; };
const eyes = (p) => (p.sits ? 3.95 : 5.25);
const MOVES = [['push', /push|dolly in|track in|move in/i], ['pull', /pull|dolly out|track out|back away/i], ['in', /zoom in/i], ['out', /zoom out/i], ['left', /(pan|truck|track|slide).*left/i], ['right', /(pan|truck|track|slide).*right/i]];

/** What's written on a camera: its setup's letter, and which camera it is when there's more than one. */
export const lettersOf = (cams, setups) => { const by = new Map(setups.map((s) => [s.id, s.letter])); return new Map(cams.map((c) => [c.id, by.has(c.setup) ? `${by.get(c.setup)}${c.letter === 'A' ? '' : `-${c.letter}`}` : '?'])); };
/** The camera a shot is filmed on: its setup's, on the first of the shot's cameras that has a place on the plan. */
export const camFor = (plan, shot, setupId, letter = '') => { const own = plan.cams.filter((c) => c.setup === setupId); return (letter ? [letter] : shot.cameras ?? ['A']).map((l) => own.find((c) => c.letter === l)).find(Boolean) ?? (letter ? undefined : own[0]); };
/** Where the camera is, which way it looks, how long its lens is, and how much of the world fits in the frame. */
export function aimOf(plan, cam, shot = {}, t = 0) {
  const at = shot.aim || (shot.size === '2-shot' && plan.people.length > 1 ? 'all' : cam.at); const two = at === 'all'; let look = two ? middleOf(plan) : plan.people.find((p) => p.id === at) ?? plan.things.find((x) => x.id === at);
  let r = look ? bearing(cam, look) : cam.r; if (!look) { const near = plan.people.map((p) => ({ p, off: Math.abs(turn(cam.r, bearing(cam, p))), far: Math.hypot(p.x - cam.x, p.y - cam.y) })).filter((q) => q.off < 26 && q.far > 1.5).sort((a, b) => a.off + a.far * 2 - b.off - b.far * 2)[0]; look = near?.p; }
  let far = look ? Math.max(1.5, Math.hypot(look.x - cam.x, look.y - cam.y)) : 12; const pos = { x: cam.x, y: cam.y }; const go = cam.move ? '' : MOVES.find(([, re]) => re.test(shot.movement ?? ''))?.[0]; const k = ease(t); let zoom = 1; const mm0 = lensOf(shot.lens); const start = far;
  const walk = (n) => { pos.x += Math.sin(r * RAD) * n; pos.y -= Math.cos(r * RAD) * n; far = Math.max(1.5, far - n); };
  const big = TALL[shot.size] ?? 6; const f = mm0 ? mm0 / HALF : Math.max(0.9, Math.min(14, (1.125 * start) / big));
  if (shot.size === 'OTS' && look?.moves) {   // the shoulder belongs in the picture, so the frame leans toward whoever stands closest
    const near = plan.people.filter((p) => p.id !== look.id).map((p) => ({ off: turn(r, bearing(cam, p)), away: Math.hypot(p.x - cam.x, p.y - cam.y) })).filter((q) => q.away < far * 0.8 && q.away > 0.8 && Math.abs(q.off) < 60).sort((x, y) => x.away - y.away)[0];
    if (near) r += Math.sign(near.off) * Math.min(Math.abs(near.off) * 0.5, (Math.atan(1 / f) / RAD) * 0.42);
  }
  if (go === 'push') walk(far * 0.3 * k); else if (go === 'pull') walk(-far * 0.35 * k); else if (go === 'in') zoom = 1 + 0.6 * k; else if (go === 'out') zoom = 1 - 0.35 * k; else if (go) r = r + (go === 'left' ? -1 : 1) * 24 * (k - 0.5);
  const tall = (1.125 * far) / (f * zoom); const e = two ? Math.max(...plan.people.map(eyes), 3.95) : look?.moves ? eyes(look) : KINDS[look?.kind]?.h ?? 5.25; const top = e + 0.45;
  const mid = shot.size === 'Insert' ? (look && !look.moves ? e * 0.9 : 2.7) : tall < 1.3 ? e - 0.05 : !look ? 4 : Math.max(top + 0.08 * tall - tall / 2, tall / 2 - 1);
  return { x: pos.x, y: pos.y, r, f: f * zoom, far, tall, mid, high: cam.high, look, mm: Math.round(f * HALF) };
}
/** The size of shot a lens really gives from where the camera stands, when that isn't the size the shot list asks for. */
export function reallyIs(plan, cam, shot) {
  if (!lensOf(shot.lens) || !TALL[shot.size]) return ''; const a = aimOf(plan, cam, shot); if (!a.look?.moves) return ''; const ladder = ['ECU', 'CU', 'MCU', 'MS', 'MWS', 'WS']; const near = ladder.reduce((x, y) => (Math.abs(Math.log(TALL[y] / a.tall)) < Math.abs(Math.log(TALL[x] / a.tall)) ? y : x));
  return Math.abs(Math.log(TALL[shot.size] / a.tall)) > 0.55 && near !== shot.size ? near : '';
}

const DAY = { sky: '#e9eef0', ground: '#d3cdbf', wall: '#e4ded0', line: '#3a352c', head: '#efe5d2', glass: '#f4f7f6', shade: 1 }; const NIGHT = { ...DAY, sky: '#5e6980', ground: '#5a5b60', wall: '#a7a6a4', glass: '#39435a', head: '#d9cfbd', shade: 0.72 };
const WEARS = ['#8aa0a8', '#b98d70', '#9a8fb0', '#8ba585', '#b9a368', '#a87f86']; const STUFF = { door: '#a88c6c', window: null, table: '#bfa988', chair: '#b3a186', counter: '#c2b096', sofa: '#a9a29a', bed: '#d8d2c6', car: '#9fa9ad', tree: '#8fa07c', light: '#cfc6a0', box: '#c4bba8' };
const mix = (hex, k) => `#${[1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('')}`;
export const tintOf = (plan, id) => WEARS[Math.max(0, plan.people.findIndex((p) => p.id === id)) % WEARS.length];
const corners = (x) => { const c = Math.cos(x.r * RAD); const s = Math.sin(x.r * RAD); return [[-x.w / 2, -x.d / 2], [x.w / 2, -x.d / 2], [x.w / 2, x.d / 2], [-x.w / 2, x.d / 2]].map(([a, b]) => [x.x + a * c - b * s, x.y + a * s + b * c]); };
/** Long things in short lengths, so what's in front of one end isn't hidden by the other. */
const lengths = (x) => { const long = x.w >= x.d; const size = long ? x.w : x.d; const n = Math.max(1, Math.ceil(size / 2)); if (n === 1) return [{ ...x, first: true, last: true }]; const c = Math.cos(x.r * RAD); const s = Math.sin(x.r * RAD); return Array.from({ length: n }, (_, i) => { const o = ((i + 0.5) / n - 0.5) * size; return { ...x, x: x.x + (long ? o * c : -o * s), y: x.y + (long ? o * s : o * c), [long ? 'w' : 'd']: size / n, first: i === 0, last: i === n - 1, long }; }); };

/**
 * The picture through a camera, as shapes on a 160 by 90 frame, farthest first: { pts, fill, line } for a flat shape, { oval, fill, line }
 * for a round one. The screen, the previs player and the printed storyboard all draw this same list.
 */
export function seenBy(plan, cam, shot = {}, { t = 0, night = false, inside = true } = {}) {
  const a = aimOf(plan, cam, shot, t); const C = night ? NIGHT : DAY; const cos = Math.cos(a.r * RAD); const sin = Math.sin(a.r * RAD); const tilt = (a.mid - a.high) / a.far; const K = 80 * a.f; const NEAR = 0.6;
  const to = ([x, y]) => { const dx = x - a.x; const dy = y - a.y; return [dx * cos + dy * sin, dx * sin - dy * cos]; };   // across, and away
  const px = (u, v, z) => [80 + (K * u) / z, 45 - K * ((v - a.high) / z - tilt)]; const round = (p) => p.map((n) => Math.round(Math.max(-900, Math.min(1060, n)) * 100) / 100);
  const flat = (pts, fill, line = C.line) => { const cut = []; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; if (p[2] >= NEAR) cut.push(p); if ((p[2] >= NEAR) !== (q[2] >= NEAR)) { const k = (NEAR - p[2]) / (q[2] - p[2]); cut.push(p.map((n, j) => n + (q[j] - n) * k)); } }); if (cut.length < 3) return null; const out = cut.map((p) => round(px(p[0], p[1], p[2]))); return out.every((p) => p[0] < 0) || out.every((p) => p[0] > 160) || out.every((p) => p[1] < 0) || out.every((p) => p[1] > 90) ? null : { pts: out, fill, line }; };
  const list = []; const add = (far, shapes) => { const got = shapes.filter(Boolean); if (got.length) list.push({ far, shapes: got }); }; const { room } = plan; const out = a.x < 0 || a.y < 0 || a.x > room.w || a.y > room.d;

  for (const thing of plan.things) {
    const kind = KINDS[thing.kind]; const isWall = thing.kind === 'wall';
    const parts = lengths(thing); for (const x of parts) {
      const [, away] = to([x.x, x.y]); const gone = Math.hypot(x.x - a.x, x.y - a.y); if (isWall && (gone < 2.5 || (out && away < a.far - 1))) continue;   // a wall right at the camera's back, or between it and the scene, is one the crew would take out
      const c = corners(x).map(to); if (c.every(([, z]) => z < NEAR)) continue; const lo = kind.up ?? 0; const hi = kind.h; const base = isWall ? C.wall : thing.kind === 'window' ? C.glass : mix(STUFF[thing.kind], C.shade); const shapes = [];
      if (thing.kind === 'tree') { const [u, z] = to([x.x, x.y]); if (z > NEAR) { const [cx, cy] = px(u, 9, z); shapes.push(flat([[u - 0.35, 0, z], [u + 0.35, 0, z], [u + 0.3, 7, z], [u - 0.3, 7, z]], mix('#7d6a52', C.shade)), { oval: round([cx, cy, (K * x.w * 0.75) / z, (K * 4) / z]), fill: base, line: C.line }); } add(gone, shapes); continue; }
      if (thing.kind === 'light') { const [u, z] = to([x.x, x.y]); if (z > NEAR) shapes.push(flat([[u - 0.07, 0, z], [u + 0.07, 0, z], [u + 0.07, 6, z], [u - 0.07, 6, z]], mix('#6d6552', C.shade)), flat([[u - 0.7, 6, z], [u + 0.7, 6, z], [u + 0.7, 7, z], [u - 0.7, 7, z]], '#f6edc4')); add(gone, shapes); continue; }
      c.forEach((p, i) => { const q = c[(i + 1) % 4]; const seam = !(x.long === false ? (i === 0 ? x.first : i === 2 ? x.last : true) : (i === 3 ? x.first : i === 1 ? x.last : true)); if (seam) return; const nx = q[1] - p[1]; const nz = p[0] - q[0]; if (nx * p[0] + nz * p[1] <= 0) return; const lit = 0.82 + 0.18 * Math.abs(nz / (Math.hypot(nx, nz) || 1)); shapes.push(flat([[p[0], lo, p[1]], [q[0], lo, q[1]], [q[0], hi, q[1]], [p[0], hi, p[1]]], mix(base, lit), isWall || parts.length > 1 ? mix(base, lit) : C.line)); });
      if (hi < a.high) shapes.push(flat(c.map(([u, z]) => [u, hi, z]), mix(base, 1.06), parts.length > 1 ? mix(base, 1.06) : C.line));
      add(gone - (thing.kind === 'door' || thing.kind === 'window' ? 1.2 : 0), shapes);
    }
  }
  for (const p of plan.people) {
    const [u, z] = to([p.x, p.y]); if (z < NEAR + 0.3 || (shot.size === 'POV' && Math.hypot(p.x - a.x, p.y - a.y) < 2)) continue; const e = eyes(p); const rel = turn(p.r, bearing(p, a)); const w = 0.6 + 0.4 * Math.abs(Math.cos(rel * RAD)); const wear = mix(tintOf(plan, p.id), C.shade); const at = (list1) => list1.map(([x, v]) => [u + x, v, z]); const drop = e - 5.25; const hip = 3.05 + drop;
    const shapes = [flat(at(p.sits ? [[-0.55 * w, hip], [0.55 * w, hip], [0.6 * w, 1.4], [0.5 * w, 0], [-0.5 * w, 0], [-0.6 * w, 1.4]] : [[-0.52 * w, hip], [0.52 * w, hip], [0.42 * w, 0], [0.08, 0], [0, 2.5], [-0.08, 0], [-0.42 * w, 0]]), mix(wear, 0.7))];
    shapes.push(flat(at([[-0.2, e - 0.42], [0.2, e - 0.42], [0.28, e - 0.62], [0.78 * w, e - 0.86], [0.86 * w, e - 1.5], [0.8 * w, hip - 0.1], [-0.8 * w, hip - 0.1], [-0.86 * w, e - 1.5], [-0.78 * w, e - 0.86], [-0.28, e - 0.62]]), wear));
    // A head like an artist's wooden figure: a line down the front of the face, one across the eyes, and a nose, so it reads which way they look and says nothing else about them.
    const s = K / z; const [hx, hy] = px(u, e + 0.02, z); const face = Math.abs(rel) < 100; const turned = (deg0, far0 = 1) => hx + Math.sin(deg0 * RAD) * 0.38 * s * far0; shapes.push({ oval: round([hx, hy, 0.38 * s, 0.5 * s]), fill: face ? C.head : mix(C.head, 0.86), line: C.line });
    if (face && s > 5) {
      const pen = mix(C.head, 0.62); const down = [-0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9].map((v) => round([hx + Math.sin(rel * RAD) * 0.38 * s * Math.sqrt(1 - v * v), hy + v * 0.5 * s])); const across = [-65, -40, -15, 10, 35, 65].map((n) => rel + n).filter((n) => Math.abs(n) <= 88).map((n) => round([turned(n), hy - 0.02 * s]));
      shapes.push({ pts: down, line: pen, open: true }); if (across.length > 1) shapes.push({ pts: across, line: pen, open: true }); shapes.push({ pts: [round([turned(rel, 1), hy]), round([turned(rel, 1.3), hy + 0.17 * s]), round([turned(rel + (rel < 0 ? 12 : -12), 0.98), hy + 0.2 * s])], fill: mix(C.head, 0.9), line: pen });
    }
    add(Math.hypot(p.x - a.x, p.y - a.y), shapes);
  }
  const h = Math.max(-5, Math.min(95, 45 + K * tilt)); const back = [{ pts: [[0, 0], [160, 0], [160, h], [0, h]], fill: inside ? mix(C.wall, 0.96) : C.sky, line: '' }, { pts: [[0, h], [160, h], [160, 90], [0, 90]], fill: C.ground, line: '' }];
  return [...back.filter((b) => b.pts[2][1] - b.pts[0][1] > 0.1), ...list.sort((x, y) => y.far - x.far).flatMap((x) => x.shapes)];
}

// --- the plan from above -----------------------------------------------------------------------------------------------------------
/** Which way something points: a camera that follows someone points at them, wherever it was turned before. */
export const facing = (plan, o) => { const at = o.at && (plan.people.find((p) => p.id === o.at) ?? plan.things.find((t) => t.id === o.at)); return at ? bearing(o, at) : o.at === 'all' && plan.people.length ? bearing(o, middleOf(plan)) : o.r; };
/** A thing on the plan by its id, or where one of its moves ends, as `id#0`. */
export function partOf(plan, key) { const [id, n] = String(key).split('~')[0].split('#'); const list = ['people', 'cams', 'things'].find((k) => plan[k].some((o) => o.id === id)); if (!list) return null; const o = plan[list].find((x) => x.id === id); const m = n === undefined ? null : list === 'people' ? o.moves[n] : o.move; return n !== undefined && !m ? null : { id, list, o, n: n === undefined ? -1 : Number(n), at: m ?? o }; }
/** The knob that turns what's picked, a little way out in front of it. */
export function knobOf(plan, key, u = 1) { const p = partOf(plan, key); if (!p) return null; const r = (p.n < 0 ? facing(plan, p.o) : p.at.r) * RAD; const out = p.list === 'things' ? p.o.d / 2 + 1.5 * u : 2.7 * u; return { x: p.at.x + Math.sin(r) * out, y: p.at.y - Math.cos(r) * out }; }
/** The same kind of shapes, seen from above, in feet. `paper` draws it for printing; without it, for the dark screen. `u` is how big people, cameras and words are drawn, in feet, so a finger can still hit them on a small screen. */
export function fromAbove(plan, { paper = false, letters = new Map(), u = 1, sel = '', knob = false } = {}) {
  const P = paper ? { floor: '#faf7ee', grid: '#ece6d6', wall: '#3a352c', stuff: '#ddd5c3', line: '#6d6552', words: '#1c1914', cam: '#1c1914', cone: '#f3e3ac', gold: '#b98a00' } : { floor: '#221f1b', grid: '#2e2a24', wall: '#b9b09c', stuff: '#4a443a', line: '#857c6c', words: '#f1ebdd', cam: '#FCC11A', cone: '#3a2f10', gold: '#FCC11A' };
  const { room } = plan; const out = [{ pts: [[0, 0], [room.w, 0], [room.w, room.d], [0, room.d]], fill: P.floor, line: P.grid, w: 0.08 }]; const step = Math.max(room.w, room.d) > 60 ? 10 : 4;
  for (let x = step; x < room.w; x += step) out.push({ pts: [[x, 0], [x, room.d]], line: P.grid, w: 0.05 * u, open: true }); for (let y = step; y < room.d; y += step) out.push({ pts: [[0, y], [room.w, y]], line: P.grid, w: 0.05 * u, open: true });
  const cone = (c) => { const reach = 7 * u; const half = 0.36; const to = facing(plan, c) * RAD; return { pts: [[c.x, c.y], ...[-1, -0.5, 0, 0.5, 1].map((k) => { const r = to + k * half; return [c.x + Math.sin(r) * reach, c.y - Math.cos(r) * reach]; })], fill: P.cone, line: '', alpha: paper ? 0.8 : 0.75 }; };
  for (const c of plan.cams) out.push(cone(c));
  for (const t of plan.things) {
    const on = t.id === sel; if (t.kind === 'tree') out.push({ oval: [t.x, t.y, t.w / 2, t.d / 2], fill: P.stuff, line: on ? P.gold : P.line, w: 0.1 * u });
    else out.push({ pts: corners(t), fill: t.kind === 'wall' ? P.wall : t.kind === 'window' ? (paper ? '#ffffff' : '#7fa9b8') : t.kind === 'door' ? P.floor : P.stuff, line: on ? P.gold : t.kind === 'wall' ? P.wall : P.line, w: (on ? 0.22 : 0.1) * u });
    if (t.kind === 'light') out.push({ oval: [t.x, t.y, 0.35 * u, 0.35 * u], fill: P.gold, line: '' });
    if (t.name && t.kind !== 'wall') out.push({ words: t.name, x: t.x, y: t.y + 0.28 * u, size: 0.78 * u, fill: P.words });
  }
  const arrow = (a, b, color) => { const r = bearing(a, b) * RAD; const tip = [b.x - Math.sin(r) * 0.95 * u, b.y + Math.cos(r) * 0.95 * u]; const wing = (k) => [tip[0] - Math.sin(r + k) * 0.7 * u, tip[1] + Math.cos(r + k) * 0.7 * u]; return [{ pts: [[a.x, a.y], tip], line: color, w: 0.14 * u, open: true, dash: true }, { pts: [tip, wing(0.5), wing(-0.5)], fill: color, line: '' }]; };
  const nose = (p, s) => { const r = p.r * RAD; const at = (k, l) => [p.x + Math.sin(r + k) * l * u, p.y - Math.cos(r + k) * l * u]; return [at(0, 1.25 * s), at(0.62, 0.78 * s), at(-0.62, 0.78 * s)]; };
  for (const p of plan.people) {
    const tint = tintOf(plan, p.id); let from = p; p.moves.forEach((m) => { out.push(...arrow(from, m, tint), { pts: nose(m, 0.9), fill: tint, line: '', alpha: 0.55 }, { oval: [m.x, m.y, 0.75 * u, 0.75 * u], fill: tint, line: '', alpha: 0.55 }); from = m; });
    const on = p.id === sel.split('#')[0]; out.push({ pts: nose(p, 1), fill: tint, line: '' }, { oval: [p.x, p.y, 0.85 * u, 0.85 * u], fill: tint, line: on ? P.gold : '#17140c', w: (on ? 0.24 : 0.1) * u }, { words: (p.name.trim()[0] ?? '?').toUpperCase(), x: p.x, y: p.y + 0.36 * u, size: 1.05 * u, fill: '#17140c', bold: true }, { words: p.name, x: p.x, y: p.y + 2.05 * u, size: 0.85 * u, fill: P.words });
  }
  for (const c of plan.cams) {
    const on = c.id === sel.split('#')[0]; if (c.move) out.push(...arrow(c, c.move, P.cam), { oval: [c.move.x, c.move.y, 0.4 * u, 0.4 * u], fill: P.cam, line: '', alpha: 0.6 });
    const r = facing(plan, c) * RAD; const at = (a, b) => [c.x + (a * Math.cos(r) - b * Math.sin(r)) * u, c.y + (a * Math.sin(r) + b * Math.cos(r)) * u];
    const mark = letters.get(c.id) ?? c.letter;
    out.push({ pts: [at(-0.75, -0.55), at(0.75, -0.55), at(0.75, 1), at(-0.75, 1)], fill: P.cam, line: on ? P.words : '', w: 0.2 * u }, { pts: [at(-0.28, -0.55), at(-0.62, -1.25), at(0.62, -1.25), at(0.28, -0.55)], fill: P.cam, line: '' }, { words: mark, x: at(0, 0.22)[0], y: at(0, 0.22)[1] + (mark.length > 1 ? 0.25 : 0.38) * u, size: (mark.length > 1 ? 0.68 : 1.05) * u, fill: paper ? '#ffffff' : '#1b1500', bold: true });
  }
  const k = knob && sel && knobOf(plan, sel, u); if (k) { const p = partOf(plan, sel).at; out.push({ pts: [[p.x, p.y], [k.x, k.y]], line: P.gold, w: 0.08 * u, open: true, dash: true }, { oval: [k.x, k.y, 0.45 * u, 0.45 * u], fill: P.floor, line: P.gold, w: 0.18 * u }); }
  return out;
}
/** What was touched: the knob first, then cameras, people and the ends of their moves, because they sit on top, then the smallest thing under the finger. */
export function hitAt(plan, x, y, { u = 1, slack = 0.6, sel = '' } = {}) {
  const k = sel && knobOf(plan, sel, u); if (k && Math.hypot(k.x - x, k.y - y) <= 0.5 * u + slack) return `${sel}~turn`;
  const spots = [...plan.cams.map((o) => [o.id, o, 1]), ...plan.people.map((o) => [o.id, o, 0.9]), ...plan.people.flatMap((o) => o.moves.map((m, i) => [`${o.id}#${i}`, m, 0.8])), ...plan.cams.filter((o) => o.move).map((o) => [`${o.id}#0`, o.move, 0.7])];
  const top = spots.map(([id, o, r]) => ({ id, d: Math.hypot(o.x - x, o.y - y) - r * u })).filter((q) => q.d <= slack).sort((a, b) => a.d - b.d)[0]; if (top) return top.id;
  return plan.things.filter((t) => { const c = Math.cos(-t.r * RAD); const s = Math.sin(-t.r * RAD); const dx = x - t.x; const dy = y - t.y; return Math.abs(dx * c - dy * s) <= t.w / 2 + slack * 0.6 && Math.abs(dx * s + dy * c) <= t.d / 2 + slack * 0.6; }).sort((a, b) => a.w * a.d - b.w * b.d)[0]?.id ?? '';
}
/** Changes one thing, person or camera. `more` can be a function of it. */
export function setPart(now, id, more) { const k = ['people', 'cams', 'things'].find((l) => now[l].some((o) => o.id === id)); return k ? { [k]: now[k].map((o) => (o.id === id ? { ...o, ...(typeof more === 'function' ? more(o) : more) } : o)) } : {}; }
/** Puts what `key` names somewhere else, or turns it when the knob was dragged. A camera turned by hand stops following anyone. */
export function dragTo(now, plan, key, { x, y }, { fine = false } = {}) {
  const p = partOf(plan, key); if (!p) return {}; const step = fine ? 1 : p.list === 'things' ? 15 : 5; const round = (n) => (fine ? n : snap(n)); const to = key.endsWith('~turn') ? { r: deg(Math.round(bearing(p.at, { x, y }) / step) * step) } : { x: Math.max(-6, Math.min(plan.room.w + 6, round(x))), y: Math.max(-6, Math.min(plan.room.d + 6, round(y))) };
  return setPart(now, p.id, (o) => (p.n < 0 ? { ...to, ...('r' in to && o.at ? { at: '' } : {}) } : p.list === 'people' ? { moves: o.moves.map((m, i) => (i === p.n ? { ...m, ...to } : m)) } : { move: { ...o.move, ...to } }));
}
export const takeOut = (now, id) => Object.fromEntries(['people', 'cams', 'things'].filter((k) => now[k].some((o) => o.id === id)).map((k) => [k, now[k].filter((o) => o.id !== id)]));
