// Chain of Title in the React Native preview. The checks are the server's own, run on the sample's cast and crew as they are right now, so
// filling a blank, signing or marking something as checked changes what it says. Everything stays for as long as the page is open.
import { checkItem, checkPerson, DEFAULT_FIELDS, ITEM_CATEGORIES, ITEM_STATUSES } from '../worker/src/cotChecks.js';

const today = () => new Date().toISOString().slice(0, 10);
export function makeCot({ rec, project, ok, copy, people }) {
  let n = 0; const checked = new Map(); const no = (error, status = 400) => ok({ error }, status); const key = (id) => `/api/projects/${id}/cot`; const me = rec['/api/me'].user;
  const spare = people.on(project).find((p) => p.name === 'Dev Shah'); if (spare) Object.assign(spare.deal, { arbitrationRules: '', jurisdictionCounty: '' });   // two blanks to fill in, so there's a suggestion to try
  const { documents, templates } = rec[key(project)];   // the templates are the studio's, so every project shares one list
  const check = (r, id) => {
    const film = rec[`/api/projects/${id}`].project;
    const person = { ...r, deal: JSON.stringify(r.deal), profile: JSON.stringify(r.profile), is_minor: r.isMinor ? 1 : 0, guardian_name: r.guardianName, guardian_email: r.guardianEmail, union_status: r.unionStatus };
    const overrides = [...(checked.get(r.id) ?? new Map())].map(([check_key, o]) => ({ check_key, ...o })); const signatures = people.signatures(r.id);
    return { ...checkPerson({ person, project: { settings: JSON.stringify(film.settings ?? {}), dates: JSON.stringify(film.dates ?? {}) }, defaults: rec[key(id)].defaults, signatures, documents, overrides }), signatures };
  };
  const report = (id) => {
    const own = rec[key(id)]; const film = rec[`/api/projects/${id}`].project; const count = (list, of) => list.filter(of).length;
    const rows = people.on(id).map((r) => ({ id: r.id, name: r.name, kind: r.kind, role: r.role, status: r.status, isMinor: r.isMinor, guardianName: r.guardianName, legalName: r.profile?.legalName || '', ...check(r, id) }));
    const items = own.items.map((i) => ({ ...i, template_name: templates.find((t) => t.id === i.template_id)?.name ?? null, ...checkItem(i, today()) })).sort((a, b) => (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
    const notSigned = count(rows, (r) => r.stage !== 'signed'); const gaps = count(rows, (r) => r.state === 'gaps'); const openItems = count(items, (i) => i.state !== 'clear'); const sum = (k) => rows.reduce((t, r) => t + r[k], 0);
    return { defaults: own.defaults, people: rows, items, templates, categories: ITEM_CATEGORIES, statuses: ITEM_STATUSES, defaultFields: DEFAULT_FIELDS, documents, project: { id, title: film.title, dates: film.dates }, role: 'owner', asAdmin: false, generatedAt: new Date().toISOString(),
      summary: { people: rows.length, clear: count(rows, (r) => r.state === 'clear'), notSigned, gaps, blockers: sum('blockers'), warnings: sum('warnings'), items: items.length, openItems, expired: count(items, (i) => i.expired), expiringSoon: count(items, (i) => i.expiringSoon),
        fixes: rows.reduce((t, r) => t + count(r.issues, (i) => i.fix && !i.overridden && r.stage === 'not_signed'), 0), readyForDelivery: rows.length > 0 && !notSigned && !gaps && !openItems } };
  };
  const text = (v) => String(v ?? '').trim(); const link = (v) => !text(v) || /^https:\/\/\S{4,}$/.test(text(v)); const BAD = 'Use a full https:// link to the document.';
  const fields = (b) => ({ category: b.category, title: text(b.title), party: text(b.party), status: b.status, signed_on: b.signedOn || null, expires_on: b.expiresOn || null, terms: text(b.terms), link: text(b.link), note: text(b.note) });
  const all = () => Object.keys(rec).filter((k) => /^\/api\/projects\/[^/]+\/cot$/.test(k)).map((k) => rec[k]);
  // A memo with something that must be fixed doesn't go out, the same as on the server.
  people.gate = (r) => { if (!rec[`/api/projects/${r.project_id}`].modules.find((m) => m.id === 'cot')?.on) return ''; const o = check(r, r.project_id).issues.filter((i) => i.level === 'blocker' && !i.overridden); return o.length ? `Chain of Title found ${o.length === 1 ? 'a problem' : `${o.length} problems`} to fix before this memo goes out: ${o.map((i) => i.text).join(' ')}` : ''; };

  return function answer(method, path, b) {
    let m = /^\/api\/projects\/([^/]+)\/cot(?:\/(\w+))?$/.exec(path);
    if (m && rec[key(m[1])]) {
      const id = m[1]; const own = rec[key(id)]; if (method === 'GET') return ok(copy(report(id)));
      if (m[2] === 'defaults') { own.defaults = Object.fromEntries(DEFAULT_FIELDS.map(([k]) => [k, text(b.defaults[k])]).filter(([, v]) => v).map(([k, v]) => [k, k === 'terminationDays' ? Number(v) : v])); return ok({ ok: true, defaults: own.defaults }); }
      if (m[2] === 'fix') {
        const changed = [];
        for (const r of people.on(id).filter((p) => b.all || p.id === b.personId)) { const c = check(r, id); if (c.stage !== 'not_signed') continue; const fix = c.issues.filter((i) => i.fix && !i.overridden && (b.all || b.fields[i.fix.field])); if (!fix.length) continue; for (const i of fix) r.deal[i.fix.field] = i.fix.value; changed.push({ person: r.name, fields: fix.map((i) => i.fix.field) }); }
        return changed.length ? ok({ ok: true, changed }) : no('There was nothing to fill in.');
      }
      if (m[2] === 'override') { const mine = checked.get(b.personId) ?? new Map(); checked.set(b.personId, mine); if (b.remove) mine.delete(b.key); else if (text(b.reason).length < 4) return no('Say why it\'s OK, so the record shows it.'); else mine.set(b.key, { reason: text(b.reason), by_name: me.name, at: new Date().toISOString() }); return ok({ ok: true }); }
      if (m[2] === 'items') { if (text(b.title).length < 2) return no('Name what this covers, like "Diner location release" or "Song: Night Bus".'); if (!link(b.link)) return no(BAD); const i = { id: `right${++n}`, ...fields(b), template_id: b.templateId || null }; own.items = [...own.items, i]; return ok({ id: i.id }); }
      if (m[2] === 'templates') { if (!link(b.link)) return no(BAD); const t = { id: `kit${++n}`, name: text(b.name), category: b.category, link: text(b.link), lawyer_approved: Boolean(b.lawyerApproved), note: text(b.note) }; templates.push(t); return ok({ id: t.id }); }
    }
    m = /^\/api\/cot\/(items|templates)\/([^/]+)$/.exec(path); if (!m) return null;
    if (m[1] === 'templates') { const at = templates.findIndex((t) => t.id === m[2]); if (at >= 0) templates.splice(at, 1); return ok({ ok: true }); }
    const own = all().find((o) => o.items.some((i) => i.id === m[2])); if (!own) return no('That item doesn\'t exist.', 404);
    if (method === 'DELETE') own.items = own.items.filter((i) => i.id !== m[2]);
    else { if (!link(b.link)) return no(BAD); Object.assign(own.items.find((i) => i.id === m[2]), fields(b)); }
    return ok({ ok: true });
  };
}
