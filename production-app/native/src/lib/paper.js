// What is on the printed call sheet and the production report, as plain blocks. The screen draws them (components/Paper.jsx) and the
// printer gets them as a page (paperHtml.js), so the two can't say different things.
import { filesFor, hospitalOk, pinFor } from '../../../web/src/lib/callPlus.js';
import { kindName } from '../../../web/src/lib/infoPage.js';
import { castCall, clock, clockDay, crewCall, dayIs, dayLong, deptsOf, many, mapFor, ownTimes, PEOPLE_STATE, SCENE_STATE, when, wordFor } from './calls.js';
import { pagesOf } from './scenes.js';

/** What a fuller sheet (module 'cs_plus') adds, each part right after the one it belongs with. */
function plusBlocks({ data, cast, places = [], next, sides = [] }, off, me) {
  const m = data.more; if (!m) return {}; const text = (id, title, words) => words && { id, kind: 'text', title, text: words }; const table = (id, title, head, widths, rows, bold) => rows.length > 0 && { id, kind: 'table', title, head, widths, rows, bold }; const lines = (l) => l.filter(Boolean).join('\n'); const kind = !me ? null : cast.some((p) => p.id === me) ? 'cast' : 'crew';
  return {
    banner: [...m.banners.filter((b) => b.text).map((b) => ({ id: `banner-${b.id}`, kind: 'banner', text: b.text, tone: b.tone })), m.quote.text && { id: 'quote', kind: 'quote', text: m.quote.text, by: m.quote.by }],
    locations: [places.length > 0 && { id: 'places', kind: 'cols', title: 'Other places', items: places.map((p) => ({ label: p.name || kindName(p.kind), text: p.text, small: [p.contact, p.phone, p.note].filter(Boolean).join(', '), map: p.map })) }, text('help', 'Call for help on the day', lines(m.help.map((h) => [h.name, h.as, h.phone].filter(Boolean).join(', ')))), text('safety', 'Stay safe today', lines(m.safety))],
    cast: [table('extras', 'Background', ['Who', 'How many', 'Call', 'Where', 'Note'], [0, 62, 74, 0, 0], m.extras.map((e) => ({ cells: [e.what, e.count ? String(e.count) : '', e.at == null ? '' : clock(e.at), e.where, e.note] })), 0)],
    crew: [table('guests', 'Visitors', ['Name', 'Why', 'When'], [0, 0, 84], m.guests.map((g) => ({ cells: [g.name, g.as, g.at == null ? '' : clock(g.at)] })), 0)],
    advance: [!off.has('advance') && next && text('next', 'Next shoot day', lines([[`Day ${next.dayNumber}`, dayLong(next.date)].join(', '), next.location, next.scenes.length > 0 && (next.scenes.length === 1 ? `Scene ${next.scenes[0]}` : `Scenes ${next.scenes.join(', ')}`)]))],
    end: [text('files', 'Files', lines(filesFor(m.files, kind).map((z) => `${z.name || 'File'}: ${z.link}`))), ...sides.map((z) => text(`side-${z.number}`, `Scene ${z.number}`, [z.heading, z.body].filter(Boolean).join('\n\n')))],
  };
}
/** Someone's own times and what kind of day it is: "Pickup 6:15 AM, Makeup 7:00 AM". */
const extra = (data, id) => [dayIs(data, id), ...ownTimes(data, id).map((t) => `${t.k === 'makeup' ? 'Makeup' : t.label} ${clock(t.at)}`)].filter(Boolean).join(', ');
const waits = (list, kind) => list.filter((w) => w.kind === kind);
export function sheetBlocks(whole, me) {
  const { sheet, project, data, cast, crew, team = [], setups = [], waiting = [], idle = [], weatherOn } = whole; const plus = Boolean(data.more); const pin = plus && pinFor(data); const as = (role, id) => [role, plus && extra(data, id)].filter(Boolean).join('. ');
  const off = new Set(data.hidden || []); const map = pin ? mapFor(`${pin.lat},${pin.lon}`) : weatherOn && data.location && data.geo?.mapUrl && data.geo.forLocation === data.location ? data.geo.mapUrl : null;
  const all = {
    header: { kind: 'head', left: { label: 'Production', lines: team.slice(0, 3).map((t) => [t.name, t.title]) },
      mid: { title: project.title, label: 'General crew call', big: clock(data.general), times: [['Shooting', clock(data.shooting)], ['Est. wrap', clock(data.wrap)]], foot: `Day ${sheet.dayNumber} of ${sheet.totalDays}${data.more?.unit ? `, ${data.more.unit}` : ''}` },
      right: { label: dayLong(sheet.date), facts: [['Weather', data.weather], ['Sunrise', data.sunrise], ['Sunset', data.sunset], ['Version', sheet.version > 0 && `${sheet.version}${sheet.status === 'published' ? '' : ' (draft changes)'}`]].filter(([, v]) => v) } },
    banner: data.banner && { kind: 'banner', text: data.banner },
    locations: { kind: 'cols', title: 'Locations', items: [{ label: 'Set', text: data.location || 'To be set', map }, { label: 'Parking', text: data.parking || 'To be set' }, { label: 'Nearest hospital', text: data.hospital || 'To be set', small: [data.medic && `Set medic: ${data.medic}`, plus && (hospitalOk(data) ? '' : data.hospital && 'Not checked yet')].filter(Boolean).join('. ') }] },
    schedule: { kind: 'table', title: 'Schedule', head: ['Time', 'Scene', 'Description', 'Setups'], widths: [84, 52, 0, 64], none: 'No schedule yet.',
      rows: data.schedule.length ? data.schedule.map((r) => ({ cells: [clock(r.time), r.scene, [r.text, r.place, r.len && many(r.len, 'minute'), r.heads && `${r.heads} eating`, r.tone && { move: 'Company move', warn: 'Careful', quiet: 'Closed set' }[r.tone]].filter(Boolean).join('. '), r.setups], tone: r.meal ? 'meal' : '' })) : setups.map((s) => ({ cells: ['', s.scene_number, s.description, s.letter] })) },
    cast: { kind: 'table', title: 'Cast', head: ['#', 'Cast', 'Character', 'Call'], widths: [28, 0, 0, 92], bold: 1, none: 'No signed cast yet.',
      rows: [...cast.map((p) => ({ cells: [String(p.no), p.name, as(p.character, p.id), clock(castCall(p, data))], tone: p.id === me ? 'me' : '' })), ...waits(waiting, 'actor').map((w) => ({ cells: ['', w.name, w.role, 'Waiting to sign'], tone: 'wait' }))] },
    crew: { kind: 'depts', title: 'Crew', none: 'No signed crew yet.', groups: [
      ...deptsOf(crew).map((d) => ({ name: d, note: data.precalls?.[d] ? `${data.precalls[d]} min precall` : '', rows: crew.filter((p) => p.department === d).map((p) => ({ name: p.name, role: as(p.role, p.id), time: clock(crewCall(p, data)), tone: p.id === me ? 'me' : '' })) })),
      ...(waits(waiting, 'crew').length ? [{ name: 'Waiting to sign', note: 'Not on the sheet yet', rows: waits(waiting, 'crew').map((w) => ({ name: w.name, role: w.role, time: '', tone: 'wait' })) }] : [])] },
    notes: Object.values(data.notes || {}).some(Boolean) && { kind: 'cols', title: 'Department notes', items: Object.entries(data.notes).filter(([, v]) => v).map(([label, text]) => ({ label, text })) },
    advance: data.advance && { kind: 'text', title: 'Tomorrow', text: data.advance },
    walkie: data.walkie && { kind: 'text', title: 'Walkie channels', text: data.walkie },
  };
  const add = plusBlocks(whole, off, me); const order = data.layout || Object.keys(all); const own = plus && me && data.more.people[me]?.note;
  const out = order.flatMap((k) => (off.has(k) ? [] : [all[k] && { id: k, ...all[k] }, ...(add[k] ?? [])])).filter(Boolean); if (own) out.splice(1, 0, { id: 'own', kind: 'text', title: 'Just for you', text: own });
  if (idle.length) out.push({ id: 'idle', kind: 'text', title: 'Not on this day', text: idle.map((p) => p.name).join(', ') }); return [...out, ...(add.end ?? []).filter(Boolean)];
}

/** What the slate counted that day, the way the script supervisor writes it down. */
export const slateRows = (z) => [['Takes', String(z.takes)], ['Good takes', String(z.good)], ['Shots slated', String(z.shots)], ...Object.entries(z.rolls).sort().map(([k, l]) => [`Camera ${k} rolls`, l.join(', ')]), ...(z.sound.length ? [['Sound rolls', z.sound.join(', ')]] : [])];
/** The film so far, from the days already locked. */
export const beforeLine = (b) => `${many(b.days, 'day')} shot, ${many(b.scenes.length, 'scene')} complete, ${pagesOf(b.pages)} pages and ${many(b.setups, 'setup')}.`;
export function reportBlocks({ planned: p, actuals: a, report, events = [] }) {
  const t = (m) => (m == null ? 'Not filled in' : clockDay(m)); const scene = (n) => p.scenes.find((s) => s.number === n);
  const people = [...p.cast.map((x) => ({ ...x, team: 'Cast' })), ...p.crew.map((x) => ({ ...x, team: x.department || 'Crew' }))]; const gone = a.people.filter((x) => !people.some((y) => y.id === x.id));
  return [
    { id: 'head', kind: 'head', left: { label: 'Production report', lines: [[p.title, '']] }, mid: { title: `Day ${p.dayNumber} of ${p.totalDays}`, foot: dayLong(p.date) },
      right: { label: report.status === 'locked' ? `Locked ${when(report.lockedAt)}` : 'Draft', facts: [['Location', p.location], ['Call sheet', p.version > 0 && `Version ${p.version}`]].filter(([, v]) => v) } },
    a.injury && { id: 'hurt', kind: 'banner', text: 'Someone was hurt. See incidents below.' },
    { id: 'times', kind: 'table', title: 'Times', head: ['', 'Planned', 'Actual'], widths: [0, 96, 0], rows: [
      ['General crew call', clock(p.general), ''], ['First shot', clock(p.shooting), t(a.firstShot)], ...a.meals.map((m, i) => [a.meals.length > 1 ? `Meal ${i + 1}` : 'Meal', '', `${t(m.start)} to ${t(m.end)}`]),
      ['Camera wrap', clock(p.wrap), t(a.cameraWrap)], ['Last person out', '', t(a.lastOut)]].map((cells) => ({ cells })) },
    { id: 'scenes', kind: 'table', title: 'Scenes', head: ['Scene', 'Description', 'Pages', 'Result'], widths: [52, 0, 48, 84], none: 'No scenes planned.', rows: a.scenes.map((s) => ({ cells: [s.number, [scene(s.number)?.heading, s.note].filter(Boolean).join('. '), scene(s.number)?.eighths ? pagesOf(scene(s.number).eighths) : '', wordFor(SCENE_STATE, s.status)] })),
      foot: `Pages: ${pagesOf(p.plannedEighths)} planned, ${a.pagesShot == null ? 'shot not filled in' : `${pagesOf(a.pagesShot)} shot`}. Setups: ${p.setups.length} planned, ${a.setupsCompleted == null ? 'completed not filled in' : `${a.setupsCompleted} completed`}. Shots ticked done: ${p.shotsDone} of ${p.shotsPlanned}.` },
    p.slate?.takes > 0 && { id: 'slate', kind: 'table', title: 'From the slate', head: ['', 'Today'], widths: [0, 96], rows: slateRows(p.slate).map((cells) => ({ cells })) },
    p.before?.days > 0 && { id: 'before', kind: 'text', title: 'Before today', text: beforeLine(p.before) },
    p.setups.length > 0 && { id: 'setups', kind: 'table', title: 'Setups planned', head: ['Setup', 'Scene', 'Description', 'Done'], widths: [48, 52, 0, 56], rows: p.setups.map((s) => ({ cells: [s.letter, s.scene, s.description, `${s.done} of ${s.shots}`] })) },
    { id: 'people', kind: 'table', title: 'Cast and crew', head: ['Name', 'Role', 'Call', 'Here'], widths: [0, 0, 84, 70], bold: 0, none: 'No signed cast or crew on the call sheet.', rows: [
      ...people.map((x) => { const y = a.people.find((z) => z.id === x.id) ?? {}; return { cells: [x.name, [x.role || x.team, y.note].filter(Boolean).join('. '), clock(x.call), wordFor(PEOPLE_STATE, y.status) || 'Present'], tone: y.status === 'absent' ? 'wait' : '' }; }),
      ...gone.map((x) => ({ cells: [x.name, ['No longer on the sheet', x.note].filter(Boolean).join('. '), '', wordFor(PEOPLE_STATE, x.status)], tone: 'wait' }))] },
    { id: 'incidents', kind: 'text', title: 'Incidents and injuries', text: a.incidents || 'None reported.' },
    a.notes && { id: 'notes', kind: 'text', title: 'Notes', text: a.notes },
    events.length > 0 && { id: 'history', kind: 'text', title: many(events.length, 'change') + ' to the lock', text: events.map((e) => `${e.action === 'locked' ? 'Locked' : 'Unlocked'} by ${e.by_name || 'a producer'}, ${when(e.at)}${e.reason ? `: "${e.reason}"` : ''}`).join('\n') },
  ].filter(Boolean);
}
