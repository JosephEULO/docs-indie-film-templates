// Call Sheets in the React Native preview: days, what's on them, who was sent a link, opened it and confirmed, templates, texts, weather
// and the production report all stay as you leave them while the page is open. Each person's sample link really opens as them.
import { cleanSheetData, DEFAULT_DATA } from '../worker/src/modules/production.js';
import { SIGNED_STATUSES } from '../worker/src/delivery.js';
import { callFor, changesFor, copyDay, isOff, missing, MORE, whatChanged } from '../web/src/lib/callPlus.js';
import { dayCount } from '../web/src/lib/slate.js';
import { addSwitch } from './info.js';

const now = () => new Date().toISOString();
export function makeCalls({ rec, ok, copy, people, places = () => [], takes = () => [] }) {
  addSwitch(rec, 'cs_plus', 'Fuller call sheets');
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
  // Day 1 is filled in the fuller way, so there's something to look at on every tab of the phone page.
  const first = [...days.values()][0]; if (first) { const who = (re) => people(first.project).find((p) => re.test(p.name))?.id;
    Object.assign(first.data, { more: { ...copy(MORE), quote: { text: 'Everyone goes home safe, and somebody gets the last dumpling.', by: 'Sam' }, banners: [{ id: 'b1', text: 'Heavy coats between takes. It\'s cold behind the diner.', tone: 'blue' }], safety: ['Tape down every cable people walk over.', 'Speak up if something feels unsafe. Anyone can stop the shoot.', 'If you\'ve been awake too long to drive, tell the producer and we\'ll get you home.'],
      people: { ...(who(/Rhea/) && { [who(/Rhea/)]: { status: 'work', call: null, pickup: 930, makeup: 975, rehearse: null, onset: 1050, note: 'Bring the red scarf. We picked up a spare in case it rains on it.' } }) }, extras: [{ id: 'e1', what: 'Diner customers', count: 6, at: 1020, ready: null, where: 'St. Mark\'s hall', note: 'Dark coats, no logos' }], guests: [{ id: 'g1', name: 'Dee', as: 'Owns the diner', at: 1000, note: '' }],
      files: [{ id: 'f1', name: 'Parking map', link: 'https://example.com/parking-map', who: 'all' }, { id: 'f2', name: 'Lighting plan', link: 'https://example.com/lighting', who: 'crew' }], help: [{ id: 'h1', name: 'Sam Rivera', as: 'Producer', phone: '+1 555 555 0140' }], spots: ['p-hold'], er: { ok: { by: 'Sam Rivera', at: now(), text: first.data.hospital, for: first.data.location } }, sides: true } });
    first.data.schedule = first.data.schedule.map((r) => (r.meal ? { ...r, len: 45, heads: 12, place: 'St. Mark\'s hall' } : r)); }
  const answers = new Map(); const shares = new Set(['team:' + me.id]); const no1 = (d, id) => answers.get(`${d.id}:${id}`) ?? null;
  const payload = (d) => {
    const plus = on(d, 'cs_plus'); const all = people(d.project); const signed = all.filter((p) => SIGNED_STATUSES.includes(p.status)); const data = { ...d.data }; if (plus) data.more = { ...MORE, ...data.more }; else delete data.more; const here = signed.filter((p) => !isOff(data, p.id)); const p = film(d.project); const line = ({ kind, id, name, role, department }) => ({ id, kind, name, role, department: department || 'Crew' });
    const next = plus && d.shoot_date && [...list(d.project)].filter((z) => z.shoot_date > d.shoot_date).sort((a, b) => a.shoot_date.localeCompare(b.shoot_date))[0]; const used = new Set(data.schedule.filter((r) => r.scene && !r.meal).map((r) => r.scene));
    return copy({
      sheet: { id: d.id, dayNumber: d.day_number, totalDays: d.total_days, date: d.shoot_date, status: d.status, version: d.version, publishedAt: d.published_at }, project: { id: p.id, title: p.title }, data, team,
      ...(plus && { idle: signed.filter((x) => isOff(data, x.id)).map(line), places: places(d.project, data.more.spots), next: next ? { dayNumber: next.day_number, date: next.shoot_date, location: next.data.location, scenes: [...new Set(next.data.schedule.filter((r) => r.scene && !r.meal).map((r) => r.scene))] } : null, sides: data.more.sides ? (rec[`/api/projects/${d.project}/script`]?.scenes ?? []).filter((s) => used.has(s.number) && s.body).map(({ number, heading, body }) => ({ number, heading, body })) : [] }),
      cast: here.filter((x) => x.kind === 'actor').map((x, i) => ({ id: x.id, no: i + 1, name: x.name, character: x.role, offset: x.callOffset })), crew: here.filter((x) => x.kind === 'crew').map((x) => ({ id: x.id, name: x.name, role: x.role, department: x.department || 'Crew', offset: x.callOffset })),
      waiting: all.filter((x) => !signed.includes(x)).map((x) => ({ name: x.name, kind: x.kind, role: x.role, status: x.status })),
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
      cast: p.cast.map((x) => ({ id: x.id, name: x.name, role: x.character, call: callFor(x, p.data) })), crew: p.crew.map((x) => ({ id: x.id, name: x.name, role: x.role, department: x.department, call: callFor(x, p.data, p.data.precalls[x.department] || 0) })), slate: dayCount(takes(d.project), d.id), ...(before(d) && { before: before(d) }) };
  };
  const before = (d) => { const rows = list(d.project).filter((z) => z.day_number < d.day_number && z.report?.status === 'locked').map((z) => z.report.actuals); return rows.length ? { days: rows.length, scenes: [...new Set(rows.flatMap((a) => a.scenes.filter((s) => s.status === 'complete').map((s) => s.number)))], pages: rows.reduce((t, a) => t + (a.pagesShot || 0), 0), setups: rows.reduce((t, a) => t + (a.setupsCompleted || 0), 0) } : null; };
  /** What someone on the sheet opens: the copy that went out, with their own part of it. */
  const sentOf = (d) => (d.sent ??= d.version > 0 ? { payload: payload(d), changes: [] } : null);
  const page = (d, id, r, test) => {
    const plus = on(d, 'cs_plus'); const { waiting, idle, ...p } = copy(test ? payload(d) : sentOf(d).payload); if (!plus) delete p.data.more; const x = [...p.cast, ...p.crew].find((y) => y.id === id); const name = x?.name ?? p.team.find((t) => `team:${t.id}` === id)?.name; if (!name) return no(`You're not on the newest call sheet for day ${d.day_number}. Ask the producer if that's right.`, 404, 'off_sheet');   // eslint-disable-line no-unused-vars
    const all = people(d.project); const contacts = {}; for (const k of shares) { const y = all.find((z) => z.id === k); if (y && !y.isMinor) contacts[k] = { phone: y.phone || '+1 555 555 0143', email: y.email }; else if (k === `team:${me.id}`) contacts[k] = { phone: '+1 555 555 0140', email: me.email }; }
    return ok({ ...p, you: { name, personId: id, confirmedAt: r?.confirmedAt ?? null, ...(plus && { kind: x?.character ? 'cast' : 'crew', changes: test ? [] : changesFor(sentOf(d).changes, id), declined: test ? null : no1(d, id), canShare: !all.find((z) => z.id === id)?.isMinor, shares: shares.has(id) }) }, confirmOn: on(d, 'cs_confirm'), weatherOn: on(d, 'cs_weather'), ...(plus && { plusOn: true, contacts }), ...(test && { test: true }) });
  };
  const plusState = (d) => {
    const p = payload(d); const all = people(d.project); const kept = sentOf(d); const changes = kept ? whatChanged(kept.payload, p) : [];
    const row = (id, name, kind, role, email, more) => { const r = d.got.find((z) => z.personId === id); const sent = Boolean(r && r.version === d.version); return { id, name, kind, role, email, why: email ? '' : 'No email address.', state: !r ? 'new' : sent ? 'sent' : 'old', version: r?.version ?? 0, sentAt: r?.sentAt ?? null, opened: sent ? r.firstViewedAt : null, confirmed: sent ? r.confirmedAt : null, declined: no1(d, id), ...more }; };
    const one = (x, kind, role) => { const y = all.find((z) => z.id === x.id); return row(x.id, x.name, kind, role, y?.email ?? '', { phone: y?.phone ?? '', call: callFor(x, p.data, kind === 'crew' ? p.data.precalls?.[x.department] || 0 : 0), ...(y?.isMinor && { minor: true, guardian: { name: y.guardianName, email: y.guardianEmail } }) }); };
    return copy({ list: [...p.cast.map((x) => one(x, 'cast', x.character)), ...p.crew.map((x) => one(x, 'crew', x.role)), ...p.team.map((t) => row(`team:${t.id}`, t.name, 'team', t.title, t.id === me.id ? me.email : 'team@example.com', { call: p.data.general }))], idle: p.idle, waiting: p.waiting, missing: missing(p), changes, canFix: Boolean(kept && changes.length && !changes.some((c) => c.big)), published: d.version > 0, version: d.version, publishedAt: d.published_at, emailReady: false, left: 0, failed: [], later: null });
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
    let m = /^\/api\/(me\/calls|c)\/([^/]+)(?:\/(confirm|answer|contact))?$/.exec(path);
    if (m) {
      const l = m[1] === 'c' ? links.get(m[2]) : null; const d = m[1] === 'c' ? l && days.get(l.day) : days.get(m[2]); const r = d && (l ? d.got.find((p) => p.personId === l.id) : own(d)); if (l?.test) return page(d, l.id, null, true);
      if (!r) return no(m[1] === 'c' ? 'This call sheet link isn\'t valid any more. Ask whoever sent it for a new one.' : 'That call sheet isn\'t one of yours.', 404); const key = `${d.id}:${r.personId}`;
      if (m[3] === 'confirm') { r.confirmedAt = now(); answers.delete(key); return ok({ ok: true }); }
      if (m[3] === 'answer') { if (String(b.reason ?? '').trim().length < 2) return no('Say why in a few words, so the producer can plan.'); r.confirmedAt = null; answers.set(key, { reason: b.reason.trim(), at: now() }); return ok({ ok: true, declined: answers.get(key) }); }
      if (m[3] === 'contact') { if (b.share) shares.add(r.personId); else shares.delete(r.personId); return ok({ ok: true, shares: Boolean(b.share) }); }
      r.viewCount += 1; r.firstViewedAt ??= now(); return page(d, r.personId, r);
    }
    m = /^\/api\/projects\/([^/]+)\/callsheets\/copy$/.exec(path);
    if (m) { const from = days.get(b.from); const had = list(m[1]); const data = copyDay(copy(from.data)); if (b.sameDay) data.more.unit = b.unit || 'Second unit'; const day = b.sameDay ? from.day_number : had.at(-1).day_number + 1; const id = `day-${++n}`; days.set(id, { id, project: m[1], day_number: day, total_days: Math.max(day, had.at(-1).total_days), shoot_date: b.date || (b.sameDay ? from.shoot_date : ''), status: 'draft', version: 0, published_at: null, data, got: [], report: null, events: [], texts: [] }); return ok({ id, dayNumber: day }); }
    m = /^\/api\/projects\/([^/]+)\/shoot-days$/.exec(path); if (m) { const mineOnes = list(m[1]).filter((d) => d.shoot_date); return ok({ days: mineOnes[1] && /Static/.test(film(m[1]).title) ? [{ projectId: 'other', title: 'Paper Boats', date: mineOnes[1].shoot_date, dayNumber: 1, general: 480, wrap: 1080, location: 'Pier 62, New York', both: ['Cal Ortiz'] }] : [] }); }
    m = /^\/api\/me\/work\/([^/]+)\/days$/.exec(path); if (m) { const out = []; for (const d of days.values()) { const k = d.version > 0 && sentOf(d).payload; const x = k && [...k.cast, ...k.crew].find((y) => y.id === m[1]); if (x) out.push({ id: d.id, dayNumber: d.day_number, date: d.shoot_date, unit: k.data.more?.unit ?? '', location: k.data.location, call: callFor(x, k.data, k.data.precalls?.[x.department] || 0), wrap: k.data.wrap, role: x.character ?? x.role, confirmed: Boolean(d.got.find((g) => g.personId === x.id)?.confirmedAt) }); } return ok({ days: out }); }
    m = /^\/api\/projects\/([^/]+)\/callsheets(\/from-template)?$/.exec(path);
    if (m) return method === 'GET' ? ok({ sheets: copy(list(m[1]).map(({ id, day_number, total_days, shoot_date, status, version, published_at, data }) => ({ id, day_number, total_days, shoot_date, status, version, published_at, unit: data.more?.unit ?? '' }))) }) : newDay(m[1], m[2] ? cleanSheetData(shape(kits.find((t) => t.id === b.templateId)), DEFAULT_DATA) : DEFAULT_DATA);
    m = /^\/api\/projects\/([^/]+)\/cs-templates$/.exec(path); if (m) return ok({ templates: copy(kits.map(kitLine)) });
    m = /^\/api\/cs-templates\/(.+)$/.exec(path);
    if (m) { const i = kits.findIndex((t) => t.id === m[1]); if (method === 'DELETE') kits.splice(i, 1); else { if (kits.some((t, j) => j !== i && t.name.toLowerCase() === b.name.toLowerCase())) return no(`This studio already has a template called "${b.name}".`, 409, 'name_taken'); kits[i].name = b.name; } return ok({ ok: true }); }
    m = /^\/api\/me\/work\/([^/]+)\/text-consent$/.exec(path);
    if (m) { if (method === 'GET') return ok({ optedIn: texts.has(m[1]), phone: texts.get(m[1]) ?? '', consentedAt: texts.has(m[1]) ? now() : null, withdrawnAt: null }); if (b.optIn && b.phone.replace(/\D/g, '').length < 10) return no('Add a mobile number that can get texts, with the country code if you\'re outside the US, like +1 555 555 0123.'); if (b.optIn) texts.set(m[1], b.phone); else texts.delete(m[1]); return ok({ ok: true }); }
    m = /^\/api\/callsheets\/([^/]+)(?:\/(.+))?$/.exec(path); const d = m && days.get(m[1]); if (!d) return null; const p = payload(d); const act = m[2];
    if (!act && method === 'GET') return ok({ ...p, recipients: d.got.map((r) => ({ person_id: r.personId, name: r.name, email: r.email, version: r.version, sent_at: r.sentAt, first_viewed_at: r.firstViewedAt, view_count: r.viewCount, confirmed_at: r.confirmedAt })), emailReady: false, confirmOn: on(d, 'cs_confirm'), smsOn: on(d, 'cs_sms'), reportOn: on(d, 'cs_report'), weatherOn: on(d, 'cs_weather'), templatesOn: on(d, 'cs_templates') });
    if (!act) { const { geo } = d.data; d.data = { ...cleanSheetData(b.data ?? {}, d.data), ...(geo && { geo }) }; if ('date' in b) d.shoot_date = b.date; if ('totalDays' in b) d.total_days = Math.max(d.day_number, Number(b.totalDays) || 1); return ok({ ok: true, data: copy(d.data) }); }
    if (act === 'plus') return on(d, 'cs_plus') ? ok(plusState(d)) : no('This part of the app is switched off.', 403, 'module_off');
    if (act === 'hospitals') { if (!d.data.location) return no('Add the set location first.', 400, 'no_location'); return ok({ ok: true, near: 'Bowery, New York', exact: true, state: 'NY', hospitals: [{ name: 'Sample General Hospital', address: '100 Example St, New York, NY 10013', phone: '(555) 555-0190', miles: 0.6 }, { name: 'Made-up Medical Center', address: '9 Sample Ave, New York, NY 10002', phone: '(555) 555-0191', miles: 1.2 }] }); }
    if (act === 'hospital-ok') { if ('text' in b) d.data.hospital = b.text; d.data.more = { ...MORE, ...d.data.more, er: { ok: { by: me.name, at: now(), text: d.data.hospital, for: d.data.location } } }; return ok({ ok: true, data: copy(d.data) }); }
    if (act === 'fix') { d.sent = { payload: p, changes: sentOf(d).changes }; return ok({ ok: true, ...plusState(d) }); }
    if (act === 'test') { const id = b.personId || p.cast[0]?.id || `team:${me.id}`; const t = `try${++n}`; links.set(t, { day: d.id, id, test: true }); return ok({ ok: true, link: `https://ifc-production.example/#/c/${t}`, name: [...p.cast, ...p.crew].find((x) => x.id === id)?.name ?? me.name }); }
    if (act === 'publish') {
      if (p.data.more) { const stop = missing(p).filter((z) => z.stop); if (stop.length) return no(stop.map((z) => z.text).join(' '), 400, 'not_ready'); } const was = sentOf(d);
      d.version += 1; d.status = 'published'; d.published_at = now(); const to = [...p.cast, ...p.crew, ...p.team.map((t) => ({ ...t, id: `team:${t.id}` }))].filter((x) => !b.only || b.only.includes(x.id)); const old = d.got; for (const x of to) answers.delete(`${d.id}:${x.id}`); const fresh = payload(d); d.sent = { payload: fresh, changes: fresh.data.more ? whatChanged(was?.payload, fresh) : [] };
      d.got = [...old.filter((o) => !to.some((x) => x.id === o.personId)), ...to.map((x) => ({ personId: x.id, name: x.name, email: '', version: d.version, sentAt: now(), firstViewedAt: null, viewCount: 0, confirmedAt: null, sends: [...(old.find((o) => o.personId === x.id)?.sends ?? []), { version: d.version, kind: 'publish', channel: 'link', at: now() }] }))];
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
  answer.days = list;
  /** Every dated day of a project, as the dashboard lists it. */
  answer.mine = (projectId) => list(projectId).filter((d) => d.shoot_date).map((d) => {
    const r = own(d); const p = payload(d); const line = r && [...p.cast, ...p.crew].find((x) => x.id === r.personId); const sent = d.status === 'published'; const pre = line?.department ? p.data.precalls?.[line.department] || 0 : 0;
    return { id: d.id, day: d.day_number, total: d.total_days, date: d.shoot_date, sent, call: sent ? callFor(line ?? { id: '' }, p.data, pre) : null, as: line ? line.character ?? line.role : '', yours: Boolean(line), wrap: sent ? d.data.wrap : null, location: d.data.location, opens: Boolean(r), confirmed: r && on(d, 'cs_confirm') ? Boolean(r.confirmedAt) : null };
  });
  return answer;
}
