// What each paper in the production binder says, as the same plain blocks the call sheet and the packet are made of (paper.js, cot.js).
// They're drawn as PDFs by pdfPaper.js. Nothing here fetches anything: it's handed what the server answered.
import { STATUSES, STEPS, PAPERS, STATES as US, papersFor, stepStatus } from '../../../web/src/lib/bizSetup.js';
import { STATES } from '../../../web/src/lib/datesBoard.js';
import { addUp } from '../../../web/src/lib/twoBudgets.js';
import { noticeOf, sidesOf, whoHas } from '../../../web/src/lib/casting.js';
import * as R from '../../../web/src/lib/ready.js';
import * as D from '../../../web/src/lib/distribution.js';
import * as O from '../../../web/src/lib/obligations.js';
import * as Out from '../../../web/src/lib/sendOut.js';
import * as Fest from '../../../web/src/lib/festivals.js';
import { kindName } from '../../../web/src/lib/infoPage.js';
import { MARKS, nameOf as takeName } from '../../../web/src/lib/slate.js';
import * as U from '../../../web/src/lib/unionCheck.js';
import { laidOut, spanOf, whoWorks } from '../../../web/src/lib/shootPlan.js';
import { FRAME, fromAbove, hasPlan, lettersOf, planOf } from '../../../web/src/lib/floorPlan.js';
import { clockOf, lengthOf as cutLength, seeShot, WAYS } from '../../../web/src/lib/previs.js';
import { homeOf } from '../../../web/src/lib/storyBoard.js';
import { isLink, looksOfRef, picsOf, withLooks } from '../../../web/src/lib/visionBook.js';
import * as K from '../../../web/src/lib/marketing.js';
import * as E from '../../../web/src/lib/postPlan.js';
import { checkWord, copyWord, lengthWord, sizeWord } from './footage.js';
import { songWord, STATE } from './post.js';
import { needLine, paperWord, placeLine, sceneWord, spotWord, thingLine, whenOf } from './ready.js';
import { answerLine, mathOf } from './budgets.js';
import { many } from './calls.js';
import { doing, memoLines, owedLine, signedLine } from './cast.js';
import { titleOf, waitsOf, isDone } from './datesBoard.js';
import { cash, CARD_STATE, dayLine, EXPENSE_STATE, hrs, kitLine, paidWith, rateDates, rateLine, rateState } from './money.js';
import { CATS, draftLine, grouped, needsOf, pagesOf, setupName } from './scenes.js';
import { day, span } from './schedule.js';
import { dateOf, lengthOf } from './shoot.js';
import { sceneName, viewOf } from './previs.js';
import { nameOf } from './story.js';

/** The top of every paper: whose it is, what it is, and the day it was made. */
export const top = (c, foot, facts = []) => ({ id: 'top', kind: 'head', left: { label: 'Production', lines: [[c.studio.name, '']] }, mid: { title: c.project.title, foot }, right: { label: `Made ${day(c.today)}`, facts: facts.filter(([, v]) => v) } });
const text = (title, t) => (String(t ?? '').trim() ? { kind: 'text', title, text: String(t).trim() } : null);
const facts = (title, rows) => (rows.length ? { kind: 'table', title, head: ['', ''], widths: [150, 0], bold: 0, rows: rows.map(([k, v]) => ({ cells: [k, String(v)] })) } : null);
const only = (list) => list.filter(Boolean);
/** Phone numbers and addresses of anyone under 18 stay out of the binder, whoever takes it. */
const reach = (p) => (p.isMinor ? ['Under 18. Reach their guardian in the app.', ''] : [p.email, p.phone]);

export const ideaPaper = (c, item) => only([top(c, item.kind === 'script' ? 'The script it started from' : 'The idea it started from', [['Written', day(item.createdAt)]]), text(nameOf(item), item.body), item.kind === 'script' && facts('The file', [['Name', item.filename], ['Scenes', item.sceneCount], ['Pages', item.pageCount]].filter(([, v]) => v)),
  item.scenes?.length > 0 && { kind: 'table', title: 'Its scenes', head: ['Scene', 'Heading', 'Characters'], widths: [52, 0, 0], rows: item.scenes.map((s) => ({ cells: [String(s.number ?? ''), s.heading, (s.characters ?? []).join(', ')] })) }]);

export function planPaper(c, plan, boardOn) {
  const story = (b) => plan.stories.find((s) => s.id === homeOf(plan, b))?.name ?? ''; const beats = plan.beats.filter((b) => !b.parked); const parked = plan.beats.filter((b) => b.parked); const says = (b) => b.text.trim() || (b.hint ? `(${b.hint}, not written yet)` : 'Not written yet');
  const people = (b) => (b.who ?? []).map((id) => plan.people.find((p) => p.id === id)?.name).filter(Boolean).join(', '); const what = [plan.type, plan.genres.join(', '), plan.minutes && many(plan.minutes, 'minute'), plan.episodes && many(plan.episodes, 'episode')].filter(Boolean).join(', ');
  const more = boardOn && beats.some((b) => story(b) || people(b));
  return only([top(c, 'Logline, premise and beats'), text('What it is', what), text('Logline', plan.logline), text('Other loglines tried', plan.tries.join('\n')), text('The version being told', plan.angle), text('Premise', plan.premise),
    beats.length > 0 && { kind: 'table', title: 'Beats', head: ['#', 'What happens', ...(more ? ['Story', 'Who\'s in it'] : [])], widths: [28, 0, ...(more ? [104, 118] : [])], rows: beats.map((b, i) => ({ cells: [String(i + 1), says(b), ...(more ? [story(b), people(b)] : [])] })) },
    parked.length > 0 && text('Kept to one side', parked.map(says).join('\n'))]);
}
/** The order things happen in is only worth a paper when it isn't the order they're seen in. */
export function timelinePaper(c, plan) {
  if (!plan.happens.length) return null; const num = new Map(plan.beats.filter((b) => !b.parked).map((b, i) => [b.id, i + 1])); const rows = plan.happens.map((id) => plan.beats.find((b) => b.id === id && !b.parked)).filter(Boolean);
  return rows.length ? [top(c, 'The story in the order it happened'), { kind: 'table', title: 'What happened, first to last', head: ['', 'What happens', 'Seen as beat'], widths: [28, 0, 92], rows: rows.map((b, i) => ({ cells: [String(i + 1), b.text || b.hint, String(num.get(b.id) ?? '')] })) }] : null;
}
const PAGE = [['about', 'Who they are'], ['flaw', 'What holds them back'], ['strength', 'What they\'re good at'], ['want', 'What they want'], ['catch', 'The catch'], ['start', 'Where they start'], ['turns', 'What turns them'], ['end', 'Where they end']];
export const charactersPaper = (c, plan) => [top(c, 'Character bible'), ...plan.people.map((p) => { const rows = [...PAGE.map(([k, l]) => [l, p[k]?.trim()]), ['Traits', p.traits.map((t) => t.text).filter(Boolean).join('\n')]].filter(([, v]) => v); return facts(p.name || 'No name yet', rows.length ? rows : [['', 'Nothing written yet.']]); })];

/** `pics` is every picture that could be read: id to { bytes, w, h }. */
export function visionPaper(c, book, scenes, pics) {
  const show = (refs) => ({ kind: 'pictures', items: refs.map((r) => ({ id: r.id, note: [r.note.trim(), r.from].filter(Boolean).join('\n'), w: r.w, h: r.h, ...pics.get(r.id) })) }); const links = book.refs.filter(isLink); const loose = book.refs.filter((r) => !isLink(r) && !looksOfRef(book, r.id).length);
  return only([top(c, 'Director\'s vision book'), text('What it should feel like', book.feel), text('Director\'s statement', book.statement),
    ...book.looks.flatMap((l, i) => { const mine = picsOf(book, l); const words = [l.feel, l.light && `Light: ${l.light}`, l.camera && `Camera: ${l.camera}`].filter(Boolean).join('\n'); return [{ kind: 'text', title: l.name || `Look ${i + 1}`, text: words || 'A look with no words yet.' }, l.colors.length > 0 && { kind: 'swatches', colors: l.colors }, mine.length > 0 && show(mine)]; }),
    loose.length > 0 && { ...show(loose), title: 'More references' }, links.length > 0 && { kind: 'list', title: 'Links', rows: links.map((r) => ({ name: r.url, note: '', lines: r.note ? [r.note] : [] })) },
    scenes?.length > 0 && { kind: 'table', title: 'A look for every scene', head: ['Scene', 'Heading', 'Look'], widths: [52, 0, 0], rows: withLooks(book, scenes).map((s) => ({ cells: [String(s.number), s.heading, s.look ? s.look.name || `Look ${book.looks.indexOf(s.look) + 1}` : ''] })) }]);
}

/** One person's deal as it was agreed, who signed and when, with the approved agreement beside it, word for word, as its own file. */
export function dealPaper(c, p, signatures, doc, rate, file) {
  const signed = signatures.map((s) => [...signedLine(s), s.method === 'docusign' ? 'in DocuSign' : 'in the app']);
  return only([top(c, 'Deal memo and signatures', [['Status', p.status]]), facts(p.profile?.legalName || p.name, [['Their part', [doing(p), p.roleType, p.department !== 'Cast' && p.department].filter(Boolean).join(', ')], ['Union', p.unionStatus], p.isMinor && ['Under 18', p.guardianName ? `Guardian: ${p.guardianName}` : 'No guardian named yet']].filter((x) => x && x[1])),
    facts('The deal', memoLines(p)) ?? text('The deal', 'Not filled in yet.'),
    rate && facts('Rate, attached to the deal memo', [['Rate', rateLine(rate)], ['Kit', kitLine(rate)], ['Dates', rateDates(rate)], ['Note', rate.note], ['State', rateState({ rate, linked: p.linked })[0]]].filter(([, v]) => v)),
    signed.length ? { kind: 'table', title: 'Signatures', head: ['', 'Name and date', 'How'], widths: [100, 0, 100], bold: 0, rows: signed.map((cells) => ({ cells })) } : text('Signatures', 'Nobody has signed yet.'),
    { kind: 'text', title: 'The agreement', text: `${doc.title}. ${file ? `The approved wording is in this folder as ${file}, exactly as it was approved.` : 'The approved wording couldn\'t be copied into this binder.'}\nIts fingerprint (SHA-256): ${doc.sha256}` }]);
}
export function businessPaper(c, s) {
  return only([top(c, 'Production business setup'), facts('The company', [['Name', s.companyName], ['State', US[s.state]]].filter(([, v]) => v)), { kind: 'list', title: 'Steps', rows: STEPS.map((step) => { const at = s.steps?.[step.id]; return { name: step.title, note: at?.date ? day(at.date) : '', state: STATUSES[stepStatus(s, step.id)], lines: papersFor(s, step).map((k) => `${s.papers?.[k] ? 'On hand' : 'Missing'}: ${PAPERS[k]}`) }; }), foot: 'The app never holds the numbers on these papers. Keep the papers themselves somewhere safe.' }]);
}
export function breakdownPaper(c, script, scenes) {
  const all = CATS.map(([id, label]) => [label, [...new Set(scenes.flatMap((s) => s.items.filter((i) => i.category === id).map((i) => i.label)))]]).filter(([, l]) => l.length);
  return only([top(c, 'Script breakdown', [['Draft', script?.filename], ['Length', draftLine(script, scenes)]]), facts('Everything the script needs', all.map(([l, items]) => [l, items.join(', ')])),
    ...scenes.map((s) => ({ kind: 'text', title: `${s.number}. ${s.heading}  (${pagesOf(s.eighths)} ${s.eighths > 8 ? 'pages' : 'page'})`, text: [s.summary, ...needsOf(s).map((g) => `${g.label}: ${g.items.map((i) => i.label).join(', ')}`)].filter(Boolean).join('\n') || 'Nothing tagged yet.' }))]);
}
export function schedulePaper(c, plan, scenes) {
  const { days, loose } = laidOut(plan.days, scenes); const on = days.filter((d) => d.list.length); const dates = spanOf(on); const rows = (list) => list.map((s) => ({ cells: [s.number, s.heading, s.cast.join(', '), pagesOf(s.eighths)] })); const table = { kind: 'table', head: ['Scene', 'Where', 'Cast', 'Pages'], widths: [52, 0, 170, 48], bold: 0 };
  return only([top(c, 'Shooting schedule', [['Shoot days', String(on.length)], ['Dates', dates && span(dates.start, dates.end)]]), ...on.map((d) => ({ ...table, title: `Day ${d.n}, ${d.date ? dateOf(d.date) : 'no date yet'}  (${lengthOf(d.eighths)})`, rows: rows(d.list), foot: d.note })), loose.length > 0 && { ...table, title: 'Not on the schedule', rows: rows(loose) }]);
}
/** Who works on which day. Sixteen days to a table, so a long shoot still fits the page. */
export function whoPaper(c, plan, scenes) {
  const on = laidOut(plan.days, scenes).days.filter((d) => d.list.length); const who = whoWorks(on); const parts = []; for (let i = 0; i < on.length; i += 16) parts.push([i, on.slice(i, i + 16)]);
  return only([top(c, 'Who works when'), ...parts.map(([i, list]) => ({ kind: 'table', title: parts.length > 1 ? `Days ${list[0].n} to ${list.at(-1).n}` : 'By shoot day', head: ['Character', ...list.map((d) => String(d.n))], widths: [0, ...list.map(() => 25)], bold: 0, rows: who.map((r) => ({ cells: [r.name, ...r.cells.slice(i, i + 16)] })) })), facts('The days', on.map((d) => [`Day ${d.n}`, d.date ? dateOf(d.date) : 'No date yet'])), { kind: 'text', text: 'S is someone\'s first day, W is a day they work, H is a day on hold between two of their days, and F is their last day.' }]);
}
export function shotsPaper(c, setups, sheets) {
  const days = [...sheets.map((d) => [d.id, `Day ${d.day_number}${d.shoot_date ? `, ${day(d.shoot_date)}` : ''}`]), [null, sheets.length ? 'Not on a day yet' : '']];
  return [top(c, 'Shot list, by camera setup', [['Setups', String(setups.length)], ['Shots', String(setups.reduce((n, s) => n + s.shots.length, 0))]]), ...days.flatMap(([id, name]) => setups.filter((s) => (s.day_id ?? null) === id).map((s) => ({
    kind: 'table', title: `${name ? `${name}. ` : ''}Setup ${s.letter}: ${setupName(s)}`, head: ['Shot', 'Size', 'What we see', 'Lens', 'Cameras', 'Done'], widths: [56, 56, 0, 56, 62, 42], bold: 0, none: 'No shots yet.', foot: [s.rig, s.est_minutes && many(s.est_minutes, 'minute')].filter(Boolean).join(', '),
    rows: grouped(s.shots).flatMap((g) => [{ cells: ['', '', g.label, '', '', ''], tone: 'group' }, ...g.shots.map((x) => ({ cells: [x.code, x.size, [x.description, x.movement].filter(Boolean).join('. '), x.lens, x.cameras.join(', '), x.done ? 'Yes' : ''] }))]) })))];
}
/** Every scene that has a plan, from above, with what each camera on it is for. */
export function floorsPaper(c, d) {
  const letters = lettersOf(d.plan.cams, d.setups); const list = d.scenes.filter((s) => hasPlan(d.plan, s.number));
  return list.length ? [top(c, 'Floor plans', [['Scenes drawn', `${list.length} of ${d.scenes.length}`]]), ...list.map((s) => {
    const p = planOf(d.plan, s.number); const box = [-2, -2, p.room.w + 4, p.room.d + 4]; const k = Math.min(528 / box[2], 400 / box[3]); const cams = p.cams.map((o) => { const z = d.setups.find((y) => y.id === o.setup); return z && `${letters.get(o.id)}: ${[z.description, z.rig, o.high !== 5 && `${o.high} feet up`].filter(Boolean).join(', ') || 'no notes yet'}`; });
    return { kind: 'drawings', title: sceneName(s), across: 1, tall: 400, items: [{ box, line: 0.1, shapes: fromAbove(p, { paper: true, letters, u: Math.max(1, 9 / k) }), name: `${p.room.w} by ${p.room.d} feet`, note: only(cams).join('\n') }] };
  })] : null;
}
/** The cut, frame by frame. `pics` is every picture that could be read: shot id to { id, bytes, w, h }. */
export function boardsPaper(c, d, pics) {
  const v = viewOf(d.boards, d); const list = v.list.filter((b) => b.entries.length); const way = d.previsOn && WAYS.find(([w]) => w === d.boards.way)?.[1];
  return list.length ? [top(c, 'Storyboard', [['Frames', String(list.reduce((n, b) => n + b.entries.length, 0))], ['Runs about', clockOf(cutLength(v.list))], ['Made as', way]]), ...list.map((b) => ({
    kind: 'drawings', title: `${sceneName(b)}  (about ${clockOf(b.secs)})`, across: 3, items: b.entries.map((e) => { const picture = pics.get(e.shot); return { box: [0, 0, FRAME.w, FRAME.h], picture, shapes: picture ? [] : seeShot(d.floors, e.h, { order: v.order(b.number), night: v.night(b.number), scene: b })?.shapes ?? [], lines: d.drawn[e.shot]?.lines,
      name: `${e.h.code}   ${[e.h.size, e.h.lens].filter(Boolean).join(', ')}`, note: [e.say || e.h.description, [e.h.movement, `${e.secs} seconds`, d.previsOn && d.boards.way === 'mix' && (e.h.ai ? 'AI' : 'live')].filter(Boolean).join(', ')].filter(Boolean).join('\n') }; }) }))] : null;
}
export function peoplePaper(c, people) {
  const table = (title, list) => list.length > 0 && { kind: 'table', title, head: ['Name', title === 'Cast' ? 'Character' : 'Job', 'Email', 'Phone', 'Status'], widths: [0, 0, 176, 92, 96], bold: 0, rows: list.map((p) => ({ cells: [p.name, doing(p), ...reach(p), p.status] })) };
  return only([top(c, 'Cast and crew list', [['Cast', String(people.filter((p) => p.kind === 'actor').length)], ['Crew', String(people.filter((p) => p.kind !== 'actor').length)]]), table('Cast', people.filter((p) => p.kind === 'actor')), table('Crew', people.filter((p) => p.kind !== 'actor')), { kind: 'text', text: 'Personal details. Share this page only with people who need it. Contact details for anyone under 18 are left out.' }]);
}
/** The roles and who has each one. Everyone else who auditioned, and what was said about anybody, stays out of the binder. */
export const rolesPaper = (c, { casting: now, scenes }) => [top(c, 'Roles', [['Cast', `${now.roles.filter((r) => whoHas(now, r)).length} of ${now.roles.length}`]]), { kind: 'table', title: '', head: ['Role', 'Size', 'Played by', 'Pages read at the audition'], widths: [0, 82, 0, 0], bold: 0, rows: now.roles.map((r) => ({ cells: [r.name || 'No name yet', r.type, whoHas(now, r)?.name ?? 'Not cast yet', sidesOf(r, scenes).map((s) => `Scene ${s.number}`).join(', ')] })) }];
const sheet = (c, title, count, head, widths, rows) => [top(c, title, [count]), { kind: 'table', title: '', head, widths, bold: 0, rows: rows.map((cells) => ({ cells })) }];
/** The information page's own two lists. The people on it are in the cast and crew list. */
export const infoPaper = (c, { places, vendors }) => only([top(c, 'Places and vendors', [['Places', String(places.length)], ['Vendors', String(vendors.length)]]), places.length > 0 && { kind: 'table', title: 'Places', head: ['Where', 'For', 'Contact', 'Good to know'], widths: [0, 82, 0, 0], bold: 0, rows: places.map((p) => ({ cells: [[p.name || 'No name yet', p.address].filter(Boolean).join('\n'), kindName(p.kind), [p.contact, p.phone].filter(Boolean).join('\n'), p.note] })) },
  vendors.length > 0 && { kind: 'table', title: 'Vendors', head: ['Who', 'What', 'Contact', 'When'], widths: [0, 0, 0, 0], bold: 0, rows: vendors.map((v) => ({ cells: [[v.name || 'No name yet', v.note].filter(Boolean).join('\n'), v.what, [v.contact, v.phone, v.email, v.link].filter(Boolean).join('\n'), v.when] })) }]);
/** Every take that was slated, a day at a time, the way a script supervisor's list reads. */
export function takesPaper(c, takes, days) {
  const known = new Map(days.map((d) => [d.id, `Day ${d.day}${d.date ? `, ${day(d.date)}` : ''}`])); const by = new Map(); for (const t of takes) { const k = known.has(t.day) ? t.day : ''; by.set(k, [...(by.get(k) ?? []), t]); }
  return [top(c, 'Takes', [['Takes', String(takes.length)], ['Good', String(takes.filter((t) => t.mark === 'good').length)]]), ...[...by].map(([k, list]) => ({ kind: 'table', title: known.get(k) ?? 'Not on a day', head: ['Shot', 'Take', 'Cameras', 'Sound', 'In it', 'Note', ''], widths: [52, 36, 74, 50, 0, 0, 66], bold: 0, rows: list.map((t) => ({ cells: [takeName(t), String(t.take), Object.values(t.rolls).join(' '), t.sound, t.who.join(', '), t.note, MARKS.find(([m]) => m === t.mark)?.[1] ?? ''] })) }))];
}
export const placesPaper = (c, all) => { const list = R.placesOf(all.ready, all); return sheet(c, 'Places', ['Locked', `${list.filter((p) => p.id && p.locked).length} of ${list.filter((p) => p.id).length}`], ['In the script', 'Where', 'Contact', ''], [0, 0, 0, 70], list.flatMap((p) => (p.spots.length ? (p.locked ? [p.locked] : p.spots) : [null]).map((s) => [[p.id ? p.name : '', placeLine(p)].filter(Boolean).join('\n'), s ? [s.name || 'No name yet', s.address].filter(Boolean).join('\n') : 'Not found yet', s ? [s.contact, s.phone].filter(Boolean).join('\n') : '', s ? spotWord(s)[0] : '']))); };
export const thingsPaper = (c, all) => { const list = R.thingsOf(all.ready, all); return sheet(c, 'Props, wardrobe and equipment', ['In hand', `${list.filter((t) => t.a.got).length} of ${list.filter((t) => t.a.source !== 'without').length}`], ['What', 'Needed', 'From', 'In hand'], [0, 0, 0, 60], list.map((t) => [t.name || 'No name yet', needLine(t), t.settled ? thingLine(t) : 'Not settled yet', t.a.got ? 'Yes' : ''])); };
export const papersPaper = (c, all) => { const list = R.papersOf(all.ready, all); return sheet(c, 'Paperwork', ['Done', `${list.filter((p) => p.state === 'done').length} of ${list.filter((p) => p.state !== 'none').length}`], ['Paper', 'With', 'Good until', ''], [0, 0, 90, 80], list.map((p) => [p.name, p.cot?.party || p.a.who, p.a.until ? day(p.a.until) : '', p.later && !p.state ? 'Can wait' : paperWord(p)[0]])); };
export const rehearsalsPaper = (c, all) => { const list = R.inOrder(all.ready.rehearsals); return sheet(c, 'Rehearsals', ['Held', `${list.filter((r) => r.done).length} of ${list.length}`], ['When', 'Where', 'Who', 'Scenes'], [100, 0, 0, 90], list.map((r) => [whenOf(r), r.online ? 'Video call' : r.where, r.who.join(', '), sceneWord(r.scenes)])); };
export const noticePaper = (c, { casting: now, film }) => only([top(c, 'Casting notice'), text('', noticeOf(now, film)), now.posted.length > 0 && { kind: 'table', title: 'Where it was posted', head: ['Place', 'When'], widths: [0, 110], bold: 0, rows: now.posted.map((p) => ({ cells: [p.name, p.on ? day(p.on) : ''] })) }]);
/** Nothing when the film doesn't need the union, or nobody has settled which agreement it is. */
export function unionPaper(c, { check: f, people, dates }) {
  const pick = U.needOf(f, people).need === 'yes' && U.chosenFor(f, U.bestFor(f)); if (!pick) return null; const { a } = pick; const done = new Map(f.done.map((x) => [x.id, x]));
  return only([top(c, 'Union agreement', [['Work starts', day(U.firstDay(f, dates))], ['Cleared', U.clearedFor(f, a) ? 'Yes' : 'Not yet']]), facts(a.name, [['For', a.about], ['Limit', a.limit], ['Pay', U.payFor(a, U.firstDay(f, dates))], people.length > 0 && ['Union actors', people.map((p) => p.name).join(', ')], ['The union\'s page', a.url]].filter(Boolean)),
    { kind: 'table', title: 'What it asks for', head: ['Step', 'Done'], widths: [0, 150], rows: U.stepsFor(a).map((x) => { const d = done.get(x.id); return { cells: [x.label, d ? [d.by, d.on && day(d.on)].filter(Boolean).join(', ') || 'Yes' : 'Not yet'], tone: d ? 'wait' : '' }; }) }, { kind: 'text', text: `Figures read from the union's own pages on ${day(U.CHECKED)}. The union decides which agreement the film gets.` }]);
}
const PAGES = { story: 'Story', prep: 'Prep', shoot: 'Shoot', post: 'Post', delivery: 'Delivery' };
const dateRow = (d, today) => ({ cells: [d.due ? day(d.due) : waitsOf(d), titleOf(d), d.whoName ?? '', isDone(d, today) ? 'Done' : STATES[d.state] ?? ''], tone: isDone(d, today) ? 'wait' : '' });
export function datesPaper(c, cards) {
  const by = (id) => cards.filter((d) => d.page === id).sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9'));
  return only([top(c, 'Every date'), ...Object.entries(PAGES).map(([id, label]) => by(id).length > 0 && { kind: 'table', title: label, head: ['Day', 'What', 'Who', ''], widths: [130, 0, 100, 74], rows: by(id).map((d) => dateRow(d, c.today)) })]);
}
export const footagePaper = (c, list, cards) => only([top(c, 'Where the footage is'), { kind: 'table', title: 'Footage and other big files', head: ['What', 'Where it\'s stored', 'Note'], widths: [0, 0, 0], bold: 0, none: 'Nobody has said where the footage is yet. Add it on the binder\'s screen and take the binder again.', rows: list.map((f) => ({ cells: [f.what, f.where, f.note] })) },
  { kind: 'text', text: 'Footage is too big to pack, so it isn\'t in this binder.' }, cards?.some((d) => d.page === 'post') && { kind: 'table', title: 'Post-production dates', head: ['Day', 'What', 'Who', ''], widths: [130, 0, 100, 74], rows: cards.filter((d) => d.page === 'post').sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9')).map((d) => dateRow(d, c.today)) }]);

export const ratesPaper = (c, people) => [top(c, 'Rates'), { kind: 'table', title: 'Agreed with each deal memo', head: ['Name', 'Job', 'Rate', 'Kit', 'Accepted'], widths: [0, 0, 128, 104, 110], bold: 0, none: 'No rates yet.', rows: people.map((p) => ({ cells: [p.name, doing(p), rateLine(p.rate) || 'Not set', kitLine(p.rate), p.rate ? rateState(p)[0] : ''] })) }];
export const timecardsPaper = (c, d) => { const sent = d.cards.filter((x) => x.status !== 'draft'); return [top(c, 'Timecards', [['Hours', hrs(d.totals.workedMin)], d.ratesOn && ['Gross', cash(d.totals.grossCents)]].filter(Boolean)), { kind: 'table', title: 'By day', head: ['Day', 'Name', 'Hours', ...(d.ratesOn ? ['Gross'] : []), 'State'], widths: [88, 110, 0, ...(d.ratesOn ? [80] : []), 92], bold: 1, none: 'No timecards sent in yet.',
  rows: [...sent].sort((a, b) => a.workDate.localeCompare(b.workDate) || a.personName.localeCompare(b.personName)).map((x) => ({ cells: [day(x.workDate), x.personName, dayLine(x), ...(d.ratesOn ? [x.pay ? cash(x.pay.grossCents) : ''] : []), CARD_STATE[x.status]?.[0] ?? ''] })), foot: 'Before taxes, and before payroll works out what\'s owed. The spreadsheet beside this has every figure.' }]; };
export const expensesPaper = (c, d, petty) => only([top(c, 'Expenses', [['Approved', cash(d.totals.approvedCents)], ['Waiting', cash(d.totals.waitingCents)]]), { kind: 'table', title: 'Receipts', head: ['Day', 'From', 'What for', 'Amount', 'State'], widths: [88, 100, 0, 76, 76], bold: 1, none: 'Nothing spent yet.',
  rows: [...d.expenses].sort((a, b) => a.spentOn.localeCompare(b.spentOn)).map((e) => ({ cells: [day(e.spentOn), e.vendor, [e.description, `${e.category}. ${paidWith(e)}. ${e.submitterName}`, e.receiptUrl ? `Receipt: ${e.receiptUrl}` : `No receipt: ${e.noReceiptReason}`].filter(Boolean).join('\n'), cash(e.amountCents), EXPENSE_STATE[e.status]?.[0] ?? ''] })) },
  petty?.length > 0 && { kind: 'table', title: 'Petty cash', head: ['Day', 'Who', 'What', 'Amount'], widths: [88, 0, 0, 84], rows: petty.map((e) => ({ cells: [day(e.onDate), e.holderName, [e.kind === 'issue' ? 'Given out' : 'Put back', e.note].filter(Boolean).join('. '), cash(e.amountCents)] })) }]);
export const budgetPaper = (c, d) => only([top(c, 'Budget report', [['Planned', cash(d.totals.plannedCents)], ['Spent', cash(d.totals.actualCents)], ['Left', cash(d.totals.remainingCents)]]), { kind: 'table', title: 'By category', head: ['', 'Planned', 'Spent', 'Left'], widths: [0, 88, 88, 88], none: 'No budget yet.',
  rows: d.categories.flatMap((g) => [{ cells: [g.category, cash(g.plannedCents), cash(g.actualCents), cash(g.remainingCents)], tone: 'group' }, ...g.lines.map((l) => ({ cells: [l.name, cash(l.plannedCents), cash(l.actualCents), cash(l.remainingCents)] }))]) }, text('Notes', (d.notes ?? []).map((n) => (typeof n === 'string' ? n : n.text ?? '')).join('\n'))]);

/** The budget an investor gets: every line at full price. It says nothing about a B budget, or that there is one. */
export function aPaper(c, now, shoot) {
  const t = addUp(now, shoot); const empty = t.noPrice ? `${many(t.noPrice, 'line')} with no price yet, so the total will go up.` : '';
  return only([top(c, 'Budget', [['Total', cash(t.A)], ['Shoot days', shoot.days]]), { kind: 'table', id: 'sheet', title: 'Top sheet', head: ['', 'Cost'], widths: [0, 96], bold: 0, none: 'Nothing on the budget yet.', rows: [...t.cats.map((k) => ({ cells: [k.cat, cash(k.a)] })), ...(t.over.a ? [{ cells: [`Contingency, ${now.cushion}%`, cash(t.over.a)] }] : []), { cells: ['Total', cash(t.A)], tone: 'group' }], foot: empty },
    ...t.cats.map((k) => ({ kind: 'table', id: k.cat, title: k.cat, head: ['', 'How it\'s worked out', 'Cost'], widths: [0, 0, 96], rows: k.lines.map(({ l, a }) => ({ cells: [l.name || 'A line with no name yet', l.rate === null ? '' : mathOf(l, shoot), l.rate === null ? 'No price yet' : cash(a)] })) }))]);
}
/** The B budget, for the people making it: what each line costs in cash, and what covers the ones that cost nothing. */
export function bPaper(c, now, shoot) {
  const t = addUp(now, shoot);
  return only([top(c, 'B budget', [['Cash needed', cash(t.B)], ['At full price', cash(t.A)], ['You bring', cash(t.gap)]]), { kind: 'table', id: 'sheet', title: 'Top sheet', head: ['', 'Full price', 'Cash'], widths: [0, 88, 88], bold: 0, none: 'Nothing on the budget yet.', rows: [...t.cats.map((k) => ({ cells: [k.cat, cash(k.a), cash(k.b)] })), ...(now.cushion ? [{ cells: [`Cushion, ${now.cushion}%`, cash(t.over.a), cash(t.over.b)] }] : []), { cells: ['Total', cash(t.A), cash(t.B)], tone: 'group' }], foot: t.open ? `${many(t.open, 'line')} not answered yet, counted at full price.` : '' },
    ...t.cats.map((k) => ({ kind: 'table', id: k.cat, title: k.cat, head: ['', 'How it\'s covered', 'Full price', 'Cash'], widths: [0, 0, 88, 88], rows: k.lines.map(({ l, a, b }) => ({ cells: [l.name || 'A line with no name yet', [answerLine(l) || (l.rate === 0 ? '' : 'Not answered yet'), l.note].filter(Boolean).join('\n'), l.rate === null ? 'No price yet' : cash(a), l.rate === null && !b ? (['have', 'without'].includes(l.b) ? cash(0) : '') : cash(b)] })) }))]);
}

export function creditsPaper(c, people) {
  const as = (p) => p.deal?.creditAs || p.profile?.legalName || p.name; const list = (title, l) => l.length > 0 && { kind: 'table', title, head: ['Credit', title === 'Cast' ? 'Character' : 'Job', 'IMDb', 'Credit sent in'], widths: [0, 0, 150, 96], bold: 0, rows: l.map((p) => ({ cells: [as(p), doing(p), p.profile?.imdb ?? '', p.credit?.live ? 'Live' : p.credit?.submitted ? day(p.credit.submitted) : 'Not yet'] })) };
  return only([top(c, 'Credits'), list('Cast', people.filter((p) => p.kind === 'actor')), list('Crew', people.filter((p) => p.kind !== 'actor'))]);
}
export const copiesPaper = (c, people) => [top(c, 'What the cast and crew are owed'), { kind: 'list', title: 'Copies', none: 'Nobody has signed yet.', rows: people.map((p) => ({ name: p.name, note: doing(p), state: p.status, lines: p.delivery.items.map((i) => `${i.label}: ${owedLine(i)}`) })), foot: 'What each person\'s agreement promises them, and where it stands today.' }];

/** The first page anyone opens: what's in each folder, what isn't in here, and why. */
export function startPaper(c, folders, { left = [], shoot, letters = false } = {}) {
  return only([top(c, 'Production binder', [['Shoot', shoot]]), text('What this is', `Everything the app holds for ${c.project.title}, in folders, as it stood on ${day(c.today)}. The papers are PDFs. Spreadsheets and script files open in the apps they belong to. It has pay, personal details and agreements in it, so keep it somewhere private.`),
    ...folders.map((f) => ({ kind: 'table', title: f.name, head: ['', ''], widths: [0, 90], rows: f.files.map((x) => ({ cells: [x.path, x.pages ? many(x.pages, 'page') : ''] })), none: 'Nothing in this one yet.' })),
    left.length > 0 && { kind: 'list', title: 'Not in this binder', rows: left.map((x) => ({ name: x.what, note: '', lines: [x.why] })) },
    letters && text('About some letters', 'A few names or words use letters that these PDFs can\'t show. Those papers have a web page beside them with the same name, and it shows every letter.')]);
}
export const shootLine = (d = {}) => (d.shootStart ? span(d.shootStart, d.shootEnd) : '');

// --- post -----------------------------------------------------------------------------------------------------------------------------------
export const cardsPaper = (c, s) => { const cards = s.cards.filter((k) => !k.gone); const of = (k) => s.clips.filter((q) => q.card === k.id && !q.gone); return sheet(c, 'Cards and copies', ['Cards', String(cards.length)], ['Card', 'Shot', 'On it', 'Copies', ''], [60, 84, 96, 0, 96], cards.map((k) => [k.name, k.on ? day(k.on) : '', `${many(of(k).length, 'clip')}, ${sizeWord(of(k).reduce((n, q) => n + q.bytes, 0))}`, k.drives.map((d) => `${d.name || 'A drive'}${d.away ? ' (kept somewhere else)' : ''}: ${checkWord(d)[0].toLowerCase()}`).join('\n'), copyWord(k)[0]])); };
export const firstCutPaper = (c, s) => only([...sheet(c, 'First cut', ['Runs', lengthWord(s.first.secs)], ['Scene', 'Clip', 'File', 'Who', 'Length'], [44, 0, 0, 0, 70], s.first.cut.map((k) => [k.scene, k.name || k.file, `${k.cardOf.name}, ${k.file}`, k.who.join(', '), lengthWord(k.to - k.from)])), s.first.out.length > 0 && { kind: 'table', title: 'Left out, and why', head: ['Clip', 'File', 'Why'], widths: [0, 0, 0], bold: 0, rows: s.first.out.map((k) => ({ cells: [k.name || k.file, `${k.cardOf.name}, ${k.file}`, k.why] })) }]);
export const cutsPaper = (c, now) => { const cur = E.currentCut(now); const lock = (id, name) => { const m = E.lockOf(now, id); return [name, m ? `Locked ${day(m.on)}` : 'Not locked yet']; }; return only([top(c, 'Cuts, notes and locks'), facts('The locks', [lock('picture', 'Picture lock'), lock('final', 'Final lock')]),
  { kind: 'table', title: 'Cuts', head: ['Cut', 'Made', 'Length', 'What changed'], widths: [120, 84, 60, 0], bold: 0, rows: now.cuts.map((k) => ({ cells: [`${E.cutName(now, k)}${k.id === cur?.id ? ' (current)' : ''}`, k.on ? day(k.on) : '', E.clockOf(k.secs), k.note] })) },
  now.notes.length > 0 && { kind: 'table', title: 'Notes', head: ['Cut', 'At', 'Note', 'From', ''], widths: [100, 44, 0, 90, 50], rows: now.cuts.flatMap((k) => E.notesOn(now, k.id).map((n) => ({ cells: [E.cutName(now, k), E.clockOf(n.at), n.text, n.by, n.done ? 'Done' : 'Open'] }))) }]); };
export const effectsPaper = (c, now) => only([top(c, 'Effects and titles'), now.shots.length > 0 && { kind: 'table', title: 'Shots', head: ['Scene', 'What it needs', 'Who', ''], widths: [44, 0, 110, 90], rows: now.shots.map((s) => ({ cells: [s.scene, [s.what, s.note].filter(Boolean).join('\n'), s.who, STATE[s.state][0]] })) }, { kind: 'table', title: 'Titles', head: ['Title', 'The words', ''], widths: [110, 0, 90], bold: 0, rows: E.titlesOf(now).map((t) => ({ cells: [t.what || t.name, t.words, STATE[t.state][0]] })) }]);
export const soundPaper = (c, now, all) => only([top(c, 'Sound and music'), { kind: 'table', title: 'What\'s left', head: ['Job', 'Who', ''], widths: [0, 110, 90], bold: 0, rows: E.jobsIn(now, 'sound').map((j) => ({ cells: [j.name, j.who, STATE[j.state][0]] })) }, now.lines.length > 0 && { kind: 'table', title: 'Lines to record again', head: ['Scene', 'Who', 'The line', 'Why', ''], widths: [44, 90, 0, 100, 50], rows: now.lines.map((l) => ({ cells: [l.scene, l.who, l.words, l.why, l.done ? 'Done' : ''] })) },
  now.music.length > 0 && { kind: 'table', title: 'Music', head: ['Title', 'Who made it', 'Scene', 'Rights'], widths: [0, 0, 50, 130], bold: 0, rows: E.songsOf(now, all).map((m) => ({ cells: [m.title, m.from, m.scene, songWord(m)[0]] })) }]);

/** The marketing kit: every word of it, the facts, the credits, and who took each picture. */
export function kitPaper(c, { kit: now, from, people }) {
  const get = (k) => K.said(now, from, k); const credits = K.creditsOf(now, people); const own = K.WORDS.filter((w) => String(get(w.id)).trim()); const pics = now.pics.filter((p) => p.caption || p.by); if (!own.length && !now.pics.length && !now.trailer && !now.credits.length) return null;
  return only([top(c, 'Marketing kit'), facts('The film', [['Year', now.year], ['Length', K.lengthWord(get('minutes'))], ['Genres', get('genres').join(', ')], ['Country', now.country], ['Language', now.language], ['Trailer', now.trailer], ['Contact', now.contact], ...now.links.map((l) => [l.name || 'Link', l.link])].filter(([, v]) => v)), ...own.map((w) => text(w.name, get(w.id))),
    credits.length > 0 && facts('Credits', credits.map((r) => [r.job.replace(/^./, (x) => x.toUpperCase()), r.names.map((n) => (n.as ? `${n.name} as ${n.as}` : n.name)).join(', ')])), pics.length > 0 && facts('Pictures', pics.map((p) => [K.KINDS.find(([k]) => k === p.kind)[1], [p.caption, p.by && `By ${p.by}`].filter(Boolean).join('. ')]))]);
}

/** The festival run on paper: each one with where it stands and what it cost, the screenings, and the awards. */
export function festivalPaper(c, now, home) {
  if (!now.list.length) return null; const money = Fest.moneyOf(now, c.today); const state = (f) => Fest.STATES.find(([k]) => k === f.state)[1]; const yes = Fest.groupsOf(now, c.today).find(([k]) => k === 'in')?.[2] ?? [];
  return only([top(c, 'Festivals', [['Spent on fees', cash(money.paid)]]), { kind: 'table', title: 'Every festival', head: ['Festival', 'Where', 'Where it stands', 'Paid'], widths: [0, 0, 100, 60], bold: 0, rows: Fest.groupsOf(now, c.today).flatMap(([, , l]) => l).map((f) => ({ cells: [Fest.nameOf(f), Fest.placeOf(f), state(f), f.paid ? cash(f.paid) : ''] })) },
    yes.some((f) => f.shows.length) && { kind: 'table', title: 'Screenings', head: ['Day', 'Festival', 'Where', 'What it counts as'], widths: [130, 0, 0, 120], bold: 0, rows: yes.flatMap((f) => Fest.showsOf(f).map((q) => ({ cells: [Fest.showWords(q), Fest.nameOf(f), q.venue, Fest.premiereAt(now.list, f, home)] }))) },
    yes.some((f) => f.awards.length) && facts('Awards', yes.flatMap((f) => f.awards.map((a) => [Fest.nameOf(f), [Fest.AWARDS.find(([k]) => k === a.kind)[1], a.name].filter(Boolean).join(', ')])))]);
}

/** Where the film is headed and what each place still needs, then the whole checklist. Offers and quotes are left out, because a binder gets handed on. */
export function distributionPaper(c, now, found) {
  const t = D.settingsOf(now, found); const pick = (k, l) => l.find(([v]) => v === t[k].value)?.[1]; const word = (i) => D.STATES.find(([k]) => k === i.state)[1];
  return only([top(c, 'Distribution'), facts('Camera and sound', [['Frames a second', t.fps.value], ['Picture size', pick('size', D.SIZES)], ['Shape', t.shape.value], ['Sound', pick('audio', D.AUDIO)], ['Made with AI', now.ai.length ? many(now.ai.length, 'thing') : now.no_ai && 'Nothing']].filter(([, v]) => v)),
    now.places.length > 0 && { kind: 'table', title: 'Where it\'s headed', head: ['Place', 'The file it wants', 'Still missing'], widths: [110, 0, 0], bold: 0, rows: now.places.map((id) => D.placeNow(id, now, found)).map((p) => ({ cells: [p.name, p.file, p.ready ? 'Nothing' : p.items.filter((i) => i.state !== 'done').map((i) => D.NEED[i.id]).join(', ')] })) },
    ...D.stagesOf(now, found).filter((q) => q.items.length).map((q) => ({ kind: 'table', title: q.name, head: ['What', 'Who', 'Where it\'s kept', ''], widths: [0, 90, 130, 80], bold: 0, rows: q.items.map((i) => ({ cells: [i.name, [i.who, i.by && `by ${day(i.by)}`].filter(Boolean).join(', '), i.where, word(i)] })) }))]);
}

/** The finished files and where they're kept, then where the film went. Links are left in, because whoever holds the binder will need them. */
export function sendPaper(c, all) {
  const { mine } = Out.placesOf(all.out, all.jobs, []); const rows = mine.map((q) => ({ q, w: Out.standing(all.out, all.jobs, q.id) })).filter(({ w }) => w.s.state || w.s.on || w.s.link || w.j); if (!rows.length && !all.files.length) return null;
  return only([top(c, 'Where the film was sent'), all.files.length > 0 && { kind: 'table', title: 'The finished files', head: ['File', 'What it is', 'Where it\'s kept'], widths: [0, 120, 0], bold: 0, rows: all.files.map((f) => ({ cells: [f.name, [Out.codecWord(f), Out.pictureWord(f.facts)].filter(Boolean).join(', '), f.state === 'here' ? 'In the app' : f.place || 'On a drive'] })) },
    rows.length > 0 && { kind: 'table', title: 'Where it went', head: ['Place', 'Where it stands', 'Who', 'Link'], widths: [110, 0, 90, 0], bold: 0, rows: rows.map(({ q, w }) => ({ cells: [q.name, w.tag?.[0] ?? `Planned for ${day(w.s.on)}`, w.s.who || w.j?.by || '', w.s.link || w.j?.link || ''] })) }]);
}

const GUIDE = 'This is a guide worked out from what was written down in the app. The agreements people signed decide who is paid, how much and when.';
/** Cash in, cash out. `from` and `to` pick the days. `outside` is for an investor or a distributor, so nobody's pay is on it. */
export function moneyPaper(c, now, found, { from = '', to = '', outside = false } = {}) {
  const s = O.split(now, found); const l = O.between(now, from, to); const add = (list) => list.reduce((t, m) => t + m.cents, 0); const when = [from && `From ${day(from)}`, to && `to ${day(to)}`].filter(Boolean).join(' ') || 'From the start'; const date = (m) => (m.on ? day(m.on) : 'No day');
  return only([top(c, 'Cash in, cash out', [['Days', when], ['Came in', cash(add(l.came))], ['Paid out', cash(add(l.paid.filter((m) => m.step !== 'work')))]]),
    { kind: 'table', title: 'Money in', head: ['Day', 'Who', 'What for', 'Amount'], widths: [96, 0, 0, 90], bold: 1, none: 'Nothing came in on these days.', rows: l.came.map((m) => ({ cells: [date(m), outside && m.from === 'invested' ? 'An investor' : m.who || 'No name', O.word(O.FROM, m.from), cash(m.cents)] })) },
    { kind: 'table', title: 'Money out', head: ['Day', 'What', 'What for', 'Amount'], widths: [96, 0, 0, 90], bold: 1, none: 'Nothing was typed in for these days.', rows: l.went.map((m) => ({ cells: [date(m), [m.what || 'No name', m.who].filter(Boolean).join(', '), O.word(O.FOR, m.for), cash(m.cents)] })), foot: found.spent ? `Expenses and Timecards add ${cash(found.spent.make + found.spent.release)}, approved so far.` : '' },
    { kind: 'table', title: `Who gets paid first, as of ${day(c.today)}`, head: ['Step', 'Owed', 'Covered', 'Left'], widths: [0, 90, 90, 90], bold: 0, rows: s.steps.map((q) => ({ cells: [q.name, q.id === 'share' ? '' : cash(q.need), cash(q.got), q.id === 'share' ? '' : cash(q.need - q.got)] })), foot: `The film has earned ${cash(s.earned)} so far.` },
    !outside && s.who.length > 0 && { kind: 'table', title: 'Who is owed', head: ['Name', 'What they were promised', 'Paid', 'Owed now'], widths: [120, 0, 80, 80], bold: 0, rows: s.who.map((p) => ({ cells: [p.name, p.promises.map((q) => O.promiseWord(q, cash)).join('\n'), cash(p.paid), p.held ? 'Left out' : p.signed ? cash(p.owed) : 'Not signed'] })) },
    !outside && l.paid.length > 0 && { kind: 'table', title: 'Payments', head: ['Day', 'Who', 'What for', 'How', 'Amount'], widths: [96, 0, 0, 90, 80], bold: 1, rows: l.paid.map((m) => ({ cells: [date(m), m.name || 'No name', O.STEPS.find((q) => q.id === m.step)?.name ?? 'Work in return', m.how ? O.word(O.HOW, m.how) : '', m.step === 'work' ? '' : cash(m.cents)] })) },
    { kind: 'text', text: GUIDE }]);
}
/** One person's own statement. Nobody else is on it, and neither is what the film earned. */
export function owedPaper(c, now, found, id, { from = '', to = '' } = {}) {
  const p = O.split(now, found).who.find((q) => q.id === id); if (!p) return null; const paid = O.between(now, from, to).paid.filter((m) => m.who === id);
  return [top(c, 'Payment statement', [['For', p.name], ['Paid so far', cash(p.paid)], ['Owed now', p.counts ? cash(p.owed) : '']]), { kind: 'table', title: p.kind === 'investor' ? 'What was agreed' : 'What the deal memo promises', head: ['', 'Paid so far'], widths: [0, 100], bold: 0, rows: p.promises.map((q) => ({ cells: [O.promiseWord(q, cash), q.step === 'work' ? (p.done ? 'Done' : 'Not yet') : cash(q.paid)] })) },
    { kind: 'table', title: 'Payments', head: ['Day', 'What for', 'How', 'Amount'], widths: [110, 0, 110, 90], bold: 1, none: 'No payments on these days.', rows: paid.map((m) => ({ cells: [m.on ? day(m.on) : 'No day', O.STEPS.find((q) => q.id === m.step)?.name ?? 'Work in return', m.how ? O.word(O.HOW, m.how) : '', m.step === 'work' ? '' : cash(m.cents)] })) }, { kind: 'text', text: GUIDE }];
}
