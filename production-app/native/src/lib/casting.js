// Casting and the union check as they're worked on: the drafts each screen shares with its panel, and the words that go with them. The
// rules are in web/src/lib/casting.js and unionCheck.js, shared with the server.
import * as C from '../../../web/src/lib/casting.js';
import * as U from '../../../web/src/lib/unionCheck.js';
import { exportDoc, fromBreakdownScenes } from '../../../web/src/lib/screenplay.js';
import { makeShared } from './plan.js';
import { pagesOf } from './scenes.js';
import { day } from './schedule.js';

const CASTING = { part: 'casting', clean: C.cleanCasting, changes: C.changesIn, merge: C.mergeCasting }; const CHECK = { part: 'check', clean: U.cleanCheck, changes: U.changesIn, merge: U.mergeCheck };
/** `api` is { get, put }, handed in so it can be tested without a server. */
export function makeCasting(projectId, { get, put, ...timers }) { const at = `/api/projects/${projectId}/casting`; return makeShared(CASTING, { load: () => get(at), send: (b) => put(at, b), ...timers }); }
export function makeUnion(projectId, { get, put, ...timers }) { const at = `/api/projects/${projectId}/union`; return makeShared(CHECK, { load: () => get(at), send: (b) => put(at, b), ...timers }); }

const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`; const and = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '');
export const andList = and;
/** "Scenes 1 and 2, 3 3/8 pages" */
export const sidesLine = (list) => (list.length ? `Reads ${list.length === 1 ? 'scene' : 'scenes'} ${and(list.map((s) => s.number))}, ${pagesOf(C.eighthsOf(list))} ${C.eighthsOf(list) > 8 ? 'pages' : 'page'}` : '');
export function rolesLine(now, left) { const cast = now.roles.filter((r) => C.whoHas(now, r)).length; return [now.roles.length ? `${many(now.roles.length, 'role')}, ${cast === now.roles.length ? 'all cast' : cast ? `${cast} cast` : 'nobody cast yet'}.` : '', left ? `${left === 1 ? '1 character' : `${left} characters`} in the story ${left === 1 ? 'has' : 'have'} no role yet.` : ''].filter(Boolean).join(' '); }
/** The pages one person reads, and nothing else from the script. */
export function sidesPage(role, list, title) { const doc = fromBreakdownScenes(list); doc.elements.filter((e) => e.type === 'scene').forEach((e, i) => { e.sceneNumber = list[i]?.number ?? ''; }); return exportDoc('pdf', doc, { title: `${title}, sides for ${role.name || 'a role'}`, sceneNumbers: true }).data; }
/** Someone on the cast list already, by their email, or by name when there isn't one. */
export const onList = (t, cast) => cast.find((p) => (t.email && p.email ? p.email.toLowerCase() === t.email.toLowerCase() : C.sameName(p.name, t.name))) ?? null;
/** What Cast & Crew needs to invite them and start their deal memo. */
export const inviteFor = (t, role) => ({ kind: 'actor', name: t.name, email: t.email, role: role.name, roleType: role.type, unionStatus: t.union === 'yes' ? 'SAG-AFTRA' : 'Non-Union' });
export const priceIn = (t) => { const v = String(t).replace(/[$,\s]/g, ''); if (!v) return null; const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= 1e9 ? Math.round(n * 100) : undefined; };
export const minutesIn = (t) => { const v = String(t).trim(); if (!v) return null; const n = Number(v); return Number.isInteger(n) && n >= 0 && n <= U.LIMITS.minutes ? n : undefined; };

/** What the screen says first. Nothing here says a film is cleared until someone ticks that the union said so. */
export function answerOf(f, people, r) {
  const n = U.needOf(f, people); const pick = U.chosenFor(f, r); const names = and(people.map((p) => p.name || 'Someone'));
  if (n.need === 'ask') return { big: 'Do you want a union actor?', say: 'If nobody on the film is in SAG-AFTRA, you don\'t need an agreement with them.' };
  if (n.need === 'no') return { big: 'You don\'t need a union agreement.', say: 'That\'s true while nobody in the cast is in SAG-AFTRA. Ask everyone who auditions.' };
  const who = n.why === 'people' ? `${names} ${people.length > 1 ? 'are' : 'is'} in SAG-AFTRA, and` : 'A member'; const rule = `${who} can't work on the film until your company has signed with the union.`;
  if (pick && U.clearedFor(f, pick.a)) return { big: 'The union has cleared the film.', say: `Under the ${pick.a.name}. Keep up the time sheets and send in the final papers after the shoot.`, ok: true };
  const only = people.length > 0 && people.every((p) => p.as === 'reading');   // nobody has a part yet, so there's still a choice
  if (only) return { big: pick ? `Casting ${names} means signing the ${pick.a.name}.` : `Casting ${names} means signing with the union.`, say: rule + (pick ? '' : ' Answer the questions below to see which agreement fits.') };
  return { big: pick ? `You need an agreement. The ${pick.a.name} looks like the best fit.` : 'You need an agreement with the union.', say: rule + (pick ? '' : ' Answer the questions below to see which one fits.') };
}
const ASK = { budget: 'the budget', minutes: 'the running time', usa: 'whether it all shoots in the United States', school: 'whether it\'s for a class', shows: 'where it will be seen', has: 'what\'s in it', paid: 'whether anyone has paid for it' };
export const askLine = (r) => (r.first ? `Say ${and([...new Set(r.ask)].map((k) => ASK[k]))} to see if the ${r.first.a.name} fits${r.best ? '. It\'s simpler' : ''}.` : '');
/** For one agreement that might fit: what it turns on. */
export const dependsOn = (ask) => `It depends on ${and([...new Set(ask)].map((k) => ASK[k]))}.`;
export const pageWord = (p) => ({ same: ['Still says the same', 'ok'], changed: ['Has changed. Read it before you rely on this', 'warn'], unread: ['Couldn\'t be opened', 'warn'] })[p.state] ?? ['Not checked since', ''];
/** When the figures were last known to be right, and what to be careful of. */
export function latestLine(pages) {
  const read = pages.filter((p) => p.readAt); const changed = pages.filter((p) => p.state === 'changed').length; const missed = pages.filter((p) => p.state === 'unread').length; const last = read.map((p) => p.readAt).sort()[0];
  if (!pages.some((p) => p.triedAt)) return `Read from the union's own pages on ${day(U.CHECKED)}.`;
  return [changed ? `${changed === 1 ? 'One page has' : `${changed} pages have`} changed since this was written, so read ${changed === 1 ? 'it' : 'them'} before you rely on this.` : read.length === pages.length ? `All ${pages.length} pages still say the same, checked ${day(last.slice(0, 10))}.` : '', missed ? `${missed === pages.length ? 'None of the pages' : many(missed, 'page')} ${missed === pages.length ? 'could be opened. This was' : 'couldn\'t be opened, so what\'s here from there was'} last read on ${day(U.CHECKED)}.` : ''].filter(Boolean).join(' ');
}
