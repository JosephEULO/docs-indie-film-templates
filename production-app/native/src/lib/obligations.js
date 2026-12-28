// Cash in, cash out as it's worked on. It saves by itself, only the parts that changed, like the vision book. The rules and the math are in
// web/src/lib/obligations.js.
import * as O from '../../../web/src/lib/obligations.js';
import { makeShared } from './plan.js';
import { cash } from './money.js';

const KEPT = { part: 'money', clean: O.cleanMoney, changes: O.changesIn, merge: O.mergeMoney };
export function makeOwing(projectId, { get, put, ...timers }) { const at = `/api/projects/${projectId}/obligations`; return makeShared(KEPT, { load: () => get(at), send: (b) => put(at, b), ...timers }); }

/** Where somebody stands, in a few words. */
export function standing(p) {
  if (p.held) return ['Left out for now', '']; if (!p.signed) return ['Hasn\'t signed yet', '']; if (p.owed > 0) return [`${cash(p.owed)} owed now`, 'warn'];
  const fixed = p.promises.filter((q) => 'cents' in q); const only = p.promises.every((q) => 'cents' in q); if (fixed.length && only && fixed.every((q) => q.cents) && p.paid >= fixed.reduce((t, q) => t + q.cents, 0)) return ['Paid in full', 'ok'];
  if (p.promises.every((q) => q.step === 'work')) return p.done ? ['Done', 'ok'] : ['Still to do', '']; return ['Nothing owed yet', ''];
}
/** What the film still has to earn before there's a profit to share. */
export const untilProfit = (s) => s.steps.filter((q) => q.id !== 'share').reduce((t, q) => t + q.need - q.got, 0);
export const stepLine = (q) => (q.id === 'share' ? (q.got ? `${cash(q.got)} to share` : 'Nothing to share yet') : !q.need ? 'Nothing here' : q.got >= q.need ? `${cash(q.need)}, covered` : `${cash(q.got)} of ${cash(q.need)}`);
