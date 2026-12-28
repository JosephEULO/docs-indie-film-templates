// The production binder: which folders it has, what goes in each, and packing it. It's put together here, on the phone or computer that
// asked for it, from the same answers the app's own screens get, so it can only hold what this person can already open. The names of the
// folders are kept here in one place.
import { strToU8, Zip, ZipDeflate, ZipPassThrough } from 'fflate';
import { exportDoc, EXPORTS, fromBreakdownScenes } from '../../../web/src/lib/screenplay.js';
import { jpegSize } from '../../../web/src/lib/pdf.js';
import { scriptPdf } from '../../../web/src/lib/scriptPdf.js';
import { isLink } from '../../../web/src/lib/visionBook.js';
import { clipsCsv, fileName, luaScript } from '../../../web/src/lib/davinci.js';
import { looksFor } from '../../../web/src/lib/postPlan.js';
import { pageHtml as filmHtml, snapshotOf } from '../../../web/src/lib/filmPage.js';
import * as O from '../../../web/src/lib/obligations.js';
import * as D from '../../../web/src/lib/distribution.js';
import { packOf } from '../../../web/src/lib/festivals.js';
import { imdbPack, mdbFile } from '../../../web/src/lib/listings.js';
import { faceOk, posterOf } from '../../../web/src/lib/marketing.js';
import * as P from './binderPapers.js';
import { many } from './calls.js';
import { packetBlocks } from './cot.js';
import { sheetOf } from './footage.js';
import { imdbText, packText } from './marketing.js';
import { lutOf } from './post.js';
import { day } from './schedule.js';
import { certificateBlocks, certificateTitle, doneOnes } from './registry.js';
import { reportBlocks, sheetBlocks } from './paper.js';
import { takesCsv, takesOf, standing } from '../../../web/src/lib/slate.js';
import { pageHtml } from './paperHtml.js';
import { paperPdf } from './pdfPaper.js';

const pad = (n) => String(n ?? 0).padStart(2, '0');
/** A name any computer will take, for a file or a folder. */
export function safeName(v, or = 'Untitled') { const t = String(v ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+|[. ]+$/g, '').slice(0, 80).trim(); return !t || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(t) ? or : t; }
const shorter = (t) => (t.length > 48 ? t.slice(0, 48).replace(/\s+\S*$/, '') : t);
const phrase = (has, list) => list.filter(([k]) => has[k] > 0).map(([k, one, more]) => many(has[k], one, more)).join(', ');

/** The kit as one paper, each picture as its own file, the page as a file that opens anywhere, and the answers for the places that list films. */
async function theMarketing(b) {
  const all = await b.ask(['marketing'], '/marketing', 'The marketing kit'); if (!all) return; const { kit: now, from, people, film } = all; const at = `/api/projects/${b.c.project.id}/marketing/pictures`; const shown = new Map(); const paper = P.kitPaper(b.c, all); if (paper) b.paper('Marketing kit', paper);
  const one = async (id, what) => { const uri = (await b.read(`${at}/${id}`, what))?.picture; const m = /^data:image\/([\w+]+)[^,]*?(;base64)?,(.+)$/s.exec(uri ?? ''); if (!m) return null; shown.set(id, uri); return { data: m[2] ? fromBase64(m[3]) : strToU8(decodeURIComponent(m[3])), ext: m[1] === 'jpeg' ? 'jpg' : m[1].replace('+xml', '') }; };
  let n = 0; const first = posterOf(now); if (first) { const f = await one(first.id, 'The poster'); if (f) b.put(`Poster.${f.ext}`, f.data); }
  for (const q of now.pics.filter((x) => x.id !== first?.id)) { n += 1; const f = await one(q.id, `Picture ${n} in the marketing kit`); if (f) b.put(`Pictures/${pad(n)}${q.caption ? ` ${safeName(shorter(q.caption), '')}` : ''}.${f.ext}`, f.data); }
  for (const q of people.filter(faceOk)) { const f = await one(q.id, `${q.name}'s photo`); if (f) b.put(`Cast and crew/${safeName(q.credit)}.${f.ext}`, f.data); }
  const page = await b.ask(['marketing', 'film_page'], '/film-page', 'The film\'s page'); if (page?.page.version) { const { data } = page.live ?? snapshotOf({ now, page: page.page, from, people, film, festivals: page.festivals }); b.put('The film\'s page.html', filmHtml(data, { today: b.c.today, src: (id) => shown.get(id) ?? '', url: page.live?.url ?? '' })); }
  const l = await b.ask(['marketing', 'listings'], '/listings', 'Listings and press'); if (l) { const pack = imdbPack({ now, listing: l.listing, from, people, film, site: l.site, own: l.own }); b.put('For IMDb.txt', imdbText(film.title, pack)); b.put('For indieMdb.json', JSON.stringify(mdbFile({ now, from, people, film, site: l.site, on: b.c.today }), null, 2)); if (l.listing.pitch.trim()) b.put('Message to magazines.txt', l.listing.pitch); }
  const run = await b.ask(['marketing', 'festivals'], '/festivals', 'The festival run'); if (run?.run.version) { const f = P.festivalPaper(b.c, run.run, now.country); if (f) b.paper('Festivals', f); b.put('For festival forms.txt', packText(film.title, packOf({ now: run.run, kit: now, from, people, film, site: run.site, today: b.c.today }).groups)); }
}

/* What goes in the first folder, a part at a time. */
async function theStory(b) {
      const items = (await b.ask(['story_dept'], '/story', 'The idea'))?.items ?? []; const many1 = items.length > 1;
      for (const i of items) { const full = (await b.read(`/api/story/${i.id}`, 'The idea'))?.item ?? i; b.paper(many1 ? `The idea, ${safeName(i.title || i.id.slice(0, 6))}` : 'The idea', P.ideaPaper(b.c, full)); }
      const d = await b.ask(['story_dept', 'story_plan'], '/plan', 'The logline and beats'); const plan = d?.plan; if (!plan) return; const board = b.on('story_board');
      if (['logline', 'premise', 'angle'].some((k) => plan[k]?.trim()) || plan.beats.length || plan.genres.length) b.paper('Logline, premise and beats', P.planPaper(b.c, plan, board));
      if (board && plan.people.length) b.paper('Character bible', P.charactersPaper(b.c, plan)); const order = board && P.timelinePaper(b.c, plan); if (order) b.paper('The story in the order it happened', order);
}
async function theScript(b) {
      const docs = (await b.ask(['editor'], '/editor', 'The script'))?.docs ?? []; const used = new Set();
      const all = (doc, opts, title) => { let at = safeName(title, 'Script'); while (used.has(at.toLowerCase())) at = `${at} (2)`; used.add(at.toLowerCase()); const dir = docs.length > 1 ? `Script/${at}/` : 'Script/';
        const pdf = scriptPdf(doc, { ...opts, title }); b.put(`${dir}${at}.pdf`, pdf.bytes, pdf.pages); if (pdf.missed.length) b.letters = true;
        for (const e of EXPORTS.filter((x) => x.id !== 'pdf')) { const f = exportDoc(e.id, doc, { ...opts, title }); b.put(`${dir}${at}${e.id === 'fdx-notes' ? ' with notes' : ''}.${e.ext}`, f.data); } };
      for (const m of docs) {
        const d = await b.read(`/api/editor/${m.id}`, `The script "${m.title}"`); if (!d) continue; const { doc } = d;
        all(doc.content, { revisionSets: doc.revision?.sets ?? [], scenesLocked: doc.scenesLocked, comments: d.comments ?? [] }, doc.title);
      }
      if (docs.length) return; const s = await b.ask(['script'], '/script', 'The script'); if (s?.scenes?.some((x) => x.body)) all(fromBreakdownScenes(s.scenes), {}, b.c.project.title);
}
async function theVision(b) {
      const d = await b.ask(['story_dept', 'vision_book'], '/vision', 'The vision book'); const book = d?.book; if (!book || !(book.feel || book.statement || book.looks.length || book.refs.length)) return; const pics = new Map(); let n = 0;
      for (const r of book.refs.filter((x) => !isLink(x))) {
        n += 1; const uri = (await b.read(`/api/story/${d.item.id}/vision/pictures/${r.id}`, `Picture ${n} in the vision book`))?.picture; const m = /^data:image\/(\w+)[^,]*?(;base64)?,(.+)$/s.exec(uri ?? ''); if (!m) continue;
        const bytes = m[2] ? fromBase64(m[3]) : strToU8(decodeURIComponent(m[3])); const size = jpegSize(bytes); b.put(`Vision book/Pictures/${pad(n)}${r.note.trim() ? ` ${safeName(shorter(r.note.trim().split('\n')[0]), '')}` : ''}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`, bytes); if (size) pics.set(r.id, { bytes, w: size.w, h: size.h });
      }
      b.paper('Vision book/Vision book', P.visionPaper(b.c, book, d.scenes, pics));
}

/**
 * The folders. `page` is the page of the app each one belongs to, which gives it its color. `what` says what's in it from the server's
 * counts, in a few words, and `make` fills it. Each piece asks only for modules that are on (see `ask`).
 */
export const FOLDERS = [
  { id: 'story', name: '01_DEVELOPMENT_&_STORY', page: 'story', about: 'The idea, the logline and beats, the characters, the script in every format the Script Editor exports, and the director\'s vision book.', what: (h) => [phrase(h, [['ideas', 'idea'], ['beats', 'beat'], ['characters', 'character']]) || (h.plans ? 'the logline' : ''), h.scripts ? `${many(h.scripts, 'script')} in ${EXPORTS.length} formats` : h.scenes ? `the script in ${EXPORTS.length} formats` : '', phrase(h, [['looks', 'look'], ['refs', 'reference']]) || (h.statements ? 'the director\'s statement' : '')].filter(Boolean).join(', ').replace(/^t/, 'T'),
    async make(b) { await theStory(b); await theScript(b); await theVision(b); } },
  { id: 'legal', name: '02_LEGAL_&_CLEARANCES', page: 'prep', about: 'Everyone\'s deal memo and signatures, the approved agreements word for word, the script\'s certificates and the chain of title.', what: (h) => [h.people > 0 && `${h.signed ?? 0} of ${h.people} signed`, h.registered > 0 && many(h.registered, 'script certificate'), h.rights > 0 && many(h.rights, 'outside right')].filter(Boolean).join(', '),
    async make(b) {
      const d = await b.ask(['cast'], '/people', 'Cast and crew'); const people = d?.people ?? []; const rates = new Map(((await b.ask(['rates'], '/rates', 'Rates'))?.people ?? []).map((p) => [p.id, p.rate])); const names = new Map(); const files = new Map();
      for (const p of people) {
        const one = await b.read(`/api/people/${p.id}`, `${p.name}'s deal memo`); if (!one) continue; const doc = one.document; const file = doc.file.split('/').pop();
        if (!files.has(doc.file)) files.set(doc.file, await b.bytes(doc.file, `The wording of ${doc.title}`));
        const base = safeName(p.name, 'Someone'); const n = (names.get(base.toLowerCase()) ?? 0) + 1; names.set(base.toLowerCase(), n); const dir = `Signed/${n > 1 ? `${base} (${n})` : base}/`; const own = files.get(doc.file);
        b.paper(`${dir}Deal memo and signatures`, P.dealPaper(b.c, one.person, one.signatures, doc, rates.get(p.id), own && file), `${p.name}, deal memo and signatures`); if (own) b.put(`${dir}${file}`, own);
      }
      for (const [path, bytes] of files) if (bytes) b.put(`Templates/${path.split('/').pop()}`, bytes);
      const reg = await b.ask(['script_registry'], '/registry', 'The script registry');
      for (const r of reg ? doneOnes(reg) : []) {
        const dir = `Script registry/${r.number}/`; b.paper(`${dir}Certificate`, certificateBlocks(r), certificateTitle(r));
        const own = r.source === 'app' && (await b.own(`/api/registrations/${r.id}/file`, `The registered file of ${r.title}`)); if (own) b.put(`${dir}${r.fileName}`, own);
        const proof = r.stamp !== 'none' && (await b.own(`/api/registrations/${r.id}/proof`, `The time stamp of ${r.title}`)); if (proof) b.put(`${dir}${safeName(r.fileName)}.ots`, proof);
      }
      const cot = await b.ask(['cot'], '/cot', 'Chain of Title'); if (cot) { b.paper('Chain of Title', packetBlocks(cot)); await b.sheet(['cot'], '/cot/packet.csv', 'Chain of Title.csv', 'The Chain of Title spreadsheet'); }
    } },
  { id: 'logistics', name: '03_PRODUCTION_&_LOGISTICS', page: 'prep', about: 'The company, the breakdown, the schedule, the casting notice, the places, props and paperwork, the cast and crew list, the dates, and every call sheet and production report.', what: (h) => [phrase(h, [['scenes', 'scene'], ['shootDays', 'shoot day'], ['roles', 'role'], ['people', 'person', 'people'], ['dates', 'date'], ['sheets', 'call sheet'], ['reports', 'production report'], ['info', 'place and vendor', 'places and vendors']]), h.business && 'business setup', h.union && 'the union check', h.ready && 'places, props and paperwork'].filter(Boolean).join(', '),
    async make(b) {
      const biz = (await b.ask(['biz_setup'], '/business', 'Business setup'))?.setup; if (biz?.answer === 'yes') b.paper('Business setup', P.businessPaper(b.c, biz));
      const s = await b.ask(['script'], '/script', 'The breakdown'); if (s?.scenes?.length) b.paper('Script breakdown', P.breakdownPaper(b.c, s.script, s.scenes));
      const plan = await b.ask(['script', 'schedule'], '/schedule', 'The schedule'); if (plan?.plan.days.some((d) => d.scenes.length)) { b.paper('Shooting schedule', P.schedulePaper(b.c, plan.plan, plan.scenes)); b.paper('Who works when', P.whoPaper(b.c, plan.plan, plan.scenes)); }
      const casting = await b.ask(['casting'], '/casting', 'Casting'); if (casting?.casting.roles.length) { b.paper('Roles', P.rolesPaper(b.c, casting)); b.paper('Casting notice', P.noticePaper(b.c, casting)); }
      const union = await b.ask(['union_check'], '/union', 'The union check'); const deal = union && P.unionPaper(b.c, union); if (deal) b.paper('Union agreement', deal);
      const ready = await b.ask(['ready'], '/ready', 'Getting ready to shoot'); if (ready?.ready.version) { b.paper('Places', P.placesPaper(b.c, ready)); b.paper('Props, wardrobe and equipment', P.thingsPaper(b.c, ready)); b.paper('Paperwork', P.papersPaper(b.c, ready)); if (ready.ready.rehearsals.length) b.paper('Rehearsals', P.rehearsalsPaper(b.c, ready)); }
      const people = (await b.ask(['cast'], '/people', 'Cast and crew'))?.people ?? []; if (people.length) b.paper('Cast and crew list', P.peoplePaper(b.c, people));
      const dates = await b.ask(['dates_board'], '/dates', 'The dates'); if (dates?.cards.length) b.paper('Dates', P.datesPaper(b.c, dates.cards));
      const info = await b.ask(['info_page'], '/info', 'The information page'); if (info?.info.places.length || info?.info.vendors.length) b.paper('Places and vendors', P.infoPaper(b.c, info.info));
      for (const s of (await b.ask(['calls'], '/callsheets', 'Call sheets'))?.sheets ?? []) {
        const day = `Day ${pad(s.day_number)}`; const full = await b.read(`/api/callsheets/${s.id}`, `The call sheet for ${day.toLowerCase()}`); if (full) b.paper(`Call sheets/${day}${s.shoot_date ? `, ${s.shoot_date}` : ''}${s.status === 'published' ? '' : ' (draft)'}`, sheetBlocks(full), `${b.c.project.title}, day ${s.day_number}`);
        const r = b.on('cs_report') && (await b.read(`/api/callsheets/${s.id}/report`, `The production report for ${day.toLowerCase()}`)); if (r?.report.exists) b.paper(`Production reports/${day}${s.shoot_date ? `, ${s.shoot_date}` : ''}${r.report.status === 'locked' ? '' : ' (draft)'}`, reportBlocks({ ...r, actuals: r.report.actuals }), `${b.c.project.title}, production report, day ${s.day_number}`);
      }
    } },
  { id: 'money', name: '04_FINANCIALS', page: 'shoot', about: 'The two budgets, rates, timecards, receipts, the budget report, and cash in and out with who\'s owed, with spreadsheets.', what: (h) => phrase(h, [['budgets', 'line on the two budgets', 'lines on the two budgets'], ['rates', 'rate'], ['timecards', 'timecard'], ['expenses', 'receipt'], ['budget', 'budget line'], ['money', 'line of cash in and out', 'lines of cash in and out']]),
    async make(b) {
      const two = await b.ask(['two_budgets'], '/budgets', 'The two budgets'); if (two?.budget.lines.length) { b.paper('Budgets/A budget, for investors', P.aPaper(b.c, two.budget, two.shoot), `${b.c.project.title}, budget`); b.paper('Budgets/B budget', P.bPaper(b.c, two.budget, two.shoot)); await b.sheet(['two_budgets'], '/budgets.csv', 'Budgets/Both budgets.csv', 'The spreadsheet of the two budgets'); }
      const rates = (await b.ask(['rates'], '/rates', 'Rates'))?.people ?? []; if (rates.some((p) => p.rate)) b.paper('Rates', P.ratesPaper(b.c, rates));
      const t = await b.ask(['timecards'], '/timecards', 'Timecards'); if (t?.cards.some((x) => x.status !== 'draft')) { b.paper('Timecards', P.timecardsPaper(b.c, t)); await b.sheet(['timecards'], '/timecards.csv', 'Timecards.csv', 'The timecard spreadsheet'); }
      const e = await b.ask(['expenses'], '/expenses', 'Expenses'); const petty = (await b.ask(['expenses'], '/petty-cash', 'Petty cash'))?.entries ?? []; if (e?.expenses.length || petty.length) b.paper('Expenses', P.expensesPaper(b.c, e ?? { expenses: [], totals: { approvedCents: 0, waitingCents: 0 } }, petty));
      const g = await b.ask(['budget_report'], '/budget', 'The budget report'); if (g?.categories.length) { b.paper('Budget report', P.budgetPaper(b.c, g)); await b.sheet(['budget_report'], '/budget.csv', 'Budget report.csv', 'The budget spreadsheet'); }
      const m = await b.ask(['obligations'], '/obligations', 'Cash in, cash out'); if (m?.money.version) { b.paper('Cash in, cash out', P.moneyPaper(b.c, m.money, m.found)); b.put('Cash in, cash out.csv', O.ledger(m.money, m.found)); }
    } },
  { id: 'camera', name: '05_TECHNICAL_&_CAMERA', page: 'shoot', about: 'The shot list by camera setup, the floor plans, the storyboard, and every take that was slated.', what: (h) => phrase(h, [['setups', 'camera setup'], ['floors', 'floor plan'], ['boards', 'frame'], ['takes', 'take']]),
    async make(b) {
      const shots = await b.ask(['shots'], '/shots', 'The shot list'); if (shots?.setups.length) b.paper('Shot list', P.shotsPaper(b.c, shots.setups, (await b.ask(['calls'], '/callsheets', 'Call sheets'))?.sheets ?? []));
      const floors = await b.ask(['script', 'shots', 'floor_plans'], '/floors', 'The floor plans'); const plans = floors && P.floorsPaper(b.c, floors); if (plans) b.paper('Floor plans', plans);
      const boards = await b.ask(['shots', 'storyboards'], '/boards', 'The storyboard');
      if (boards) {
        const pics = new Map(); for (const [id, f] of Object.entries(boards.drawn)) { if (!f.picture) continue; const uri = (await b.read(`/api/shots/${id}/frame`, 'A picture in the storyboard'))?.picture; const m = /^data:image\/jpeg;base64,(.+)$/s.exec(uri ?? ''); const bytes = m && fromBase64(m[1]); const size = bytes && jpegSize(bytes); if (size) pics.set(id, { id, bytes, w: size.w, h: size.h }); }
        const paper = P.boardsPaper(b.c, boards, pics); if (paper) b.paper('Storyboard', paper);
      }
      const slate = await b.ask(['shots', 'slate'], '/slate', 'The slate'); const takes = standing(slate?.takes ?? []); if (takes.length) { b.paper('Takes', P.takesPaper(b.c, takes, slate.days)); b.put('Takes.csv', strToU8(takesCsv(takes))); }
    } },
  { id: 'assets', name: '06_ARCHIVAL_&_ASSETS', page: 'post', about: 'Where the footage is stored, the cards and their copies, and every clip with its take.', what: (h, d) => [d.footage.length ? many(d.footage.length, 'place footage is kept', 'places footage is kept') : h.clips ? '' : 'nobody has said where the footage is yet', phrase(h, [['clips', 'clip']])].filter(Boolean).join(', ').replace(/^n/, 'N'),
    async make(b) {
      const dates = await b.ask(['dates_board'], '/dates', 'The dates'); b.paper('Where the footage is', P.footagePaper(b.c, b.footage, dates?.cards));
      const foot = await b.ask(['footage'], '/footage', 'The footage'); if (foot?.clips.some((k) => !k.gone)) { const s = sheetOf(foot); b.paper('Cards and copies', P.cardsPaper(b.c, s)); b.put('Clips.csv', clipsCsv(s.first)); }
    } },
  { id: 'post', name: '07_POST-PRODUCTION', page: 'post', about: 'The first cut for DaVinci, the cuts with their notes and locks, effects, sound, music and the LUTs.', what: (h) => [h.clips > 0 && 'the first cut', phrase(h, [['cuts', 'cut'], ['effects', 'effects shot'], ['graded', 'LUT'], ['music', 'piece of music', 'pieces of music']])].filter(Boolean).join(', ').replace(/^t/, 'T'),
    async make(b) {
      const foot = await b.ask(['footage'], '/footage', 'The footage'); if (foot?.clips.some((k) => !k.gone)) { const s = sheetOf(foot); b.paper('First cut', P.firstCutPaper(b.c, s)); b.put(fileName(b.c.project.title, ' for DaVinci.lua'), luaScript({ name: b.c.project.title, first: s.first, setup: s.setup, on: day(b.c.today) })); }
      if (!['cuts', 'effects', 'color', 'sound'].some((m) => b.on(m))) return; const all = await b.read(`/api/projects/${b.c.project.id}/post`, 'The edit'); if (!all?.post.version) return; const now = all.post;
      if (b.on('cuts') && now.cuts.length) b.paper('Cuts, notes and locks', P.cutsPaper(b.c, now)); if (b.on('effects')) b.paper('Effects and titles', P.effectsPaper(b.c, now)); if (b.on('sound')) b.paper('Sound and music', P.soundPaper(b.c, now, all));
      if (b.on('color')) for (const l of looksFor(now, all).filter((q) => q.pick)) { const [name, text] = lutOf(b.c.project.title, l, l.pick); b.put(`LUTs/${name}`, text); }
    } },
  { id: 'marketing', name: '08_MARKETING', page: 'delivery', about: 'The words, the poster and stills, the photos people have said yes to, the film\'s page, what IMDb, indieMdb and magazines ask for, and the festival run.', what: (h) => [phrase(h, [['kitPics', 'picture'], ['faces', 'photo of cast and crew', 'photos of cast and crew'], ['festivals', 'festival']]), h.kitWords > 0 && 'the words', h.filmPage > 0 && 'the film\'s page'].filter(Boolean).join(', ').replace(/^t/, 'T'),
    async make(b) { await theMarketing(b); } },
  { id: 'delivery', name: '09_DELIVERY_&_DISTRIBUTION', page: 'delivery', about: 'The credits, what the cast and crew are owed, where the film is headed with its checklist, where it\'s been sent, and the music cue sheet. Offers stay in the app, and so do the films.', what: (h) => phrase(h, [['people', 'credit'], ['places', 'place it\'s headed', 'places it\'s headed'], ['sends', 'place it\'s been sent or will be', 'places it\'s been sent or will be'], ['cues', 'piece of music', 'pieces of music']]),
    async make(b) {
      const out = await b.ask(['distribution'], '/distribution', 'Distribution'); if (out?.sheet.version) { const { sheet: now, found } = out; b.paper('Distribution checklist', P.distributionPaper(b.c, now, found)); const cues = D.cueRows(now, found); if (cues.length) b.put('Music cue sheet.csv', D.cueSheet(cues)); if (now.ai.length) b.put('Made with AI.csv', D.aiSheet(now.ai)); }
      const sent = await b.ask(['send_out'], '/send', 'Where the film was sent'); if (sent) b.paper('Where the film was sent', P.sendPaper(b.c, sent));
      const people = ((await b.ask(['cast'], '/people', 'Cast and crew'))?.people ?? []).filter((p) => p.status !== 'Invited'); if (!people.length) return; b.paper('Credits', P.creditsPaper(b.c, people)); b.paper('Copies owed', P.copiesPaper(b.c, people.filter((p) => ['Signed', 'Wrapped'].includes(p.storedStatus)))); } },
];
export const binderName = (title, today) => `${safeName(title, 'Production')} - production binder ${today}`;

export function fromBase64(t) { const bin = globalThis.atob(t); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i); return out; }
const OFF = (e) => e?.data?.code === 'module_off';

/**
 * Fills the folders asked for. `api` is { get, getFile, getBytes, getOwnBytes }, handed in so it can be tested without a phone. A piece that can't be
 * read is left out, and `left` says which and why, so a binder is never quietly missing something.
 */
export async function fill({ project, studio, modules, today, footage = [], pick, api, step = () => {} }) {
  const on = (m) => Boolean(modules.find((x) => x.id === m)?.on); const c = { project, studio, today }; const left = []; const asked = new Map(); const folders = []; let letters = false; const at = `/api/projects/${project.id}`;
  const once = (key, fn, what) => { if (!asked.has(key)) asked.set(key, fn().catch((e) => { if (e?.status === 401) throw e; if (!OFF(e)) left.push({ what, why: e.message, status: e?.status ?? 0 }); return null; })); return asked.get(key); };
  const list = FOLDERS.filter((f) => pick.includes(f.id));
  for (const [i, f] of list.entries()) {
    step({ n: i, of: list.length, id: f.id }); await pause(); const files = [];
    const b = {
      c, on, footage, put: (path, data, pages = 0) => files.push({ path, data: typeof data === 'string' ? strToU8(data) : data, pages }),
      paper(path, blocks, title = `${project.title}, ${path.split('/').pop().replace(/^./, (x) => x.toLowerCase())}`) { const p = paperPdf(title, blocks); b.put(`${path}.pdf`, p.bytes, p.pages); if (p.missed.length) { letters = true; b.put(`${path}.html`, pageHtml(title, blocks)); } },
      read: (path, what) => once(path, () => api.get(path), what), ask: (needs, path, what) => (needs.every(on) ? b.read(at + path, what) : Promise.resolve(null)),
      own: (path, what) => once(path, () => api.getOwnBytes(path), what),   // the exact bytes of something of theirs
      bytes: (path, what) => once(path, async () => { const f = await api.getBytes(path); if (String.fromCharCode(...f.slice(0, 5)) !== '%PDF-') throw new Error('The file didn\'t come back as a PDF.'); return f; }, what), async sheet(needs, path, name, what) { const t = needs.every(on) && (await once(at + path, () => api.getFile(at + path), what)); if (t) b.put(name, t.text); },
      set letters(v) { letters = letters || v; },
    };
    try { await f.make(b); } catch (e) { if (e?.status === 401) throw e; left.push({ what: f.name, why: 'Part of this folder couldn\'t be written. Pack it again, and tell support if it happens twice.', status: 0 }); }
    folders.push({ id: f.id, name: f.name, page: f.page, files });
  }
  step({ n: list.length, of: list.length, id: '' }); const start = paperPdf(`${project.title}, production binder`, P.startPaper(c, folders, { left, letters, shoot: P.shootLine(project.dates) }));
  return { name: binderName(project.title, today), start: { path: 'START HERE.pdf', data: start.bytes, pages: start.pages }, folders, left };
}
const pause = () => new Promise((r) => { setTimeout(r, 0); });   // lets the screen draw between folders
const PACKED = /\.(pdf|ots|jpg|jpeg|png|docx|celtx)$/i;   // already as small as they get

/** One ZIP, everything inside a folder of the binder's own name, so opening it doesn't scatter files. */
export async function pack({ name, start, folders }, now = new Date()) {
  const chunks = []; let size = 0; let failed = null; const zip = new Zip((e, chunk) => { if (e) failed = e; else { chunks.push(chunk); size += chunk.length; } });
  const add = (path, data) => { const f = PACKED.test(path) ? new ZipPassThrough(path) : new ZipDeflate(path, { level: 6 }); f.mtime = now; zip.add(f); f.push(data, true); };
  add(`${name}/${start.path}`, start.data); for (const f of folders) { for (const x of f.files) add(`${name}/${f.name}/${x.path}`, x.data); await pause(); }
  zip.end(); if (failed) throw failed; const out = new Uint8Array(size); let i = 0; for (const c of chunks) { out.set(c, i); i += c.length; } return out;
}
export const sizeOf = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
