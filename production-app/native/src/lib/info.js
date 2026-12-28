// The information page as it's worked on (module 'info_page'): the draft the screen and its panel share, and the words that go with it. The
// rules are in web/src/lib/infoPage.js, shared with the server.
import * as I from '../../../web/src/lib/infoPage.js';
import { makeShared } from './plan.js';

const KEPT = { part: 'info', clean: I.cleanInfo, changes: I.changesIn, merge: I.mergeInfo };
/** `api` is { get, put }, handed in so it can be tested without a server. */
export function makeInfo(projectId, { get, put, ...timers }) { const at = `/api/projects/${projectId}/info`; return makeShared(KEPT, { load: () => get(at), send: (b) => put(at, b), ...timers }); }

export const TABS = [['people', 'People'], ['places', 'Places'], ['vendors', 'Vendors'], ['gear', 'Gear']];
/** What a call sheet would leave empty for this person, in a few words, or ''. */
export function lacks(p) { const out = []; if (!p.email) out.push('email'); if (!p.phone && !p.minor) out.push('phone'); if (!p.imdb) out.push('IMDb link'); return out.length ? `No ${out.length > 1 ? `${out.slice(0, -1).join(', ')} or ${out.at(-1)}` : out[0]} yet` : ''; }
/** People the way the page lists them: the cast, then the crew by department. */
export function groupsOf(people) {
  const cast = people.filter((p) => p.kind === 'actor'); const crew = people.filter((p) => p.kind !== 'actor'); const depts = [...new Set(crew.map((p) => p.department || 'Crew'))].sort();
  return [...(cast.length ? [['Cast', cast]] : []), ...depts.map((d) => [d, crew.filter((p) => (p.department || 'Crew') === d)])];
}
/** Places by what they're for, in the order a day uses them. */
export const placesBy = (places) => I.KINDS.map(([k, label]) => [k, k === 'set' ? 'Sets' : label, places.filter((p) => p.kind === k)]).filter(([, , l]) => l.length);
export const find = (list, words) => { const w = words.trim().toLowerCase(); return w ? list.filter((x) => Object.values(x).some((v) => typeof v === 'string' && v.toLowerCase().includes(w))) : list; };
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** What came in from a pasted list, in one sentence. */
export const broughtIn = (r) => [r.added && `${many(r.added, 'person', 'people')} added`, r.filled && `${many(r.filled, 'person', 'people')} filled in`, r.same && `${r.same} already here`].filter(Boolean).join(', ') || 'Nobody new came in';
