// The slate as it's used on set (module 'slate'). Every take is kept on the device first and sent when there's a signal, so losing the
// signal, closing the app or running flat never loses one. The rules are in web/src/lib/slate.js, shared with the server.
import * as S from '../../../web/src/lib/slate.js';

const hex = () => Math.floor(Math.random() * 0xffff).toString(16).padStart(4, '0');
export const takeId = () => `${Date.now().toString(16).padStart(12, '0')}-${hex()}${hex()}${hex()}`;
/** `api` is { get, put }, `keep` is { read, write }: both handed in so it can be tested without a server or a device. */
export function makeSlate(projectId, { get, put, keep, clock = () => new Date(), set = setTimeout, clear = clearTimeout, again = 20000 }) {
  const at = `/api/projects/${projectId}/slate`; const box = `takes:${projectId}`;
  let s = { all: null, takes: [], waiting: [], done: {}, on: { shotId: '', scene: '', shot: '', rolls: {}, sound: '', silent: false, day: '' }, loading: true, sending: false, offline: false, error: null, unsafe: false }; const ears = new Set(); let timer = null; let going = null;
  const tell = (p) => { s = { ...s, ...p }; ears.forEach((f) => f()); };
  const store = async () => { const ok = await keep.write(box, { takes: s.takes.filter((t) => s.waiting.includes(t.id)), done: s.done, on: s.on }); if (ok === s.unsafe) tell({ unsafe: !ok }); };
  const later = (ms) => { clear(timer); timer = set(send, ms); };
  async function send() {
    clear(timer); if (going) return going; if (!s.waiting.length && !Object.keys(s.done).length) return undefined;
    going = (async () => {
      tell({ sending: true }); const mine = s.takes.filter((t) => s.waiting.includes(t.id)).slice(0, S.LIMITS.takes); const done = s.done;
      try {
        const r = await put(at, { takes: mine, ...(Object.keys(done).length && { done }) }); const sent = new Map(mine.map((t) => [t.id, t.changedAt])); const now = new Map(s.takes.map((t) => [t.id, t.changedAt]));
        tell({ takes: S.mergeTakes(s.takes, r.takes), waiting: s.waiting.filter((id) => sent.get(id) !== now.get(id)), done: Object.fromEntries(Object.entries(s.done).filter(([k, v]) => done[k] !== v)), offline: false, error: null }); await store();
      } catch (e) { tell({ offline: e.status === 0 || e.status === undefined, error: e.status ? e : null }); }
      tell({ sending: false });
    })();
    await going; going = null; if (s.waiting.length || Object.keys(s.done).length) later(s.offline || s.error ? again : 50); return undefined;
  }
  const change = (takes, ids) => { tell({ takes, waiting: [...new Set([...s.waiting, ...ids])] }); store(); later(400); };
  const stamp = () => clock().toISOString();
  return {
    get: () => s, on: (f) => { ears.add(f); return () => ears.delete(f); }, send,
    async load() {
      tell({ loading: true, error: null }); const had = await keep.read(box);
      if (had) tell({ takes: S.mergeTakes(s.takes, had.takes ?? []), waiting: [...new Set([...s.waiting, ...(had.takes ?? []).map((t) => t.id)])], done: { ...had.done, ...s.done }, on: { ...s.on, ...had.on } });
      try { const all = await get(at); tell({ all, takes: S.mergeTakes(all.takes, s.takes), loading: false, offline: Boolean(all.keptAt) }); } catch (error) { tell({ loading: false, error }); }
      tell({ on: { ...s.on, rolls: Object.keys(s.on.rolls).length ? s.on.rolls : S.rollsNow(s.takes), sound: s.on.sound || S.soundNow(s.takes) } }); if (s.waiting.length || Object.keys(s.done).length) later(50);
    },
    /** What's on the slate now: the shot, the rolls, the sound. Remembered, so it's the same after the app was closed. */
    put(p) { tell({ on: { ...s.on, ...p } }); store(); },
    slate(t) { const x = S.cleanTake({ ...t, at: stamp(), changedAt: stamp() }); if (x) change([...s.takes, x], [x.id]); return x; },
    edit(id, p) { change(s.takes.map((t) => (t.id === id ? S.cleanTake({ ...t, ...p, changedAt: stamp() }) ?? t : t)), [id]); },
    tick(shotId, on) { tell({ done: { ...s.done, [shotId]: on }, all: s.all && { ...s.all, setups: s.all.setups.map((z) => ({ ...z, shots: z.shots.map((h) => (h.id === shotId ? { ...h, done: on } : h)) })) } }); store(); later(400); },
    stop() { clear(timer); if (s.waiting.length || Object.keys(s.done).length) send(); },
  };
}

/** Every shot in the order the shot list has them, with what the slate shows for each. */
export const shotsOf = (all, day = '') => (all?.setups ?? []).filter((z) => !day || z.day_id === day).flatMap((z) => z.shots.map((h) => ({ ...h, setup: z.letter, setupId: z.id, scene_number: z.scene_number, about: z.description, day_id: z.day_id, ...S.partsOf(h.code) })));
/** The shot after this one that isn't done, going round from the top when there's none left below. */
export function nextShot(shots, id) { const i = shots.findIndex((h) => h.id === id); const order = [...shots.slice(i + 1), ...shots.slice(0, Math.max(i, 0))]; return order.find((h) => !h.done) ?? null; }
/** The shoot day that's today, or the only one with setups on it. */
export function dayNow(all, today) { const days = all?.days ?? []; return (days.find((d) => d.date === today) ?? days.find((d) => (all.setups ?? []).some((z) => z.day_id === d.id && z.shots.some((h) => !h.done))) ?? null)?.id ?? ''; }
/** The cameras a shot uses, each with the roll it's on. */
export const rollsFor = (shot, rolls) => Object.fromEntries((shot?.cameras?.length ? shot.cameras : ['A']).map((k) => [k, rolls[k] ?? S.firstRoll(k)]));
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** Where the takes are, in a few words. */
export function sentWord(s) { const n = s.waiting.length; if (s.unsafe && n) return `${many(n, 'take')} not saved yet. Keep this open until there's a signal`; if (!n && !Object.keys(s.done).length) return s.takes.some((t) => !t.gone) ? 'Every take is saved' : ''; return s.offline ? `${many(n, 'take')} kept on this device until there's a signal` : 'Saving'; }
export const takeLine = (t) => [Object.values(t.rolls).join(', '), t.sound, t.note].filter(Boolean).join('. ');
/** "INT NIGHT", from the scene heading. */
export const lightOf = (scene) => [scene?.intExt, scene?.time].filter(Boolean).join(' ');
