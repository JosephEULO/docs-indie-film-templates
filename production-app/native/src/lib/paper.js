// What is on the printed call sheet and the production report, as plain blocks. The screen draws them (components/Paper.jsx) and the
// printer gets them as a page (paperHtml.js), so the two can't say different things.
import { castCall, clock, clockDay, crewCall, dayLong, deptsOf, many, PEOPLE_STATE, SCENE_STATE, when, wordFor } from './calls.js';
import { pagesOf } from './scenes.js';

const waits = (list, kind) => list.filter((w) => w.kind === kind);
export function sheetBlocks({ sheet, project, data, cast, crew, team = [], setups = [], waiting = [], weatherOn }, me) {
  const off = new Set(data.hidden || []); const map = weatherOn && data.location && data.geo?.mapUrl && data.geo.forLocation === data.location ? data.geo.mapUrl : null;
  const all = {
    header: { kind: 'head', left: { label: 'Production', lines: team.slice(0, 3).map((t) => [t.name, t.title]) },
      mid: { title: project.title, label: 'General crew call', big: clock(data.general), times: [['Shooting', clock(data.shooting)], ['Est. wrap', clock(data.wrap)]], foot: `Day ${sheet.dayNumber} of ${sheet.totalDays}` },
      right: { label: dayLong(sheet.date), facts: [['Weather', data.weather], ['Sunrise', data.sunrise], ['Sunset', data.sunset], ['Version', sheet.version > 0 && `${sheet.version}${sheet.status === 'published' ? '' : ' (draft changes)'}`]].filter(([, v]) => v) } },
    banner: data.banner && { kind: 'banner', text: data.banner },
    locations: { kind: 'cols', title: 'Locations', items: [{ label: 'Set', text: data.location || 'To be set', map }, { label: 'Parking', text: data.parking || 'To be set' }, { label: 'Nearest hospital', text: data.hospital || 'To be set', small: data.medic && `Set medic: ${data.medic}` }] },
    schedule: { kind: 'table', title: 'Schedule', head: ['Time', 'Scene', 'Description', 'Setups'], widths: [84, 52, 0, 64], none: 'No schedule yet.',
      rows: data.schedule.length ? data.schedule.map((r) => ({ cells: [clock(r.time), r.scene, r.text, r.setups], tone: r.meal ? 'meal' : '' })) : setups.map((s) => ({ cells: ['', s.scene_number, s.description, s.letter] })) },
    cast: { kind: 'table', title: 'Cast', head: ['#', 'Cast', 'Character', 'Call'], widths: [28, 0, 0, 92], bold: 1, none: 'No signed cast yet.',
      rows: [...cast.map((p) => ({ cells: [String(p.no), p.name, p.character, clock(castCall(p, data))], tone: p.id === me ? 'me' : '' })), ...waits(waiting, 'actor').map((w) => ({ cells: ['', w.name, w.role, 'Waiting to sign'], tone: 'wait' }))] },
    crew: { kind: 'depts', title: 'Crew', none: 'No signed crew yet.', groups: [
      ...deptsOf(crew).map((d) => ({ name: d, note: data.precalls?.[d] ? `${data.precalls[d]} min precall` : '', rows: crew.filter((p) => p.department === d).map((p) => ({ name: p.name, role: p.role, time: clock(crewCall(p, data)), tone: p.id === me ? 'me' : '' })) })),
      ...(waits(waiting, 'crew').length ? [{ name: 'Waiting to sign', note: 'Not on the sheet yet', rows: waits(waiting, 'crew').map((w) => ({ name: w.name, role: w.role, time: '', tone: 'wait' })) }] : [])] },
    notes: Object.values(data.notes || {}).some(Boolean) && { kind: 'cols', title: 'Department notes', items: Object.entries(data.notes).filter(([, v]) => v).map(([label, text]) => ({ label, text })) },
    advance: data.advance && { kind: 'text', title: 'Tomorrow', text: data.advance },
    walkie: data.walkie && { kind: 'text', title: 'Walkie channels', text: data.walkie },
  };
  return (data.layout || Object.keys(all)).filter((k) => !off.has(k) && all[k]).map((k) => ({ id: k, ...all[k] }));
}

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
    p.setups.length > 0 && { id: 'setups', kind: 'table', title: 'Setups planned', head: ['Setup', 'Scene', 'Description', 'Done'], widths: [48, 52, 0, 56], rows: p.setups.map((s) => ({ cells: [s.letter, s.scene, s.description, `${s.done} of ${s.shots}`] })) },
    { id: 'people', kind: 'table', title: 'Cast and crew', head: ['Name', 'Role', 'Call', 'Here'], widths: [0, 0, 84, 70], bold: 0, none: 'No signed cast or crew on the call sheet.', rows: [
      ...people.map((x) => { const y = a.people.find((z) => z.id === x.id) ?? {}; return { cells: [x.name, [x.role || x.team, y.note].filter(Boolean).join('. '), clock(x.call), wordFor(PEOPLE_STATE, y.status) || 'Present'], tone: y.status === 'absent' ? 'wait' : '' }; }),
      ...gone.map((x) => ({ cells: [x.name, ['No longer on the sheet', x.note].filter(Boolean).join('. '), '', wordFor(PEOPLE_STATE, x.status)], tone: 'wait' }))] },
    { id: 'incidents', kind: 'text', title: 'Incidents and injuries', text: a.incidents || 'None reported.' },
    a.notes && { id: 'notes', kind: 'text', title: 'Notes', text: a.notes },
    events.length > 0 && { id: 'history', kind: 'text', title: many(events.length, 'change') + ' to the lock', text: events.map((e) => `${e.action === 'locked' ? 'Locked' : 'Unlocked'} by ${e.by_name || 'a producer'}, ${when(e.at)}${e.reason ? `: "${e.reason}"` : ''}`).join('\n') },
  ].filter(Boolean);
}
