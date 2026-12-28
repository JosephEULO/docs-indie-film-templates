// The edit as it's worked on (modules 'cuts', 'effects', 'color' and 'sound'): one draft the four screens and their panels share, and the
// words that go with it. The rules are in web/src/lib/postPlan.js, shared with the server.
import * as P from '../../../web/src/lib/postPlan.js';
import { cube } from '../../../web/src/lib/lut.js';
import { makeShared } from './plan.js';
import { day } from './schedule.js';

const KEPT = { part: 'post', clean: P.cleanPost, changes: P.changesIn, merge: P.mergePost };
export function makePost(projectId, { get, put, ...timers }) { const at = `/api/projects/${projectId}/post`; return makeShared(KEPT, { load: () => get(at), send: (b) => put(at, b), ...timers }); }
export const STATE = { '': ['To do', ''], going: ['Working on it', 'warn'], done: ['Done', 'ok'], out: ['Not needed', ''] };
export const short = (d) => day(d).replace(/, \d{4}$/, '');
/** "Feb 3, 12:40 long" */
export const cutLine = (c) => [c.on && short(c.on), c.secs !== null && `${P.clockOf(c.secs)} long`].filter(Boolean).join(', ');
export const songWord = (m) => (m.clear ? [m.item ? 'Signed in Chain of Title' : 'We have the rights', 'ok'] : m.item ? ['Not signed yet', 'warn'] : m.rights === 'asked' ? ['Asked for the rights', 'warn'] : ['No rights yet', 'bad']);
export const doneWord = (list) => { const l = list.filter((x) => x.state !== 'out'); const n = l.filter((x) => x.state === 'done').length; return l.length ? (n === l.length ? 'Everything is done.' : `${n} of ${l.length} done.`) : ''; };
/** A LUT's file name: the film, the look and which way. */
export const lutFile = (film, look, way) => `${[film, look, way].map((t) => String(t || '').replace(/[^\p{L}\p{N} _-]+/gu, '').trim()).filter(Boolean).join(' - ').slice(0, 90) || 'Look'}.cube`;
export const lutOf = (film, l, pick) => [lutFile(film, l.name || 'Look', pick.name), cube(`${film} ${l.name}`, pick.look, pick.amount)];
