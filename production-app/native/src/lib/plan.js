// A story's logline, premise and beats as they're written (module 'story_plan'). It saves by itself, only the parts that changed. When
// someone else saved meanwhile, the two are put together, and a person is asked only when both rewrote the same thing. The story board
// is the same plan, so it's the same draft: a beat moved there has moved in the list too.
import { changesIn, cleanPlan, listed, mergePlans, same } from '../../../web/src/lib/storyPlan.js';
import { makeDraft } from './draft.js';

const PLAN = { part: 'plan', clean: cleanPlan, changes: changesIn, merge: mergePlans };
export const makePlan = (o) => makeShared(PLAN, o);
/** Anything two people can write at once: `part` is what the server calls it, and the rest are its rules (see storyPlan.js, visionBook.js). */
export function makeShared({ part, clean, changes, merge }, { load, send, ...timers }) {
  let base = null; let d = null;
  const save = async (now, all) => {
    let mine = now;
    for (let go = 0; go < 4; go += 1) {
      const f = clean(changes(base, mine)); if (!Object.keys(f).length) return all;
      try { const r = await send({ ...f, baseVersion: base.version }); base = r[part]; return { ...d.get().all, [part]: r[part] }; } catch (e) {
        if (e.data?.code !== 'conflict') throw e;
        const theirs = e.data[part]; const { now: both, clashes } = merge(base, mine, theirs);
        const typed = (cur) => merge(mine, cur, both).now; d.take(typed);   // whatever was typed while this was on its way stays
        if (clashes.length) { d.look({ clash: { fields: clashes, by: theirs.updatedByName, theirs } }); throw Object.assign(new Error('Pick whose words stay, and it will save.'), { clash: true }); }
        base = theirs; mine = both;
      }
    }
    throw new Error('Someone else is changing this right now. It will try again when you write something.');
  };
  d = makeDraft({ load: async () => { const all = await load(); const { dirty, saving } = d.get(); if (all[part] && !dirty && !saving) base = all[part]; return all; }, pick: (all) => all[part] ?? null, save, ...timers });
  // The beats changed places here, so a script open beside them can move its pages without asking.
  const shifted = (was, c) => { if (!c.beats) return; const had = new Set(was.beats.map((b) => b.id)); const now = c.beats.filter((b) => had.has(b.id)); const old = was.beats.filter((b) => c.beats.some((x) => x.id === b.id)); if (now.some((b, i) => b.id !== old[i].id)) d.look({ moved: true }); };
  const steps = []; const told = () => d.look({ undo: steps.at(-1)?.say ?? '' });
  return {
    d,
    /** A move, a link, a beat parked: one step, saved like anything else and easy to take back. `say` names it. */
    act(change, say) {
      const now = d.get().now; const keys = Object.keys(change).filter((k) => !same(change[k], now[k])); if (!keys.length) return;
      const of = (x) => Object.fromEntries(keys.map((k) => [k, x[k]])); steps.push({ say, before: of(now), after: of(change) }); if (steps.length > 60) steps.shift(); d.change(of(change)); told(); shifted(now, change);
    },
    /** Takes back the last step and nothing else: words written since, and what someone else changed, stay. */
    undo() {
      for (let s = steps.pop(); s; s = steps.pop()) {
        const now = d.get().now; const { now: back, clashes } = merge({ ...now, ...s.after }, { ...now, ...s.before }, now);
        const out = Object.fromEntries(Object.keys(s.before).filter((k) => !clashes.includes(k) && !same(back[k], now[k])).map((k) => [k, back[k]])); if (Object.keys(out).length) { d.change(out); told(); shifted(now, out); return s.say; }
      }
      told(); return '';
    },
    async settle(mine) {
      const { clash } = d.get().ui; if (!clash) return; base = clash.theirs; d.look({ clash: null });
      d.change(mine ? {} : Object.fromEntries(clash.fields.map((k) => [k, clash.theirs[k]]))); await d.save();
    },
  };
}

let made = 0;
export const newBeat = (hint = '', text = '') => ({ id: `b${Date.now().toString(36)}${(made += 1).toString(36)}${Math.random().toString(36).slice(2, 5)}`, text, hint, moves: false, reveals: false });
export const putAfter = (list, id, b) => { const i = list.findIndex((x) => x.id === id); return i < 0 ? [...list, b] : [...list.slice(0, i + 1), b, ...list.slice(i + 1)]; };
/** Up or down among the beats the list shows. */
export const shift = (list, id, by) => { const seen = listed(list); const other = seen[seen.findIndex((x) => x.id === id) + by]; const i = list.findIndex((x) => x.id === id); if (!other || i < 0) return list; const out = [...list]; const to = out.indexOf(other); [out[i], out[to]] = [out[to], out[i]]; return out; };
/** "3 and 5", "1, 2 and 4" */
export const andList = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : String(l[0] ?? ''));
