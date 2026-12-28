// Floor plans and storyboards as they're worked on (modules 'floor_plans', 'storyboards' and 'previs'): a draft for each, shared by its
// screen and its side panel and saved by itself, and what's drawn or put on each frame.
import * as F from '../../../web/src/lib/floorPlan.js';
import * as B from '../../../web/src/lib/previs.js';
import { lightsOf, placeOf } from '../../../web/src/lib/shootPlan.js';
import { makeShared } from './plan.js';

const FLOOR = { part: 'plan', clean: F.cleanFloor, changes: F.changesIn, merge: F.mergeFloors }; const BOARD = { part: 'boards', clean: B.cleanBoards, changes: B.changesIn, merge: B.mergeBoards };
/** `api` is { get, put }, handed in so the rules can be tested without a server. `first` runs before each load, so what was just changed on the other screen is in the answer. */
export function makeFloors(projectId, { get, put, first = async () => {}, ...timers }) { const at = `/api/projects/${projectId}/floors`; return makeShared(FLOOR, { load: async () => { await first(); return get(at); }, send: (b) => put(at, b), ...timers }); }
export function makeBoards(projectId, { get, put, first = async () => {}, wait = 900, ...timers }) {
  const at = `/api/projects/${projectId}/boards`; let on = { lines: {}, small: {}, large: {} }; const ears = new Set(); const set = (k, id, v) => { on = { ...on, [k]: { ...on[k], [id]: v } }; ears.forEach((f) => f()); }; const timer = new Map(); let p;
  const send = async (id) => { clearTimeout(timer.get(id)); timer.delete(id); try { await put(`/api/shots/${id}/frame`, { lines: on.lines[id] }); p.d.look({ trouble: '' }); } catch (e) { p.d.look({ trouble: e.message }); } };
  p = makeShared(BOARD, { load: async () => { await first(); const all = await get(at); const lines = Object.fromEntries(Object.entries(all.drawn).map(([id, x]) => [id, x.lines])); on = { ...on, lines: { ...lines, ...Object.fromEntries([...timer.keys()].map((id) => [id, on.lines[id]])) } }; return all; }, send: (b) => put(at, b), ...timers });
  return { ...p, frames: {
    now: () => on, on: (f) => { ears.add(f); return () => ears.delete(f); },
    /** Lines are saved a moment after the pen lifts. */
    draw(id, lines) { set('lines', id, lines); clearTimeout(timer.get(id)); timer.set(id, setTimeout(() => send(id), wait)); },
    done: () => Promise.all([...timer.keys()].map(send)),
    async pictures() { try { const { pictures } = await get(`${at}/pictures`); on = { ...on, small: pictures }; ears.forEach((f) => f()); } catch { /* each frame shows its camera instead */ } },
    async open(id) { if (!on.small[id] || on.large[id]) return; try { set('large', id, (await get(`/api/shots/${id}/frame`)).picture); } catch { /* the small one stays */ } },
    async put(id, file, shrink) { p.d.look({ busy: id, trouble: '' }); try { const x = await shrink(file); await put(`/api/shots/${id}/frame`, { small: x.small, large: x.large }); set('small', id, `data:image/jpeg;base64,${x.small}`); set('large', id, `data:image/jpeg;base64,${x.large}`); p.d.look({ busy: '' }); } catch (e) { p.d.look({ busy: '', trouble: e.message }); } },
    async off(id) { try { await put(`/api/shots/${id}/frame`, { small: '', large: '' }); set('small', id, undefined); set('large', id, undefined); } catch (e) { p.d.look({ trouble: e.message }); } },
  } };
}

/** What both screens read: the scenes in order with their shots as they're cut, and which ones are at night. */
export function viewOf(boards, { scenes, setups }) {
  const list = B.boardsOf(boards ?? B.EMPTY, scenes, setups); const light = lightsOf(scenes); const night = new Map(scenes.map((s) => [s.number, light.get(s) === 'night']));
  return { list, of: (n) => list.find((b) => b.number === n) ?? list[0], order: (n) => [...new Set(list.find((b) => b.number === n)?.entries.map((e) => e.shot) ?? [])], night: (n) => Boolean(night.get(n)) };
}
export const sceneName = (b) => (b.number ? `${b.number}. ${b.heading}` : b.heading);
/** A room that's already drawn for the same place, so a place the film comes back to is drawn once. */
export function sameRoom(now, scenes, scene) { const at = placeOf(scene); return scenes.find((s) => s.number !== scene.number && F.hasPlan(now, s.number) && placeOf(s) === at) ?? null; }
/** How big people and cameras are drawn, in feet, so they're never too small to touch. */
export const markSize = (scale) => Math.max(1, 15 / scale);
