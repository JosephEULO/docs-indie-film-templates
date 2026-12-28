// Casting (module 'casting'), shared by the server, the app and the preview: who the film needs, the pages each person reads (their
// sides), the notice that goes out, who's auditioning, and who gets the part. The roles come from the script and the character bible,
// which stay where they are. The app writes a first draft of the notice from what the film already says, and posts nothing by itself.
import { titled } from './twoBudgets.js';
import { isOmitted } from './shootPlan.js';
import { mergeFields, same } from './storyPlan.js';

export const TYPES = ['Lead', 'Supporting', 'Under-five', 'Background'];
export const UNIONS = [['', 'Not asked'], ['no', 'Not in it'], ['yes', 'SAG-AFTRA']];
/** How someone reads for a part. '' is not settled yet. */
export const WAYS = [['', 'Not set'], ['tape', 'Self-tape'], ['live', 'Live online'], ['person', 'In person']];
export const SAYS = [['yes', 'Yes'], ['maybe', 'Maybe'], ['no', 'No']];
export const LIMITS = { roles: 120, tries: 600, marks: 3000, posted: 60, name: 120, about: 1200, note: 1200, notice: 8000, line: 300, link: 500, scenes: 40 };
export const EMPTY = { roles: [], tries: [], marks: [], posted: [], notice: '', place: '', pay: '', reply: '', until: '' };
export const FIELDS = Object.keys(EMPTY);
export const NAMES = { roles: 'roles', tries: 'auditions', marks: 'what people thought', posted: 'where it\'s posted', notice: 'the notice', place: 'where it shoots', pay: 'what it pays', reply: 'where to send a tape', until: 'the last day to answer' };

let made = 0; export const newId = (k = 'c') => `${k}${Date.now().toString(36)}${(made += 1).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const line = (v, max) => String(v ?? '').replace(/\s+/g, ' ').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);
const words = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').slice(0, max);
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ? v : '');
const one = (v, list) => (list.some(([k]) => k === v) ? v : '');
/** Only a web address opens. "drive.google.com/x" is one with the front missing. */
export function linkOf(v) { const t = line(v, LIMITS.link); if (!t) return ''; const u = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`; try { const x = new URL(u); return ['http:', 'https:'].includes(x.protocol) && x.hostname.includes('.') ? x.href : ''; } catch { return ''; } }
const idOf = (v, ids, k) => { let id = line(v, 80).replace(/[^\w|-]/g, '') || newId(k); while (ids.has(id)) id = `${id}x`; ids.add(id); return id; };
const list = (v, max, what) => { if (!Array.isArray(v)) throw new Error('That isn\'t a casting sheet.'); if (v.length > max) throw new Error(`Casting can hold ${max} ${what}.`); return v.filter((x) => x && typeof x === 'object'); };

/** The parts that were sent, as they're saved. Throws the sentence to show when something can't be. */
export function cleanCasting(b) {
  const out = {};
  if ('roles' in b) { const ids = new Set(); out.roles = list(b.roles, LIMITS.roles, 'roles').map((r) => ({ id: idOf(r.id, ids, 'r'), name: line(r.name, LIMITS.name), type: TYPES.includes(r.type) ? r.type : 'Supporting', about: words(r.about, LIMITS.about), scenes: Array.isArray(r.scenes) ? [...new Set(r.scenes.map((n) => line(n, 20)).filter(Boolean))].slice(0, LIMITS.scenes) : null, who: line(r.who, 80) })); }
  if ('tries' in b) {
    const ids = new Set(); out.tries = list(b.tries, LIMITS.tries, 'people').map((t) => {
      const minor = Boolean(t.minor); const way = one(t.way, WAYS);
      // A phone number for someone under 18 isn't kept at all. The app reaches their parent or guardian.
      return { id: idOf(t.id, ids, 't'), name: line(t.name, LIMITS.name), email: minor ? '' : line(t.email, 200), phone: minor ? '' : line(t.phone, 40), minor, guardian: minor ? line(t.guardian, LIMITS.name) : '', guardianEmail: minor ? line(t.guardianEmail, 200) : '',
        roles: [...new Set((Array.isArray(t.roles) ? t.roles : []).map((x) => line(x, 80)).filter(Boolean))].slice(0, 20), union: one(t.union, UNIONS), way, tape: line(t.tape, LIMITS.link), on: day(t.on), at: Number.isInteger(t.at) && t.at >= 0 && t.at < 1440 ? t.at : null, where: line(t.where, LIMITS.link), record: Boolean(t.record), note: words(t.note, LIMITS.note) };
    });
  }
  if ('marks' in b) { const ids = new Set(); out.marks = list(b.marks, LIMITS.marks, 'opinions').map((m) => ({ id: idOf(m.id, ids, 'm'), say: one(m.say, SAYS), note: words(m.note, LIMITS.note), by: line(m.by, LIMITS.name) })).filter((m) => m.id.includes('|') && (m.say || m.note.trim())); }
  if ('posted' in b) { const ids = new Set(); out.posted = list(b.posted, LIMITS.posted, 'places').map((p) => ({ id: idOf(p.id, ids, 'p'), name: line(p.name, LIMITS.name), link: line(p.link, LIMITS.link), on: day(p.on) })); }
  if ('notice' in b) out.notice = words(b.notice, LIMITS.notice);
  for (const k of ['place', 'pay', 'reply']) if (k in b) out[k] = line(b[k], LIMITS.line);
  if ('until' in b) out.until = day(b.until);
  return out;
}
export const changesIn = (from, to) => Object.fromEntries(FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]]));
export const mergeCasting = (from, mine, theirs) => mergeFields({ fields: FIELDS, byId: ['roles', 'tries', 'marks', 'posted'] }, from, mine, theirs);

// --- the roles, from the script ----------------------------------------------------------------------------------------------------
const key = (s) => String(s ?? '').trim().replace(/\s*\((?:V\.?\s?O\.?|O\.?\s?S\.?|O\.?\s?C\.?|CONT'?D)[^)]*\)/gi, '').replace(/\s+/g, ' ').toLowerCase().replace(/^the (?=.)/, '');
export const sameName = (a, b) => Boolean(key(a)) && key(a) === key(b);
/** The lines each character says in a scene: how many words, and how many times they speak. */
function spoken(body) {
  const by = new Map(); let who = null; let blank = true;
  for (const raw of String(body ?? '').split('\n')) {
    const t = raw.trim(); if (!t) { who = null; blank = true; continue; }
    if (blank && t.length <= 40 && t === t.toUpperCase() && /[A-Z]/.test(t) && !/[.!?:]$/.test(t.replace(/\([^)]*\)$/, '').trim())) { who = key(t); const x = by.get(who) ?? { words: 0, times: 0 }; by.set(who, { ...x, times: x.times + 1 }); } else if (who && !t.startsWith('(')) { const x = by.get(who); by.set(who, { ...x, words: x.words + (t.match(/\S+/g) ?? []).length }); }
    blank = false;
  }
  return by;
}
const namesOf = (s) => [...(s.characters ?? []), ...(s.cast ?? [])];
/** Every scene someone is in, with how much they say in it, in script order. */
export const scenesFor = (name, scenes) => scenes.filter((s) => !isOmitted(s)).map((s) => ({ s, ...(spoken(s.body).get(key(name)) ?? { words: 0, times: 0 }) })).filter((x) => x.times > 0 || namesOf(x.s).some((n) => sameName(n, name)));
/** Lead, supporting or under-five, from how much of the film they're in. It's a first guess for the filmmaker to change. */
export function typeFor(name, scenes) {
  const real = scenes.filter((s) => !isOmitted(s)); const mine = scenesFor(name, real); const times = mine.reduce((n, x) => n + x.times, 0); const most = Math.max(1, ...[...new Set(real.flatMap(namesOf).map(key))].map((k) => scenesFor(k, real).length));
  return mine.length >= Math.max(2, most * 0.7) ? 'Lead' : times > 5 || mine.length > 1 ? 'Supporting' : times > 0 ? 'Under-five' : 'Supporting';
}
/** The characters in the script and the bible that casting has no role for yet, the busiest first. */
export function offered({ scenes = [], people = [] }, roles = []) {
  const all = new Map(); for (const s of scenes) if (!isOmitted(s)) for (const n of namesOf(s)) if (key(n) && !all.has(key(n))) all.set(key(n), titled(String(n).trim()));
  for (const p of people) if (key(p.name) && !all.has(key(p.name))) all.set(key(p.name), p.name.trim());
  return [...all].filter(([k]) => !roles.some((r) => key(r.name) === k)).map(([k, name]) => { const p = people.find((x) => key(x.name) === k); return { name, type: scenes.length ? typeFor(name, scenes) : 'Supporting', about: aboutOf(p), n: scenesFor(name, scenes).length }; }).sort((a, b) => b.n - a.n);
}
/** What a notice can say about a character without giving the story away: who they are and what they want, not how it ends. */
export function aboutOf(p) { if (!p) return ''; const full = (t) => { const x = String(t ?? '').trim(); return x && !/[.!?]$/.test(x) ? `${x}.` : x; }; return [full(p.about), p.want?.trim() && `Wants ${p.want.trim().replace(/^(?:wants|to want)\s+/i, '').replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase()).replace(/[.!?]*$/, '')}.`].filter(Boolean).join(' ').slice(0, LIMITS.about); }
export const newRole = (more = {}) => ({ id: newId('r'), name: '', type: 'Supporting', about: '', scenes: null, who: '', ...more });
export const newTry = (more = {}) => ({ id: newId('t'), name: '', email: '', phone: '', minor: false, guardian: '', guardianEmail: '', roles: [], union: '', way: '', tape: '', on: '', at: null, where: '', record: false, note: '', ...more });

// --- sides -------------------------------------------------------------------------------------------------------------------------
const PAGES = 32;   // about four pages, in eighths: enough to see someone, short enough to learn
/** The scenes picked for them to read: where they say the most, in script order. Someone with no lines reads nothing. */
export function suggestSides(name, scenes) {
  const best = scenesFor(name, scenes).filter((x) => x.words > 0).sort((a, b) => b.words - a.words); const out = []; let n = 0;
  for (const x of best) { if (out.length >= 3) break; const e = x.s.eighths || 1; if (out.length && n + e > PAGES) continue; out.push(x.s.number); n += e; }
  return scenes.filter((s) => out.includes(s.number)).map((s) => s.number);
}
/** A role's sides: the scenes someone picked, or the suggested ones until they do. Scenes that left the script are left out. */
export const sidesOf = (role, scenes) => { const at = role.scenes ?? suggestSides(role.name, scenes); return scenes.filter((s) => at.includes(s.number)); };
export const eighthsOf = (list) => list.reduce((n, s) => n + (s.eighths || 0), 0);

// --- the people --------------------------------------------------------------------------------------------------------------------
const at = (id, more) => (x) => (x.id === id ? { ...x, ...more } : x);
export const setRole = (now, id, more) => ({ roles: now.roles.map(at(id, more)) });
export const setTry = (now, id, more) => ({ tries: now.tries.map(at(id, more)) });
export const dropRole = (now, id) => ({ roles: now.roles.filter((r) => r.id !== id), tries: now.tries.map((t) => (t.roles.includes(id) ? { ...t, roles: t.roles.filter((r) => r !== id) } : t)) });
export const dropTry = (now, id) => ({ tries: now.tries.filter((t) => t.id !== id), marks: now.marks.filter((m) => !m.id.startsWith(`${id}|`)), roles: now.roles.map((r) => (r.who === id ? { ...r, who: '' } : r)) });
/** Everyone who didn't get a part, taken off with what was said about them. */
export const clearOthers = (now) => { const kept = new Set(now.roles.map((r) => r.who).filter(Boolean)); return { tries: now.tries.filter((t) => kept.has(t.id)), marks: now.marks.filter((m) => kept.has(m.id.split('|')[0])) }; };
export const others = (now) => { const kept = new Set(now.roles.map((r) => r.who)); return now.tries.filter((t) => !kept.has(t.id)); };
export const marksFor = (now, id) => now.marks.filter((m) => m.id.startsWith(`${id}|`));
/** `me` is { id, name }. An empty answer with no note takes the mark away. */
export function setMark(now, tryId, me, more) { const id = `${tryId}|${me.id}`; const was = now.marks.find((m) => m.id === id) ?? { id, say: '', note: '', by: me.name }; const next = { ...was, ...more, by: me.name }; const rest = now.marks.filter((m) => m.id !== id); return { marks: next.say || next.note.trim() ? [...rest, next] : rest }; }
export const scoreOf = (marks) => marks.reduce((n, m) => n + ({ yes: 2, maybe: 1, no: -1 }[m.say] ?? 0), 0);
/** Everyone reading for a role: whoever has it first, then the ones people liked most. */
export const readersOf = (now, role) => now.tries.filter((t) => t.roles.includes(role.id)).sort((a, b) => (b.id === role.who) - (a.id === role.who) || scoreOf(marksFor(now, b.id)) - scoreOf(marksFor(now, a.id)));
export const whoHas = (now, role) => now.tries.find((t) => t.id === role.who) ?? null;
/** Where someone's audition stands: what's done, or what it waits for. */
export function stateOf(now, t, today) {
  if (now.roles.some((r) => r.who === t.id)) return 'chosen'; if (marksFor(now, t.id).some((m) => m.say)) return 'seen'; if (linkOf(t.tape)) return 'watch';
  if (['live', 'person'].includes(t.way) && t.on) return t.on < today ? 'after' : 'booked'; return 'ask';
}
export const STATES = { chosen: 'Has the part', seen: 'Reviewed', watch: 'Tape to watch', after: 'Read already, say what you thought', booked: 'Booked', ask: 'Waiting for a tape or a time' };
/** The people who can act on a card, soonest first: tapes to watch, then who's booked, by day and time. */
const ORDER = ['watch', 'after', 'booked', 'ask', 'seen', 'chosen'];
export const inOrder = (now, tries, today) => tries.map((t) => ({ t, state: stateOf(now, t, today) })).sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || (a.state === 'booked' ? `${a.t.on}${String(a.t.at ?? 1440).padStart(4, '0')}`.localeCompare(`${b.t.on}${String(b.t.at ?? 1440).padStart(4, '0')}`) : a.state === 'seen' ? scoreOf(marksFor(now, b.t.id)) - scoreOf(marksFor(now, a.t.id)) : 0));
/** What has to be there before someone can go on the cast list, in words, or ''. */
export const missingFor = (t) => (!t.name ? 'their name' : t.minor ? 'an email that\'s theirs, typed in Cast & Crew' : !/^\S+@\S+\.\S+$/.test(t.email) ? 'their email' : '');

// --- the notice --------------------------------------------------------------------------------------------------------------------
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const long = (d) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8))}, ${d.slice(0, 4)}`;
export const whenLine = ({ start = '', end = '' }) => (!start ? '' : !end || end === start ? long(start) : start.slice(0, 7) === end.slice(0, 7) ? `${MONTHS[Number(start.slice(5, 7)) - 1]} ${Number(start.slice(8))} to ${Number(end.slice(8))}, ${end.slice(0, 4)}` : `${start.slice(0, 4) === end.slice(0, 4) ? long(start).replace(/, \d{4}$/, '') : long(start)} to ${long(end)}`);
/** What's still missing for a notice someone could answer. */
export const lacks = (now, { dates }) => [!dates.start && 'the shoot dates', !now.place && 'where it shoots', !now.pay && 'what it pays', !now.reply && 'where to send a tape', !now.roles.length && 'the roles'].filter(Boolean);
/** A first draft, from what the film already says. A blank it can't fill stays a blank in brackets, so nobody posts a guess. */
export function draftNotice(now, { title, type = '', logline = '', dates = {}, studio = '', union = '' }) {
  const open = now.roles.filter((r) => !r.who); const kind = type ? `${type.toLowerCase()} film`.replace(/^(series|documentary|music video|feature|web series) film$/, (_, k) => (k === 'feature' ? 'feature film' : k)) : 'film';
  const roles = open.map((r) => `${r.name || 'Role'} (${r.type.toLowerCase()})${r.about.trim() ? `\n${r.about.trim()}` : ''}`);
  return [`Casting call: ${title}`, `${/^[aeiou]/i.test(kind) ? 'An' : 'A'} ${kind}${studio ? ` from ${studio}` : ''}, made with the indie film collective.${logline.trim() ? `\n${logline.trim()}` : ''}`,
    [`Shoots: ${whenLine(dates) || '[shoot dates]'}`, `Where: ${now.place || '[city or neighborhood]'}`, `Pay: ${now.pay || '[what it pays, or that it doesn\'t]'}`, ...(union ? [`Union: ${union}`] : [])].join('\n'),
    `Roles\n\n${roles.join('\n\n') || '[roles]'}`,
    `To audition: send your name, the role and a self-tape to ${now.reply || '[email or link]'}${now.until ? ` by ${long(now.until)}` : ''}. We'll send you the pages to read. Live auditions happen by video call.`,
    'If the actor is under 18, their parent or guardian writes to us.', 'Everyone cast signs the indie film collective\'s Actor\'s Bill of Rights Agreement before the shoot.'].join('\n\n');
}
export const noticeOf = (now, film) => (now.notice.trim() ? now.notice : draftNotice(now, film));
/** The brackets nobody has filled in. */
export const blanks = (t) => [...String(t).matchAll(/\[[^\]\n]{2,60}\]/g)].map((m) => m[0]);
/** The first place to post. The pool is for members, and only for people 18 and over. */
export const FIRST_PLACE = 'The indie film collective\'s casting pool';

/** A message to someone about their audition, to send yourself. */
export function askText(t, { title, roles, dates = {}, time = '' }) {
  const hi = `Hi ${(t.minor ? t.guardian : t.name).split(' ')[0] || 'there'},`; const parts = roles.map((r) => r.name).filter(Boolean); const who = t.minor ? `${t.name.split(' ')[0] || 'your child'} to read` : 'you to read'; const part = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] ?? 'a part'; const link = linkOf(t.where);
  const how = t.way === 'live' ? `It's a live audition by video call${t.on ? ` on ${long(t.on)}${time ? ` at ${time}` : ''}` : ''}.${link ? ` Join here: ${link}` : ''}` : t.way === 'person' ? `It's in person${t.on ? ` on ${long(t.on)}${time ? ` at ${time}` : ''}` : ''}${t.where ? `, at ${t.where}` : ''}.` : 'Please record yourself reading the pages and send back a link to the tape.';
  return [hi, `We'd love ${who} for ${part} in ${title}.${whenLine(dates) ? ` We shoot ${whenLine(dates)}, so please check the dates work.` : ''}`, how, ...(t.way === 'live' ? ['We\'d like to record it so the team can watch it later. Tell us if that\'s all right.'] : []), 'The pages to read are attached.', 'Thank you!'].join('\n\n');
}
