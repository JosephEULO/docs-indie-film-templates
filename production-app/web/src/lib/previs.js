// Storyboards and previs (modules 'storyboards' and 'previs'), shared by the server, the app and the preview: the order the shots are cut
// in, how long each one holds, what's drawn on it, and whether the film goes to a live shoot, to AI, or to both. The shots themselves stay
// in the Shot List, and what a camera sees comes from the floor plan. Neither is copied here.
import { idOf, line, listOf, mergeFields, same } from './storyPlan.js';
import { camFor, during, hasPlan, isInside, planOf, seenBy } from './floorPlan.js';

export const EMPTY = { cut: [], frames: [], way: '' }; export const FIELDS = Object.keys(EMPTY);
export const NAMES = { cut: 'order of the shots', frames: 'frames', way: 'way it will be shot' };
export const WAYS = [['live', 'A live shoot'], ['ai', 'AI'], ['mix', 'Both']]; const LONG = { ECU: 2, Insert: 2, CU: 3, MCU: 3, OTS: 4, MS: 4, '2-shot': 5, MWS: 5, POV: 3, WS: 5 };
export const LIMITS = { cut: 3000, frames: 3000, say: 300, lines: 400, points: 24000 };
const secs = (v, or) => { const n = Math.round(Number(v) * 2) / 2; return n >= 0.5 && n <= 600 ? n : or; };
export const secsFor = (size) => LONG[size] ?? 4;

export function cleanBoards(b) {
  const out = {};
  if ('cut' in b) out.cut = listOf(b.cut, LIMITS.cut, (x, id) => ({ id, scene: line(x.scene, 12), shot: idOf(x.shot), secs: secs(x.secs, 4), say: line(x.say, LIMITS.say) })).filter((x) => x.shot);
  if ('frames' in b) out.frames = listOf(b.frames, LIMITS.frames, (x, id) => ({ id, aim: idOf(x.aim), out: Boolean(x.out), ai: Boolean(x.ai) })).filter((x) => x.aim || x.out || x.ai);
  if ('way' in b) out.way = WAYS.some(([w]) => w === b.way) ? b.way : '';
  return out;
}
export const changesIn = (from, to) => Object.fromEntries(FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]]));
export const mergeBoards = (from, mine, theirs) => mergeFields({ fields: FIELDS, byId: ['cut', 'frames'] }, from, mine, theirs);

// --- the shots as they're cut ------------------------------------------------------------------------------------------------------
const GROUPS = ['abc', 'ots', 'icu', 'single']; const TO_CUT = { WS: 0, MWS: 1, '2-shot': 2, MS: 3, OTS: 4, POV: 5, MCU: 6, CU: 7, Insert: 8, ECU: 9 };
/** The scenes in the script's order, each with its shots in the order they're cut. Until someone moves one, wide shots come first and close ones last. */
export function boardsOf(now, scenes, setups) {
  const shots = new Map(setups.flatMap((s) => s.shots.map((h) => [h.id, { ...h, setup: s }]))); const frame = new Map(now.frames.map((f) => [f.id, f])); const known = new Set(scenes.map((s) => s.number)); const extra = [...new Set(setups.map((s) => s.scene_number || ''))].filter((n) => !known.has(n));
  const by = new Map(); for (const h of shots.values()) { const n = h.setup.scene_number || ''; if (!by.has(n)) by.set(n, []); by.get(n).push(h); } const cut = new Map(); for (const e of now.cut) { const h = shots.get(e.shot); if (!h || frame.get(h.id)?.out) continue; const n = h.setup.scene_number || ''; if (!cut.has(n)) cut.set(n, []); cut.get(n).push({ ...e, scene: n }); }
  const seen = new Set(); let at = 0;
  return [...scenes.filter((s) => !seen.has(s.number) && seen.add(s.number)), ...extra.map((number) => ({ number, heading: number ? `Scene ${number}` : 'No scene given yet', int_ext: '', time_of_day: '', cast: [] }))].map((s) => {
    const all = by.get(s.number) ?? []; const own = cut.get(s.number) ?? []; const has = new Set(own.map((e) => e.shot)); const rest = all.filter((h) => !has.has(h.id) && !frame.get(h.id)?.out).sort((a, b) => (own.length ? 0 : (TO_CUT[a.size] ?? 5) - (TO_CUT[b.size] ?? 5)) || a.setup.letter.localeCompare(b.setup.letter) || GROUPS.indexOf(a.group_kind) - GROUPS.indexOf(b.group_kind) || a.position - b.position);
    const entries = [...own, ...rest.map((h) => ({ id: `s${h.id}`, scene: s.number, shot: h.id, secs: secsFor(h.size), say: '' }))].map((e) => { const h = shots.get(e.shot); const start = at; at += e.secs; return { ...e, start, h: { ...h, aim: frame.get(h.id)?.aim ?? '', ai: Boolean(frame.get(h.id)?.ai) } }; });
    return { ...s, entries, left: all.filter((h) => frame.get(h.id)?.out), secs: entries.reduce((n, e) => n + e.secs, 0) };
  }).filter((s) => known.has(s.number) || s.entries.length || s.left.length);
}
const bare = ({ id, scene, shot, secs: n, say }) => ({ id, scene, shot, secs: n, say });
/** Changes one scene's cut. `fn` gets its entries and answers with the new ones; the other scenes stay as they are. */
export function recut(now, boards, number, fn) {
  const next = fn(boards.find((b) => b.number === number)?.entries.map(bare) ?? []); const shots = new Set(boards.flatMap((b) => (b.number === number ? [...b.entries.map((e) => e.shot), ...b.left.map((h) => h.id)] : []))); const first = now.cut.findIndex((e) => shots.has(e.shot)); const rest = now.cut.filter((e) => !shots.has(e.shot));
  const at = first < 0 ? rest.length : now.cut.slice(0, first).filter((e) => !shots.has(e.shot)).length; return { cut: [...rest.slice(0, at), ...next, ...rest.slice(at)] };
}
export const stepOf = (list, id, by) => { const i = list.findIndex((e) => e.id === id); const j = i + by; if (i < 0 || j < 0 || j >= list.length) return list; const out = [...list]; [out[i], out[j]] = [out[j], out[i]]; return out; };
export const setFrame = (now, shot, more) => { const was = now.frames.find((f) => f.id === shot) ?? { id: shot, aim: '', out: false, ai: false }; const next = { ...was, ...more }; const rest = now.frames.filter((f) => f.id !== shot); return { frames: next.aim || next.out || next.ai ? [...rest, next] : rest }; };
export const lengthOf = (boards) => boards.reduce((n, b) => n + b.secs, 0);
/** "1:05". */
export const clockOf = (n) => { const s = Math.max(0, Math.floor(n + 1e-6)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** Which shot is up at a moment, and how far through it. */
export function shotAt(entries, time) { if (!entries.length) return null; const base = entries[0].start; const i = Math.max(0, entries.findIndex((e) => time < e.start - base + e.secs)); const e = time >= entries.at(-1).start - base + entries.at(-1).secs ? entries.at(-1) : entries[i]; return { e, t: Math.max(0, Math.min(1, (time - (e.start - base)) / e.secs)) }; }
/** The sizes and places that make a cut hard to follow. Said once, stops nobody. */
export function watchFor(entries) {
  const out = new Map(); entries.forEach((e, i) => { const b = entries[i - 1]; if (!b) return; if (b.shot === e.shot) out.set(e.id, 'The same shot twice in a row, so this cut will look like a jump'); else if (b.h.size && b.h.size === e.h.size && b.h.setup.id === e.h.setup.id && b.h.aim === e.h.aim && !['OTS', 'Insert', 'POV'].includes(e.h.size)) out.set(e.id, 'Same size from the same place as the shot before, so this cut may look like a jump'); }); return out;
}

// --- drawing on a frame ------------------------------------------------------------------------------------------------------------
export const PENS = ['#1c1914', '#7d7566', '#c0392b', '#2c5f8a', '#ffffff'];
/** Lines as they're kept: which pen, how thick, and its points in thousandths of the frame's width. Throws the sentence to show. */
export function cleanLines(raw) {
  let left = LIMITS.points; if (!Array.isArray(raw)) return []; if (raw.length > LIMITS.lines) throw new Error('That drawing has more lines than a frame can hold.');
  return raw.map((l) => { const p = (Array.isArray(l?.p) ? l.p : []).map((n) => Math.max(-20, Math.min(1020, Math.round(Number(n) || 0)))); if (p.length % 2) p.pop(); left -= p.length; if (left < 0) throw new Error('That drawing is more than a frame can hold.'); return { c: PENS.includes(l?.c) ? l.c : PENS[0], w: Math.max(1, Math.min(60, Math.round(Number(l?.w) || 4))), p }; }).filter((l) => l.p.length >= 2);
}

// --- a shot's picture ----------------------------------------------------------------------------------------------------------------
/** What a shot looks like from its camera on the floor plan, `t` of the way through it, or null when its camera isn't on a plan yet. `letter` asks for one camera of several. */
export function seeShot(floors, h, { order = [], t = 0, night = false, scene, letter = '' } = {}) {
  const n = h.setup.scene_number || ''; if (!floors || !hasPlan(floors, n)) return null; const still = planOf(floors, n); const at = camFor(still, h, h.setup.id, letter); if (!at) return null;
  const plan = during(still, order, h.id, t); const cam = plan.cams.find((c) => c.id === at.id); return { plan, cam, shapes: seenBy(plan, cam, h, { t, night, inside: isInside(scene ?? {}) }) };
}
