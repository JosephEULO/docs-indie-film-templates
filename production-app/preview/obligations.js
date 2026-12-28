// Cash in, cash out in the React Native preview, on made-up money. What people were promised is read from the sample's own deal memos and what
// the film cost from its own receipts and timecards, so approving a receipt changes the steps here, as it does on the server.
import * as O from '../web/src/lib/obligations.js';
import { addSwitch } from './info.js';

const day = (n = 0) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10); const SIGNED = ['Signed', 'Wrapped'];
export function makeObligations({ rec, project, other, ok, copy, people, budget, offers }) {
  addSwitch(rec, 'obligations', 'Cash in, cash out'); const me = rec['/api/me'].user; const on = (p, m) => Boolean(rec[`/api/projects/${p}`]?.modules.find((x) => x.id === m)?.on); const kept = new Map(); const rhea = people.on(project).find((p) => p.name === 'Rhea Vance'); const sam = people.on(other).find((p) => p.id === 'sam-edits');
  const BLOOM = {
    came: [{ id: 'm-1', on: day(-64), who: 'Dana Price', from: 'invested', cents: 100000, more: 10, share: 10, note: 'Signed letter, paid by check.' }, { id: 'm-2', on: day(-58), who: '41 people on the crowdfunding page', from: 'gift', cents: 200000 }, { id: 'm-3', on: day(-21), who: 'Copper Lantern Releasing', from: 'deal', offer: 'o-1', cents: 150000, note: 'The advance.' }, { id: 'm-4', on: day(-12), who: 'Harbor Shorts Festival', from: 'prize', cents: 50000 }, { id: 'm-5', on: day(-5), who: 'Rentals and ads', from: 'platform', cents: 185000 }],
    went: [{ id: 'w-1', on: day(-40), who: 'Bright Rental House', what: 'Camera and lights', for: 'make', cents: 160000 }, { id: 'w-2', on: day(-38), who: 'Union Street Diner', what: 'Location fee', for: 'make', cents: 80000 }, { id: 'w-3', on: day(-14), who: 'Corner Print Shop', what: 'Posters', for: 'release', cents: 18000 }],
    paid: [{ id: 'p-1', on: day(-4), who: 'm-1', name: 'Dana Price', step: 'costs', cents: 100000, how: 'check' }, ...(rhea ? [{ id: 'p-2', on: day(-3), who: rhea.id, name: rhea.name, step: 'deferred', cents: 40000, how: 'bank', got: day(-2) }] : [])],
    reports: [{ id: 'r-1', who: 'Dana Price', every: 'quarterly', next: day(6), note: 'What came in, what went out, and what\'s left.', sent: [{ id: 's-1', on: day(-85), upTo: day(-86) }] }],
  };
  const sample = (p) => (p === project ? BLOOM : p === other && sam ? { paid: [{ id: 'p-9', on: day(-6), who: sam.id, name: sam.name, step: 'deferred', cents: 25000, how: 'app' }] } : {});
  const of = (p) => { if (!kept.has(p)) kept.set(p, { ...copy(O.EMPTY), ...O.cleanMoney(copy(sample(p))), version: p === project || p === other ? 1 : 0, updatedAt: null, updatedByName: '' }); return kept.get(p); };
  const one = (p) => ({ id: p.id, name: p.name, kind: p.kind, role: p.role, signed: SIGNED.includes(p.status), deal: p.deal });
  const found = (p) => { const spent = on(p, 'expenses') || on(p, 'timecards') ? budget(p) : null; return O.foundFrom({ people: people.on(p).filter((q) => !['Invited', 'Profile complete'].includes(q.status)).map(one), report: spent?.report ?? null, back: spent?.back ?? 0, offers: on(p, 'distribution') ? offers(p) : null }); };
  function answer(method, path, b) {
    const mine = /^\/api\/me\/work\/([^/]+)\/obligations(\/got)?$/.exec(path);
    if (mine) {
      const p = [project, other].find((id) => people.on(id).some((q) => q.id === mine[1])); const person = p && people.on(p).find((q) => q.id === mine[1]); if (!person) return null; if (!on(p, 'obligations')) return ok({ error: 'This part of the app is off for this project.', code: 'module_off' }, 403);
      if (mine[2]) { const o = of(p); o.paid = o.paid.map((k) => (k.id === b.payment && k.who === person.id ? { ...k, got: day() } : k)); o.version += 1; return ok({ ok: true }); }
      return ok(copy(SIGNED.includes(person.status) ? O.mineFrom(of(p), one(person)) : { promises: [], payments: [], schedule: '' }));
    }
    const m = /^\/api\/projects\/([^/]+)\/obligations$/.exec(path); const p = m?.[1]; if (!m || !rec[`/api/projects/${p}`]) return null; if (!on(p, 'obligations')) return ok({ error: 'This part of the app is off for this project.', code: 'module_off' }, 403); const o = of(p);
    if (method === 'PUT') { if (b.baseVersion !== o.version) return ok({ error: 'Someone else changed this while you were working on it.', code: 'conflict', money: copy(o) }, 409); let f; try { f = O.cleanMoney(b); } catch (e) { return ok({ error: e.message }, 400); } if (f.paid) f.paid = O.keepGot(f.paid, o.paid); kept.set(p, { ...o, ...f, version: o.version + 1, updatedAt: new Date().toISOString(), updatedByName: me.name }); return ok(copy({ money: of(p) })); }
    return ok(copy({ money: o, found: found(p) }));
  }
  /** For the dates board and the dashboard. */
  answer.days = (p) => (on(p, 'obligations') ? O.daysOf(of(p), found(p)) : []);
  return answer;
}
