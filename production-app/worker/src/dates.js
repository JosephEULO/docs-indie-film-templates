// The dates a project already has, as cards for the dates board: its own days, call sheets still to go out, copies owed to cast and
// crew, and rights that run out. Read from where they're kept and never stored again, so moving the day there moves it here.
// Kept apart from the database so the preview uses the same rules.
import { deliverySetting, SIGNED_STATUSES } from './delivery.js';
import { clockWords, nameOf, nextDeadline } from '../../web/src/lib/festivals.js';

const add = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
const firstOf = (events, kind) => events.filter((e) => e.kind === kind).map((e) => e.happened_on).sort()[0] ?? null;

/** `people` each carry { row, plan }: their database row and their delivery plan. A list left out is a module that's off. */
export function autoDates({ project, dates = {}, events = [], people = [], sheets = [], rights = [], festivals = [], delivery = [], sends = [], money = [], today }) {
  const out = []; const put = (auto, page, due, more = {}) => out.push({ id: `~${auto}${more.key ? `:${more.key}` : ''}`, auto, page, due: due || null, state: 'todo', doneOn: null, remind: 7, ...more });
  // A day that simply arrives is done once it has passed.
  if (dates.prep) put('prep', 'prep', dates.prep, { passes: true });
  if (dates.shootStart) put('shoot_start', 'shoot', dates.shootStart, { passes: true, remind: 14 });
  if (dates.shootEnd && dates.shootEnd !== dates.shootStart) put('shoot_end', 'shoot', dates.shootEnd, { passes: true });
  const locked = firstOf(events, 'picture_lock'); const released = firstOf(events, 'release'); const happened = (on) => (on ? { state: 'done', doneOn: on } : {});
  if (dates.lock || locked || dates.shootStart) put('lock', 'post', dates.lock, happened(locked));
  if (dates.release || released) put('release', 'delivery', dates.release, { remind: 30, ...happened(released) });
  for (const s of sheets) if (s.status !== 'published' && s.shoot_date >= today) put('sheet', 'shoot', add(s.shoot_date, -1), { key: s.id, opens: s.id, n: s.day_number, on: s.shoot_date, remind: 3 });

  // Copies that go out together are one card. With no day yet, it says what the count starts from, and where that would land.
  const groups = new Map();
  for (const { row, plan } of people) {
    if (!SIGNED_STATUSES.includes(row.status)) continue; const s = deliverySetting(row, project);
    for (const i of plan.items) {
      if (!i.due && plan.notReleasing) continue; const days = i.kind === 'scenes' ? s.scenesDays : s.fullDays; const from = i.kind !== 'scenes' && { picture_lock: dates.lock, release: dates.release }[s.fullTrigger];
      const key = [i.kind, row.kind, i.due ?? `${days} ${i.triggerLabel}`].join('|'); const g = groups.get(key) ?? { kind: i.kind, crew: row.kind === 'crew', due: i.due, waits: i.due ? null : { days, from: i.triggerLabel, maybe: from ? add(from, days) : null }, all: 0, owed: [], sent: [], left: i.daysLeft };
      g.all += 1; if (i.deliveredAt) g.sent.push(i.deliveredAt.slice(0, 10)); else g.owed.push(row.name); groups.set(key, g);
    }
  }
  for (const [key, g] of groups) put('copies', 'delivery', g.due, { key, what: g.kind, crew: g.crew, waits: g.waits, n: g.owed.length, names: g.owed.slice(0, 3), remind: 14, ...(g.owed.length ? { state: g.sent.length ? 'doing' : 'todo' } : { state: 'done', doneOn: g.sent.sort().at(-1), n: g.all }) });
  for (const r of rights) if (r.expires_on && ['received', 'signed'].includes(r.status)) put('right', 'delivery', r.expires_on, { key: r.id, opens: r.id, name: r.title, remind: 30 });
  // The festival run: the next deadline of each one not sent yet, the day an answer comes, the screenings, and what a yes asks for.
  for (const f of festivals) {
    const card = (what, id, due, more = {}) => put('festival', 'delivery', due, { key: `${f.id}:${id}`, what, opens: f.id, name: nameOf(f), ...more }); const next = !f.state && nextDeadline(f, today); if (next) card('deadline', next.id, next.on, { fee: next.fee, remind: 14 }); if (f.state === 'sent' && f.hears) card('hears', 'hears', f.hears, { passes: true, remind: 3 });
    if (f.state === 'in') { for (const s of f.shows) if (s.on) card('show', s.id, s.on, { passes: true, at: clockWords(s.at), venue: s.venue }); for (const a of f.asks) if (a.by) card('ask', a.id, a.by, { ask: a.name, ...(a.done && { state: 'done' }) }); }
  }
  // What has to be ready for distribution by a day somebody wrote down, and the day an offer needs its answer.
  for (const d of delivery) put('deliver', 'delivery', d.on, { key: d.key, what: d.what, opens: d.key, name: d.name, remind: d.what === 'offer' ? 7 : 14, ...(d.done && { state: 'done' }) });
  // The day a film is meant to go somewhere.
  for (const d of sends) put('send', 'delivery', d.on, { key: d.key, opens: d.key, name: d.name, ...(d.done && { state: 'done' }) });
  // A report promised to somebody, and the day a share of the profit comes up. Only producers are handed these.
  for (const d of money) put('money', 'delivery', d.on, { key: d.key, what: d.what, ...(d.what === 'report' && { opens: d.key }), name: d.name, n: d.n ?? 0, remind: 14 });
  return out;
}

/** What belongs on someone's dashboard: dates given to them, and the ones that are nobody's when they run the project. */
export function dateNeeds({ cards, me, run, today }) {
  const left = (due) => Math.round((Date.parse(`${due}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400e3);
  // Copies and call sheets have their own lines there already, and a day that only arrives asks nothing of anyone.
  return cards.filter((d) => d.due && d.state !== 'done' && !d.passes && !['copies', 'sheet'].includes(d.auto) && left(d.due) <= (d.remind ?? 7) && (d.who ? d.who === me : run))
    .sort((a, b) => (a.due < b.due ? -1 : 1)).map((d) => ({ kind: 'date', card: d.id, auto: d.auto ?? null, title: d.title ?? '', name: d.name ?? '', ...(d.what && { what: d.what, ask: d.ask }), due: d.due, late: d.due < today }));
}
