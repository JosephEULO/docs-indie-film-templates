// Call Sheets in the React Native preview: days, what's on them, who was sent a link, opened it and confirmed, templates, texts, weather
// and the production report all stay as you leave them while the page is open. Each person's sample link really opens as them.
import { cleanSheetData, DEFAULT_DATA } from '../worker/src/modules/production.js';
import { SIGNED_STATUSES } from '../worker/src/delivery.js';

const now = () => new Date().toISOString();
export function makeCalls({ rec, ok, copy, people }) {
  const days = new Map(); const links = new Map(); let n = 0; const no = (error, status = 400, code) => ok({ error, code }, status); const list = (p) => [...days.values()].filter((d) => d.project === p).sort((a, b) => a.day_number - b.day_number);
  const kits = []; const texts = new Map(); const film = (id) => rec[`/api/projects/${id}`]?.project; const me = rec['/api/me'].user; const team = [];
  for (const k of Object.keys(rec)) {
    const m = /^\/api\/projects\/([^/]+)\/callsheets$/.exec(k); if (!m) continue;
    for (const s of rec[k].sheets) { const full = rec[`/api/callsheets/${s.id}`]; const seen = rec[`/api/callsheets/${s.id}/confirmations`]?.recipients ?? []; const report = rec[`/api/callsheets/${s.id}/report`];
      if (!team.length) team.push(...full.team);
      days.set(s.id, { ...s, project: m[1], data: copy(full.data), got: copy(seen), report: report ? { ...copy(report.report), planned: null } : null, events: [], texts: [] }); }
    for (const t of rec[`/api/projects/${m[1]}/cs-templates`]?.templates ?? []) { const d = list(m[1])[0]?.data; kits.push({ ...copy(t), data: copy(d ?? DEFAULT_DATA) }); }
  }
  const rhea = [...days.values()][0]?.got.find((p) => /Rhea/.test(p.name))?.personId; if (rhea) links.set('sample', { day: [...days.keys()][0], id: rhea, version: 1 });
  const payload = (d) => {
    const all = people(d.project); const on = all.filter((p) => SIGNED_STATUSES.includes(p.status)); const p = film(d.project);
    return copy({
      sheet: { id: d.id, dayNumber: d.day_number, totalDays: d.total_days, date: d.shoot_date, status: d.status, version: d.version, publishedAt: d.published_at }, project: { id: p.id, title: p.title }, data: d.data, team,
      cast: on.filter((x) => x.kind === 'actor').map((x, i) => ({ id: x.id, no: i + 1, name: x.name, character: x.role, offset: x.callOffset })), crew: on.filter((x) => x.kind === 'crew').map((x) => ({ id: x.id, name: x.name, role: x.role, department: x.department || 'Crew', offset: x.callOffset })),
      waiting: all.filter((x) => !on.includes(x)).map((x) => ({ name: x.name, kind: x.kind, role: x.role, status: x.status })),
      setups: (rec[`/api/projects/${d.project}/shots`]?.setups ?? []).filter((s) => s.day_id === d.id).map(({ letter, scene_number, description, est_minutes }) => ({ letter, scene_number, description, est_minutes })),
      scenes: (rec[`/api/projects/${d.project}/script`]?.scenes ?? []).map(({ number, heading, eighths, characters, summary }) => ({ number, heading, eighths, characters, summary })),
    });
  };
  const on = (d, id) => Boolean(rec[`/api/projects/${d.project}`]?.modules.find((m) => m.id === id)?.on);
  const linkFor = (d, id) => { const t = `${id.replace(/\W/g, '').slice(-6)}${++n}`; links.set(t, { day: d.id, id, version: d.version }); return `https://ifc-production.example/#/c/${t}`; };
  const planned = (d) => {
    const p = payload(d); const nums = [...new Set([...d.data.schedule.filter((r) => r.scene && !r.meal).map((r) => r.scene), ...p.setups.map((s) => s.scene_number).filter(Boolean)])]; const scenes = nums.map((x) => { const s = p.scenes.find((y) => y.number === x); return { number: x, heading: s?.heading ?? '', eighths: s?.eighths ?? 0 }; });
    const setups = (rec[`/api/projects/${d.project}/shots`]?.setups ?? []).filter((s) => s.day_id === d.id).map((s) => ({ letter: s.letter, scene: s.scene_number, description: s.description, shots: s.shots.length, done: s.shots.filter((h) => h.done).length })); const sum = (k) => setups.reduce((t, s) => t + s[k], 0);
    return { title: p.project.title, date: d.shoot_date, dayNumber: d.day_number, totalDays: d.total_days, version: d.version, general: d.data.general, shooting: d.data.shooting, wrap: d.data.wrap, location: d.data.location, scenes, plannedEighths: scenes.reduce((t, s) => t + s.eighths, 0), setups, shotsPlanned: sum('shots'), shotsDone: sum('done'),
      cast: p.cast.map((x) => ({ id: x.id, name: x.name, role: x.character, call: d.data.general + (x.offset || 0) })), crew: p.crew.map((x) => ({ id: x.id, name: x.name, role: x.role, department: x.department, call: d.data.general - (d.data.precalls[x.department] || 0) + (x.offset || 0) })) };
  };
  const EMPTY = { firstShot: null, meals: [], cameraWrap: null, lastOut: null, scenes: [], pagesShot: null, setupsCompleted: null, people: [], injury: false, incidents: '', notes: '' };
  const report = (d) => {
    const locked = d.report?.status === 'locked'; const p = locked ? d.report.planned : planned(d); const a = { ...EMPTY, ...d.report?.actuals }; const keep = (had, want, key, make) => [...want.map((w) => had.find((h) => h[key] === w[key]) ?? make(w)), ...had.filter((h) => !want.some((w) => w[key] === h[key]))];
    if (!locked) { a.scenes = keep(a.scenes, p.scenes, 'number', (s) => ({ number: s.number, status: '', note: '' })); a.people = keep(a.people, [...p.cast, ...p.crew], 'id', (x) => ({ id: x.id, name: x.name, status: 'present', note: '' })); }
    return copy({ report: { exists: Boolean(d.report?.updatedAt), status: d.report?.status ?? 'draft', lockedAt: d.report?.lockedAt ?? null, updatedAt: d.report?.updatedAt ?? null, actuals: a }, planned: p, events: d.events });
  };
  const newDay = (project, data) => { const had = list(project); const day = (had.at(-1)?.day_number ?? 0) + 1; const id = `day-${++n}`; days.set(id, { id, project, day_number: day, total_days: Math.max(day, had.at(-1)?.total_days ?? 1), shoot_date: '', status: 'draft', version: 0, published_at: null, data: copy(data), got: [], report: null, events: [], texts: [] }); return ok({ id, dayNumber: day }); };
  const shape = (t) => { const { layout, hidden, notes, precalls, banner, walkie, general, shooting, wrap, schedule } = t.data; return { layout, hidden, notes, precalls, banner, walkie, general, shooting, wrap, schedule: schedule.map((r) => ({ ...r, scene: '', setups: '', text: r.meal ? r.text : '' })) }; };
  const kitLine = ({ data, ...t }) => ({ ...t, general: data.general, scheduleRows: data.schedule.length, notes: Object.values(data.notes).filter(Boolean).length });
  const textState = (d) => { const p = payload(d); const all = [...p.cast, ...p.crew]; const yes = (x) => texts.has(x.id) || x.name === 'Cal Ortiz'; return { providerReady: false, published: d.version > 0, version: d.version, optedIn: all.filter(yes).map((x) => x.name), notOptedIn: all.filter((x) => !yes(x)).map((x) => x.name), texts: copy(d.texts) }; };
  const queue = (d) => { const p = payload(d); let q = 0; for (const x of [...p.cast, ...p.crew]) if ((texts.has(x.id) || x.name === 'Cal Ortiz') && !d.texts.some((t) => t.personId === x.id && t.version === d.version)) { q += 1; d.texts.unshift({ id: ++n, personId: x.id, name: x.name, phone: texts.get(x.id) ?? '+1 555 555 0142', body: '', version: d.version, status: 'queued', error: null }); } return q; };

  // Sam's own copy: their line as cast or crew when they've signed, or the studio team's copy.
  const own = (d) => { const mine = people(d.project).filter((p) => p.user === me.id && SIGNED_STATUSES.includes(p.status)).map((p) => p.id); const got = d.got.filter((r) => r.version === d.version && d.version > 0); return got.find((r) => mine.includes(r.personId)) ?? got.find((r) => r.personId === `team:${me.id}`); };
  function answer(method, path, b) {
    let m = /^\/api\/me\/calls\/([^/]+)(\/confirm)?$/.exec(path);
    if (m) { const d = days.get(m[1]); const r = d && own(d); if (!r) return no('That call sheet isn\'t one of yours.', 404); if (m[2]) { r.confirmedAt = now(); return ok({ ok: true }); } r.viewCount += 1; r.firstViewedAt ??= now(); const { waiting, ...p } = payload(d); return ok({ ...p, you: { name: r.name, personId: r.personId, confirmedAt: r.confirmedAt }, confirmOn: on(d, 'cs_confirm'), weatherOn: on(d, 'cs_weather') }); }   // eslint-disable-line no-unused-vars
    m = /^\/api\/c\/([^/]+)(\/confirm)?$/.exec(path);
    if (m) {
      const l = links.get(m[1]); const d = l && days.get(l.day); const r = d?.got.find((p) => p.personId === l.id && p.version === l.version); if (!r || l.version !== d.version) return no('This call sheet link isn\'t valid any more. A newer version may have been sent.', 404);
      if (m[2]) { r.confirmedAt = now(); return ok({ ok: true }); }
      r.viewCount += 1; r.firstViewedAt ??= now(); const { waiting, ...p } = payload(d); return ok({ ...p, you: { name: r.name, personId: r.personId, confirmedAt: r.confirmedAt }, confirmOn: on(d, 'cs_confirm'), weatherOn: on(d, 'cs_weather') });   // eslint-disable-line no-unused-vars
    }
    m = /^\/api\/projects\/([^/]+)\/callsheets(\/from-template)?$/.exec(path);
    if (m) return method === 'GET' ? ok({ sheets: copy(list(m[1]).map(({ id, day_number, total_days, shoot_date, status, version, published_at }) => ({ id, day_number, total_days, shoot_date, status, version, published_at }))) }) : newDay(m[1], m[2] ? cleanSheetData(shape(kits.find((t) => t.id === b.templateId)), DEFAULT_DATA) : DEFAULT_DATA);
    m = /^\/api\/projects\/([^/]+)\/cs-templates$/.exec(path); if (m) return ok({ templates: copy(kits.map(kitLine)) });
    m = /^\/api\/cs-templates\/(.+)$/.exec(path);
    if (m) { const i = kits.findIndex((t) => t.id === m[1]); if (method === 'DELETE') kits.splice(i, 1); else { if (kits.some((t, j) => j !== i && t.name.toLowerCase() === b.name.toLowerCase())) return no(`This studio already has a template called "${b.name}".`, 409, 'name_taken'); kits[i].name = b.name; } return ok({ ok: true }); }
    m = /^\/api\/me\/work\/([^/]+)\/text-consent$/.exec(path);
    if (m) { if (method === 'GET') return ok({ optedIn: texts.has(m[1]), phone: texts.get(m[1]) ?? '', consentedAt: texts.has(m[1]) ? now() : null, withdrawnAt: null }); if (b.optIn && b.phone.replace(/\D/g, '').length < 10) return no('Add a mobile number that can get texts, with the country code if you\'re outside the US, like +1 555 555 0123.'); if (b.optIn) texts.set(m[1], b.phone); else texts.delete(m[1]); return ok({ ok: true }); }
    m = /^\/api\/callsheets\/([^/]+)(?:\/(.+))?$/.exec(path); const d = m && days.get(m[1]); if (!d) return null; const p = payload(d); const act = m[2];
    if (!act && method === 'GET') return ok({ ...p, recipients: d.got.map((r) => ({ person_id: r.personId, name: r.name, email: r.email, version: r.version, sent_at: r.sentAt, first_viewed_at: r.firstViewedAt, view_count: r.viewCount, confirmed_at: r.confirmedAt })), emailReady: false, confirmOn: on(d, 'cs_confirm'), smsOn: on(d, 'cs_sms'), reportOn: on(d, 'cs_report'), weatherOn: on(d, 'cs_weather'), templatesOn: on(d, 'cs_templates') });
    if (!act) { const { geo } = d.data; d.data = { ...cleanSheetData(b.data ?? {}, d.data), ...(geo && { geo }) }; if ('date' in b) d.shoot_date = b.date; if ('totalDays' in b) d.total_days = Math.max(d.day_number, Number(b.totalDays) || 1); return ok({ ok: true, data: copy(d.data) }); }
    if (act === 'publish') {
      d.version += 1; d.status = 'published'; d.published_at = now(); const to = [...p.cast, ...p.crew, ...p.team.map((t) => ({ ...t, id: `team:${t.id}` }))]; const old = d.got;
      d.got = to.map((x) => ({ personId: x.id, name: x.name, email: '', version: d.version, sentAt: now(), firstViewedAt: null, viewCount: 0, confirmedAt: null, sends: [...(old.find((o) => o.personId === x.id)?.sends ?? []), { version: d.version, kind: 'publish', channel: 'link', at: now() }] }));
      return ok({ ok: true, version: d.version, sent: to.length, emailed: false, leftOff: p.waiting.length, links: to.map((x) => ({ name: x.name, link: linkFor(d, x.id) })), ...(on(d, 'cs_sms') && { texts: { queued: queue(d), sent: 0, providerReady: false } }) });
    }
    if (act === 'confirmations') return ok({ published: d.version > 0, version: d.version, emailReady: false, recipients: copy(d.got), counts: { total: d.got.length, opened: d.got.filter((r) => r.firstViewedAt).length, confirmed: d.got.filter((r) => r.confirmedAt).length } });
    if (act === 'resend') { const to = d.got.filter((r) => !(b.who === 'unopened' ? r.firstViewedAt : r.confirmedAt)); for (const r of to) r.sends.push({ version: d.version, kind: `resend_${b.who}`, channel: 'link', at: now() }); return ok({ ok: true, resent: to.length, emailed: false, links: to.map((r) => ({ name: r.name, link: linkFor(d, r.personId) })) }); }
    if (act === 'texts') { if (method === 'GET') return ok(textState(d)); const queued = queue(d); return ok({ ok: true, queued, sent: 0, ...textState(d) }); }
    if (act === 'weather') { const geo = { place: d.data.location, mapUrl: `https://www.openstreetmap.org/search?query=${encodeURIComponent(d.data.location)}`, forLocation: d.data.location, date: d.shoot_date }; Object.assign(d.data, { weather: 'Light rain, high 41°F, low 33°F', sunrise: '7:16 AM', sunset: '4:54 PM', geo }); return ok({ ok: true, weather: d.data.weather, sunrise: d.data.sunrise, sunset: d.data.sunset, geo, place: geo.place, message: 'This is made-up weather for the sample.' }); }
    if (act === 'templates') { const had = kits.find((t) => t.name.toLowerCase() === b.name.toLowerCase()); if (had && !b.replace) return no('The studio already has a template with that name.', 409, 'name_taken'); if (had) had.data = copy(d.data); else kits.push({ id: `kit-${++n}`, name: b.name, data: copy(d.data) }); return ok({ ok: true }); }
    if (act === 'apply-template') { d.data = cleanSheetData(shape(kits.find((t) => t.id === b.templateId)), d.data); return ok({ ok: true, data: copy(d.data) }); }
    if (act === 'report') { if (method === 'PUT') d.report = { status: 'draft', updatedAt: now(), actuals: b.actuals }; return ok(report(d)); }
    if (act === 'report/lock') { const r = report(d); d.report = { status: 'locked', lockedAt: now(), updatedAt: now(), actuals: r.report.actuals, planned: r.planned }; d.events.push({ action: 'locked', reason: '', by_name: me.name, at: now() }); return ok(report(d)); }
    if (act === 'report/unlock') { d.report = { ...d.report, status: 'draft', lockedAt: null, planned: null }; d.events.push({ action: 'unlocked', reason: b.reason, by_name: me.name, at: now() }); return ok(report(d)); }
    return null;
  }
  /** Every dated day of a project, as the dashboard lists it. */
  answer.mine = (projectId) => list(projectId).filter((d) => d.shoot_date).map((d) => {
    const r = own(d); const p = payload(d); const line = r && [...p.cast, ...p.crew].find((x) => x.id === r.personId); const sent = d.status === 'published'; const pre = line?.department ? d.data.precalls?.[line.department] || 0 : 0;
    return { id: d.id, day: d.day_number, total: d.total_days, date: d.shoot_date, sent, call: sent ? d.data.general - pre + (line?.offset ?? 0) : null, as: line ? line.character ?? line.role : '', yours: Boolean(line), wrap: sent ? d.data.wrap : null, location: d.data.location, opens: Boolean(r), confirmed: r && on(d, 'cs_confirm') ? Boolean(r.confirmedAt) : null };
  });
  return answer;
}
