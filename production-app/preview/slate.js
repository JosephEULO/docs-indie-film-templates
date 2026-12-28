// The slate in the React Native preview. The first shot of the made-up film already has three takes, and what you slate stays while the page
// is open. Same rules as the server.
import * as S from '../web/src/lib/slate.js';
import { SIGNED_STATUSES } from '../worker/src/delivery.js';
import { addSwitch } from './info.js';

export function makeSlates({ rec, project, ok, copy, calls, people }) {
  addSwitch(rec, 'slate', 'Digital slate'); const on = (p, m) => Boolean(rec[`/api/projects/${p}`]?.modules.find((x) => x.id === m)?.on); const kept = new Map();
  const sample = () => { const s = rec[`/api/projects/${project}/shots`].setups[0]; const h = s.shots[0]; const at = (m) => new Date(Date.now() - (60 - m) * 60e3).toISOString(); const t = (take, m, mark, note) => S.cleanTake({ id: `sample-take-${take}`, shotId: h.id, ...S.partsOf(h.code), take, rolls: { A: 'A001', B: 'B001' }, sound: 'S001', who: ['Rhea Vance'], mark, note, day: s.day_id, at: at(m), changedAt: at(m) }); return [t(1, 4, 'no', 'Boom in the shot'), t(2, 9, '', ''), t(3, 15, 'good', 'The one with the pause')]; };
  const of = (p) => { if (!kept.has(p)) kept.set(p, p === project ? sample() : []); return kept.get(p); };
  const answer = (method, path, b) => {
    const m = /^\/api\/projects\/([^/]+)\/slate$/.exec(path); const p = m?.[1]; if (!m || !rec[`/api/projects/${p}`]) return null; if (!on(p, 'slate')) return ok({ error: 'This part of the app is switched off.', code: 'module_off' }, 403); const shots = rec[`/api/projects/${p}/shots`]?.setups ?? [];
    if (method === 'PUT') { kept.set(p, S.mergeTakes(of(p), (b.takes ?? []).map(S.cleanTake).filter(Boolean))); for (const [id, done] of Object.entries(b.done ?? {})) for (const s of shots) for (const h of s.shots) if (h.id === id) h.done = done; return ok(copy({ ok: true, takes: of(p) })); }
    const all = people(p).filter((x) => SIGNED_STATUSES.includes(x.status)); const job = (re) => all.find((x) => x.kind === 'crew' && re.test(x.role))?.name ?? '';
    return ok(copy({ title: rec[`/api/projects/${p}`].project.title, director: job(/^(co-?)?director$/i) || (p === project ? rec['/api/me'].user.name : ''), dp: job(/director of photography|cinematographer|^d\.?p\.?$/i), takes: of(p), setups: shots, scenes: (rec[`/api/projects/${p}/script`]?.scenes ?? []).map((s) => ({ number: s.number, heading: s.heading, intExt: s.int_ext ?? s.intExt ?? '', time: s.time_of_day ?? s.time ?? '', characters: s.characters ?? [] })), cast: all.filter((x) => x.kind === 'actor').map((x) => ({ name: x.name, character: x.role })), days: calls.days(p).map((d) => ({ id: d.id, day: d.day_number, date: d.shoot_date })) }));
  };
  answer.takes = (p) => (on(p, 'slate') ? of(p) : []);
  return answer;
}
