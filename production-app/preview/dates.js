// The dates board in the React Native preview. The dates it works out come from the server's own rules, read off the same sample cast,
// sheets and rights as every other screen, so sending a sheet or logging picture lock there changes the board here.
import { deliveryPlan } from '../worker/src/delivery.js';
import { autoDates, dateNeeds } from '../worker/src/dates.js';
import { cleanDate, cleanSteps, POST_STEPS } from '../web/src/lib/datesBoard.js';

const day = (n = 0) => { const d = new Date(Date.now() + n * 86400e3); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export function makeDates({ rec, studio, project, ok, copy, people, calls }) {
  const me = rec['/api/me'].user; const team = [{ id: me.id, name: me.name }, { id: 'jo', name: 'Jo Lindqvist' }]; const boards = new Map(); let n = 0; const no = (error, status = 400) => ok({ error }, status);
  const mods = [...Object.keys(rec).filter((k) => /^\/api\/projects\/[^/]+$/.test(k) && rec[k].modules).map((k) => rec[k].modules)]; for (const m of mods) if (!m.some((x) => x.id === 'dates_board')) m.push({ id: 'dates_board', label: 'Dates board', phase: 'phase2', appOn: true, on: true });
  const admin = rec['/api/admin']; if (!admin.modules.some((m) => m.id === 'dates_board')) admin.modules.push({ id: 'dates_board', label: 'Dates board', phase: 'phase2', enabled: true });
  const card = (b) => ({ id: `d${++n}`, title: '', due: null, page: 'prep', note: '', who: null, remind: 7, step: null, state: 'todo', doneOn: null, ...b }); const label = Object.fromEntries(POST_STEPS);
  const step = (k, due) => card({ step: k, title: label[k], page: 'post', due });
  boards.set(project, [
    card({ title: 'Apply for the street permit', due: day(-2), who: me.id, note: 'The city wants two weeks. The form is in the locations folder.' }), card({ title: 'Lock the diner for the 16th', due: day(2), who: 'jo', state: 'doing' }), card({ title: 'Costume fitting with Cal', due: day(6), who: me.id, remind: 3 }),
    card({ title: 'Book the sound cart', due: day(12), page: 'shoot' }), card({ title: 'Ask Lena about the score', page: 'post' }), card({ title: 'Send the script to the insurer', due: day(-9), who: me.id, page: 'story', state: 'done', doneOn: day(-10) }),
    step('assembly', '2027-02-05'), step('edit', '2027-03-05'), step('color', '2027-04-12'), step('sound', '2027-04-30'),
  ]);
  const of = (id) => { if (!boards.has(id)) boards.set(id, []); return boards.get(id); }; const on = (id, m) => rec[`/api/projects/${id}`]?.modules.find((x) => x.id === m)?.on;
  const auto = (id, all) => {
    const p = rec[`/api/projects/${id}`].project; const x = { settings: JSON.stringify(p.settings ?? {}) }; const events = people.events(id);
    const cast = all && on(id, 'cast') ? people.on(id).map((r) => { const row = { name: r.name, kind: r.kind, status: r.status, side_status: r.side_status, delivery: r.delivery }; return { row, plan: deliveryPlan(row, x, events, r.deliveries, day()) }; }) : [];
    return autoDates({ project: x, dates: p.dates ?? {}, events, people: cast, today: day(), rights: on(id, 'cot') ? rec[`/api/projects/${id}/cot`]?.items ?? [] : [], sheets: all && on(id, 'calls') ? calls.mine(id).map((d) => ({ id: d.id, day_number: d.day, shoot_date: d.date, status: d.sent ? 'published' : 'draft' })) : [] });
  };
  function answer(method, path, b) {
    let m = /^\/api\/projects\/([^/]+)$/.exec(path);
    if (m && method === 'PATCH' && b.dates) { const p = rec[path].project; p.dates = Object.fromEntries(Object.entries({ ...p.dates, ...b.dates }).filter(([, v]) => v)); for (const s of rec[`/api/studios/${studio}`].projects) if (s.id === p.id) s.dates = p.dates; return ok({ ok: true }); }
    m = /^\/api\/projects\/([^/]+)\/dates(\/post)?$/.exec(path);
    if (m) {
      const id = m[1]; const list = of(id); const p = rec[`/api/projects/${id}`].project;
      try {
        if (method === 'GET') return ok(copy({ cards: [...list.map((d) => ({ ...d, whoName: team.find((t) => t.id === d.who)?.name ?? '' })), ...auto(id, true)], days: p.dates ?? {}, team, canEdit: true, canSetDays: true }));
        if (m[2]) { for (const [k, due] of Object.entries(cleanSteps(b.days))) { if (k === 'lock') { if (due) p.dates.lock = due; else delete p.dates.lock; continue; } const at = list.findIndex((d) => d.step === k); if (!due) { if (at >= 0) list.splice(at, 1); } else if (at >= 0) list[at].due = due; else list.push(step(k, due)); } return ok({ ok: true }); }
        const d = card(cleanDate({ title: '', ...b })); if (d.state === 'done') d.doneOn = day(); list.push(d); return ok({ id: d.id });
      } catch (e) { return no(e.message); }
    }
    m = /^\/api\/dates\/([^/]+)$/.exec(path); if (!m) return null;
    const list = [...boards.values()].find((l) => l.some((d) => d.id === m[1])); const d = list?.find((z) => z.id === m[1]); if (!d) return no('That date isn\'t on the board any more.', 404);
    if (method === 'DELETE') { list.splice(list.indexOf(d), 1); return ok({ ok: true }); }
    try { const c = cleanDate(b); if ('state' in c && c.state !== d.state) d.doneOn = c.state === 'done' ? day() : null; Object.assign(d, c); return ok({ ok: true }); } catch (e) { return no(e.message); }
  }
  /** What the dashboard asks for, one project at a time. */
  answer.needs = (id) => (on(id, 'dates_board') ? dateNeeds({ cards: [...of(id), ...auto(id)], me: me.id, run: true, today: day() }) : []);
  return answer;
}
