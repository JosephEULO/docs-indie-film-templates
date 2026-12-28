// The AI breakdown and the shooting schedule in the React Native preview. The suggestions were written by hand for the made-up film, and
// come in a scene or two at a time so you can see the reading happen. Same rules as the server for a yes, a no and a call sheet.
import { sameThing } from '../web/src/lib/breakdown.js';
import { cleanSchedule, DEFAULTS, laidOut, sheetFrom, spanOf } from '../web/src/lib/shootPlan.js';

const t = (kind, label, have = '') => ({ kind, label, have }); const flag = (label, why, instead) => ({ kind: 'flag', label, why, instead });
const FOUND = {
  1: [t('sound', 'City at dusk'), t('wardrobe', 'Rhea: coat for a cold roof'), flag('City lights coming on block by block', 'It happens once an evening, for about twenty minutes, and nobody can cue it.', 'Shoot the skyline on its own one evening with a locked-off camera. Then play the scene close on Rhea\'s face, with the lights changing on them.')],
  2: [t('props', 'Coffee cups'), t('props', 'Bus ticket'), t('sound', 'Rain against glass'), t('set', 'Counter with stools'), flag('A diner open all night', 'A working diner may only let you in after closing, and often asks for a fee and proof of insurance.', 'Ask a small cafe for one night after it closes. Keep to the counter and one window, so nobody sees the rest of the room.')],
  3: [t('props', 'Bus timetable'), t('wardrobe', 'June: jacket too thin for the night'), t('set', 'Bus shelter with a bench'), flag('A real bus stop at night', 'Buses, cars and people keep coming, and a city may want a permit for lights on the pavement.', 'Use a quiet stop where the last bus has gone. Frame the shelter tight, and let a passing light and the sound of a bus do the rest.')],
  4: [t('props', 'Travel bag'), t('props', 'Folded clothes'), t('wardrobe', 'Rhea: traveling clothes'), t('sound', 'Birds before sunrise')],
};
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

export function makeShoots({ rec, project, ok, copy, calls }) {
  const ideas = new Map(); const reads = new Map(); const plans = new Map([[project, { days: [{ id: 'd1', date: '2027-01-15', note: '', scenes: ['2', '1'] }, { id: 'd2', date: '2027-01-16', note: 'Out by noon. The neighbor below works nights.', scenes: ['4'] }, { id: 'd3', date: '2027-01-18', note: '', scenes: ['3'] }], perDay: DEFAULTS.perDay, off: [0], version: 1, updatedAt: null, updatedByName: 'Sam Rivera' }]]); let n = 0;
  for (const k of Object.keys(rec)) if (/^\/api\/projects\/[^/]+$/.test(k) && rec[k].modules) {
    const list = rec[k].modules; const old = list.findIndex((m) => m.id === 'schedule'); if (old >= 0) list.splice(old, 1); if (list.some((m) => m.id === 'ai_breakdown')) continue;
    list.splice(list.findIndex((m) => m.id === 'vision_book') + 1, 0, { id: 'ai_breakdown', label: 'AI breakdown, for you to approve', phase: 'phase2', appOn: true, on: true }, { id: 'schedule', label: 'Shooting schedule', phase: 'phase2', appOn: true, on: true });
  }
  const admin = rec['/api/admin']; admin.modules = [...admin.modules.filter((m) => m.id !== 'schedule'), { id: 'ai_breakdown', label: 'AI breakdown, for you to approve', phase: 'phase2', enabled: true }, { id: 'schedule', label: 'Shooting schedule', phase: 'phase2', enabled: true }];
  const on = (id, m) => Boolean(rec[`/api/projects/${id}`]?.modules.find((x) => x.id === m)?.on); const scenes = (id) => rec[`/api/projects/${id}/script`]?.scenes ?? []; const markOf = (s) => `${s.heading}\n${s.body ?? ''}`;
  const plan = (id) => plans.get(id) ?? { days: [], perDay: DEFAULTS.perDay, off: [...DEFAULTS.off], version: 0, updatedAt: null, updatedByName: '' };
  const view = (id, more) => { const read = reads.get(id) ?? new Map(); const list = scenes(id); return { ideas: copy((ideas.get(id) ?? []).filter((i) => i.said === '' || (i.kind === 'flag' && i.said === 'no'))), of: list.length, unread: list.filter((s) => !read.has(s.number)).map((s) => s.number), changed: list.filter((s) => read.has(s.number) && read.get(s.number) !== markOf(s)).map((s) => s.number), canEdit: true, guide: { on: on(id, 'story_guide'), connected: true, sample: true, service: 'claude' }, ...more }; };
  const shots = (id) => scenes(id).map((s) => ({ id: s.id, number: s.number, heading: s.heading, int_ext: s.int_ext, location: s.location, time_of_day: s.time_of_day, eighths: s.eighths, summary: s.summary, cast: [...new Set(s.items.filter((i) => i.category === 'cast').map((i) => i.label))] }));
  const sheets = async (id) => (on(id, 'calls') ? (await (await calls('GET', `/api/projects/${id}/callsheets`, {})).json()).sheets.map(({ id: sid, day_number, shoot_date, status }) => ({ id: sid, day_number, shoot_date, status })) : []);

  function breakdown(id, method, b) {
    if (method === 'GET') return ok(view(id));
    const list = ideas.get(id) ?? []; const read = reads.get(id) ?? new Map(); ideas.set(id, list); reads.set(id, read);
    if (method === 'POST') return (async () => {
      await wait(1300); const v = view(id); const todo = b.scene ? [b.scene] : [...v.unread, ...v.changed].slice(0, 1); const all = scenes(id);
      for (const num of todo) {
        const s = all.find((x) => x.number === num); if (!s) continue; read.set(num, markOf(s)); const had = new Set([...s.items.map((i) => sameThing(i.category, i.label)), ...list.filter((i) => i.scene === num).map((i) => sameThing(i.kind, i.label))]);
        for (const i of id === project ? FOUND[num] ?? [] : []) if (!had.has(sameThing(i.kind, i.label))) list.push({ id: `idea${n += 1}`, scene: num, have: '', why: '', instead: '', said: '', ...i });
      }
      return ok(view(id, { read: todo }));
    })();
    for (const i of list.filter((x) => b.ids.includes(x.id))) { i.said = b.yes ? 'yes' : 'no'; const s = scenes(id).find((x) => x.number === i.scene); if (b.yes && i.kind !== 'flag' && s && !s.items.some((x) => sameThing(x.category, x.label) === sameThing(i.kind, i.label))) s.items.push({ id: `sug${n += 1}`, category: i.kind, label: i.label }); }
    return ok(view(id));
  }
  async function schedule(id, method, act, b) {
    const p = plan(id); const dates = rec[`/api/projects/${id}`].project.dates;
    if (method === 'GET') return ok({ plan: copy(p), scenes: shots(id), sheets: await sheets(id), callsOn: on(id, 'calls'), dates: { start: dates.shootStart || '', end: dates.shootEnd || '' }, canEdit: true, canSetDays: true });
    if (method === 'PUT') { if (b.baseVersion !== p.version) return ok({ error: 'Someone else changed the schedule while you were working on it.', code: 'conflict', plan: copy(p) }, 409); const next = { ...p, ...cleanSchedule(b), version: p.version + 1, updatedAt: new Date().toISOString(), updatedByName: rec['/api/me'].user.name }; plans.set(id, next); return ok({ ok: true, plan: copy(next) }); }
    if (act === 'dates') { const s = spanOf(p.days.filter((d) => d.scenes.length)); if (!s) return ok({ error: 'Give the days a date first.' }, 400); Object.assign(dates, { shootStart: s.start, shootEnd: s.end }); for (const r of Object.values(rec)) for (const x of r.projects ?? []) if (x.id === id) x.dates = dates; return ok({ ok: true, dates: s }); }
    const all = shots(id); const laid = laidOut(p.days, all).days; const d = laid.find((x) => x.id === b.day); if (!d?.list.length) return ok({ error: 'Put a scene on that day first.' }, 400);
    const was = (await sheets(id)).find((s) => s.day_number === d.n || (d.date && s.shoot_date === d.date)); if (was) return ok({ error: `Day ${was.day_number} already has a call sheet. Change it there, so nothing on it is lost.`, code: 'has_sheet', id: was.id }, 409);
    const made = await (await calls('POST', `/api/projects/${id}/callsheets`, {})).json(); await calls('PATCH', `/api/callsheets/${made.id}`, { data: sheetFrom(d.list, all), date: d.date, totalDays: laid.length }); return ok({ id: made.id });
  }
  return (method, path, b) => { const m = /^\/api\/projects\/([^/]+)\/(breakdown|schedule)(?:\/(dates|sheet))?$/.exec(path); if (!m || !rec[`/api/projects/${m[1]}`]) return null; return m[2] === 'breakdown' ? breakdown(m[1], method, b) : schedule(m[1], method, m[3], b); };
}
