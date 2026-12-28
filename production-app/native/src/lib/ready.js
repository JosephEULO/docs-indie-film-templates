// Getting ready to shoot as it's worked on (module 'ready'): the draft the screen and its panel share, and the words that go with it. The
// rules are in web/src/lib/ready.js, shared with the server.
import * as R from '../../../web/src/lib/ready.js';
import { clock } from './calls.js';
import { makeShared } from './plan.js';
import { day } from './schedule.js';

const KEPT = { part: 'ready', clean: R.cleanReady, changes: R.changesIn, merge: R.mergeReady };
/** `api` is { get, put }, handed in so it can be tested without a server. */
export function makeReady(projectId, { get, put, ...timers }) { const at = `/api/projects/${projectId}/ready`; return makeShared(KEPT, { load: () => get(at), send: (b) => put(at, b), ...timers }); }

const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`; const and = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : String(l[0] ?? ''));
export const TABS = [['left', 'What\'s left'], ['crew', 'Crew'], ['rehearsals', 'Rehearsals'], ['places', 'Places'], ['things', 'Things'], ['papers', 'Paperwork'], ['food', 'Food']];
/** "Jan 15", without the year when it's plain which one is meant. */
export const short = (d) => day(d).replace(/, \d{4}$/, '');
/** How long is left, from today and the first shoot day. */
export function countdown(start, today) { if (!start) return ''; const n = Math.round((Date.parse(`${start}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5); return n > 1 ? `${n} days until you shoot` : n === 1 ? 'You shoot tomorrow' : n === 0 ? 'You shoot today' : 'The shoot has started'; }
const STAGE = { Signed: 'ok', Wrapped: 'ok' };
/** Where someone stands, in a few words: what Cast & Crew says when they're on it, and what they answered here until then. */
export function standing(j) { if (!j.person) return null; if (j.listed) return [j.listed.status, STAGE[j.listed.status] ?? 'info']; const s = j.person.said; return s === 'yes' ? ['Said yes', 'ok'] : s === 'asked' ? ['Asked, no answer yet', 'warn'] : s === 'no' ? ['Can\'t do it', 'bad'] : ['Not asked yet', '']; }
export const sceneWord = (list) => (list.length ? `${list.length === 1 ? 'Scene' : 'Scenes'} ${and(list)}` : '');
export const placeLine = (p) => [sceneWord(p.scenes), p.days.length ? `shoots ${and(p.days.map((d) => (d.date ? short(d.date) : `day ${d.n}`)))}` : p.id && p.scenes.length ? 'not on the schedule yet' : ''].filter(Boolean).join(', ');
export const spotWord = (s) => ({ idea: ['An idea', ''], asked: ['Asked', 'warn'], locked: ['Locked', 'ok'] })[s.state];
/** Where a thing comes from, in one line, or what the crew has that would do. */
export function thingLine(t) {
  const { a } = t; const from = a.from ? ({ own: `From ${a.from}`, borrow: `Borrowing from ${a.from}`, rent: `Renting from ${a.from}`, buy: `Buying from ${a.from}`, make: `Made by ${a.from}` })[a.source] : { own: 'Ours', borrow: 'Borrowing it', rent: 'Renting it', buy: 'Buying it', make: 'Making it' }[a.source];
  if (a.source === 'without') return 'Doing without it'; if (a.source) return `${from}${!a.got && a.by ? `, by ${short(a.by)}` : ''}`;
  const x = t.have[0]; return x ? `${x.ownerName ? `${x.ownerName} has` : x.source === 'rent' ? `${x.from || 'Someone'} rents` : 'You have'} ${x.name}` : 'Nowhere to get it yet';
}
export const needLine = (t) => [sceneWord(t.scenes), t.first && (t.first.date ? `first needed ${short(t.first.date)}` : `first needed on day ${t.first.n}`)].filter(Boolean).join(', ');
export const paperWord = (p) => ({ '': ['Not started', ''], asked: ['Asked for', 'warn'], done: ['Done', 'ok'], none: ['Not needed', ''] })[p.state];
export const headsLine = (m) => `${many(m.heads, 'person', 'people')}: ${and([many(m.crew, 'crew member'), m.cast ? `${m.cast} in the cast` : '', m.extras ? many(m.extras, 'extra') : ''].filter(Boolean))}`;
export const whenOf = (r) => [r.on ? short(r.on) : 'No day yet', r.at !== null && clock(r.at)].filter(Boolean).join(', ');
