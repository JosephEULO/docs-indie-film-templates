// A story's logline, premise and beats as they're written (module 'story_plan'). It saves by itself, only the parts that changed. When
// someone else saved meanwhile, the two are put together, and a person is asked only when both rewrote the same thing.
import { changesIn, cleanPlan, mergePlans } from '../../../web/src/lib/storyPlan.js';
import { makeDraft } from './draft.js';

export function makePlan({ load, send, ...timers }) {
  let base = null; let d = null;
  const save = async (now, all) => {
    let mine = now;
    for (let go = 0; go < 4; go += 1) {
      const f = cleanPlan(changesIn(base, mine)); if (!Object.keys(f).length) return all;
      try { const r = await send({ ...f, baseVersion: base.version }); base = r.plan; return { ...all, plan: r.plan }; } catch (e) {
        if (e.data?.code !== 'conflict') throw e;
        const theirs = e.data.plan; const { now: both, clashes } = mergePlans(base, mine, theirs);
        const typed = (cur) => mergePlans(mine, cur, both).now; d.take(typed);   // whatever was typed while this was on its way stays
        if (clashes.length) { d.look({ clash: { fields: clashes, by: theirs.updatedByName, theirs } }); throw Object.assign(new Error('Pick whose words stay, and it will save.'), { clash: true }); }
        base = theirs; mine = both;
      }
    }
    throw new Error('Someone else is changing this right now. It will try again when you write something.');
  };
  d = makeDraft({ load: async () => { const all = await load(); if (all.plan) base = all.plan; return all; }, pick: (all) => all.plan ?? null, save, ...timers });
  return {
    d,
    async settle(mine) {
      const { clash } = d.get().ui; if (!clash) return; base = clash.theirs; d.look({ clash: null });
      d.change(mine ? {} : Object.fromEntries(clash.fields.map((k) => [k, clash.theirs[k]]))); await d.save();
    },
  };
}

let made = 0;
export const newBeat = (hint = '', text = '') => ({ id: `b${Date.now().toString(36)}${(made += 1).toString(36)}${Math.random().toString(36).slice(2, 5)}`, text, hint, moves: false, reveals: false });
export const putAfter = (list, id, b) => { const i = list.findIndex((x) => x.id === id); return i < 0 ? [...list, b] : [...list.slice(0, i + 1), b, ...list.slice(i + 1)]; };
export const shift = (list, id, by) => { const i = list.findIndex((x) => x.id === id); const to = i + by; if (i < 0 || to < 0 || to >= list.length) return list; const out = [...list]; [out[i], out[to]] = [out[to], out[i]]; return out; };
/** "3 and 5", "1, 2 and 4" */
export const andList = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : String(l[0] ?? ''));
