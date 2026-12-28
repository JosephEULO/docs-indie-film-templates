// Cast & Crew in the React Native preview: the sample production's people, kept for as long as the page is open, so someone can be
// added, sent a memo, signed, wrapped and sent their copy. Due dates and statuses come from the server's own rules.
// Sam Rivera, who the preview is signed in as, is also invited to direct Paper Boats, so both sides of an invite can be tried.
import { deliveryPlan, deliverySetting, personState } from '../worker/src/delivery.js';

const now = () => new Date().toISOString(); const today = () => now().slice(0, 10);
const LINK = 'https://ifc-production.example/#/invite/sample';
export function makePeople({ rec, project, other, ok, copy, addToList }) {
  const rows = new Map(); const signed = new Map(); const events = new Map(); let n = 0;
  const film = (id) => rec[`/api/projects/${id}`]?.project; const docs = rec[`/api/projects/${project}/people`].documents;
  const add = (projectId, p) => { rows.set(p.id, { deliveries: [], delivery: '{}', profile: {}, deal: {}, credit: {}, side_status: null, memoComment: '', callOffset: 0, guardianName: '', guardianEmail: '', phone: '', isMember: false, isMinor: false, linked: false, ...p, project_id: projectId }); signed.set(p.id, p.signatures ?? []); return p.id; };
  for (const p of rec[`/api/projects/${project}/people`].people) add(project, { ...copy(p), status: p.storedStatus, delivery: '{}', deliveries: [], signatures: copy(rec[`/api/people/${p.id}`]?.signatures ?? []).map((x) => ({ doc_sha256: docs[p.kind].sha256, ...x })) });
  const me = rec['/api/me'].user;
  add(other, { id: 'sam-directs', kind: 'crew', name: me.name, email: me.email, role: 'Director', roleType: '', department: 'Production', unionStatus: 'Non-Union', isMember: true, linked: true, status: 'Invited', user: me.id });
  // The same Sam also cuts Paper Boats, signed already, so entering hours and sending in a receipt can be tried too.
  add(other, { id: 'sam-edits', kind: 'crew', name: me.name, email: me.email, role: 'Editor', roleType: '', department: 'Post-production', unionStatus: 'Non-Union', isMember: true, linked: true, status: 'Signed', user: me.id, profile: { legalName: me.name, imdb: '', noImdb: true, address: '' }, deal: { ...copy(rec[`/api/projects/${project}/cot`].defaults), compensation: ['day_rate', 'deferred', 'credit'], deferredAmount: 500, roles: ['Editor'], scopeOfWork: 'Edit to picture lock', laborValue: 4000 },
    signatures: ['person', 'producer'].map((signer) => ({ document: docs.crew.key, doc_sha256: docs.crew.sha256, signer, signer_name: me.name, method: 'in_app', signed_at: '2026-12-20T15:00:00Z' })) });
  const count = (id) => { for (const s of Object.keys(rec)) if (/^\/api\/studios\/[^/]+$/.test(s)) { const p = rec[s].projects?.find((x) => x.id === id); if (p) p.people = [...rows.values()].filter((r) => r.project_id === id).length; } };
  count(other);
  const full = (r) => {
    const f = film(r.project_id); const row = { kind: r.kind, status: r.status, side_status: r.side_status, delivery: r.delivery, credit: JSON.stringify(r.credit) };
    const plan = deliveryPlan(row, { settings: JSON.stringify(f.settings ?? {}) }, events.get(r.project_id) ?? [], r.deliveries, today());
    const { project_id, side_status, delivery, user, signatures, ...rest } = r;   // eslint-disable-line no-unused-vars
    return copy({ ...rest, userId: user ?? (rec['/api/admin']?.users.find((u) => r.linked && u.name === r.name)?.id ?? null), storedStatus: r.status, ...personState(row, plan), delivery: plan });
  };
  const byKind = (a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0);
  const card = (r) => ({ person: full(r), signatures: copy(signed.get(r.id)), document: docs[r.kind], crewAddendumOn: false });
  const sign = (r, signer, name) => signed.get(r.id).push({ document: docs[r.kind].key, doc_sha256: docs[r.kind].sha256, signer, signer_name: name, method: 'in_app', signed_at: now() });
  const no = (error) => ok({ error }, 400);

  const answer = function answer(method, path, b) {
    let m = /^\/api\/invite\/[^/]+(\/accept)?$/.exec(path);   // the sample invite is Sam's own, to direct Paper Boats
    if (m) { const r = rows.get('sam-directs'); return m[1] ? ok({ ok: true, personId: r.id }) : ok({ projectTitle: film(r.project_id).title, name: r.name, kind: r.kind, role: r.role, emailHint: `${r.email.slice(0, 2)}…@${r.email.split('@')[1]}`, accepted: false }); }
    m = /^\/api\/projects\/([^/]+)\/(people|events)$/.exec(path);
    if (m && film(m[1])) {
      const id = m[1]; const mine = () => [...rows.values()].filter((r) => r.project_id === id).sort(byKind).map(full);
      if (m[2] === 'events' && method === 'POST') { events.set(id, [...(events.get(id) ?? []), { id: `e${++n}`, kind: b.kind, happened_on: b.date, note: '', by_name: me.name }].sort((x, y) => (x.happened_on < y.happened_on ? -1 : 1))); return ok({ ok: true }); }
      if (method === 'GET') return ok({ people: mine(), counts: {}, events: copy(events.get(id) ?? []), emailReady: false, documents: docs });
      const email = String(b.email).trim().toLowerCase(); if (mine().some((p) => p.email === email && p.kind === b.kind)) return no('They\'re already on this project.');
      const start = rec[`/api/projects/${id}/cot`]?.defaults ?? {};
      add(id, { id: `p${++n}`, kind: b.kind, name: b.name.trim(), email, role: b.role || '', roleType: b.roleType || '', department: b.department || (b.kind === 'actor' ? 'Cast' : ''), unionStatus: b.unionStatus, status: 'Invited', deal: { ...copy(start) } }); addToList(b, email); count(id);
      return ok({ id: `p${n}`, inviteLink: LINK });
    }
    m = /^\/api\/people\/([^/]+)(?:\/([\w-]+))?$/.exec(path); let r = m && rows.get(m[1]);
    if (r) {
      if (method === 'GET') return ok(card(r));
      if (method === 'DELETE') { rows.delete(r.id); count(r.project_id); return ok({ ok: true }); }
      if (method === 'PATCH') {
        if (b.deal) { const total = (Number(b.deal.laborValue) || 0) + (Number(b.deal.kitValue) || 0); r.deal = { ...b.deal, totalContribution: total, investmentPayout: Math.round(total * 130) / 100 }; }
        if (b.delivery) r.delivery = JSON.stringify({ ...JSON.parse(r.delivery), ...b.delivery, scenesDays: Number(b.delivery.scenesDays) || 0, fullDays: Number(b.delivery.fullDays) || 0, extensionDays: Number(b.delivery.extensionDays) || 0 });
        if ('callOffset' in b) r.callOffset = b.callOffset; return ok(card(r));
      }
      if (m[2] === 'resend-invite') return ok({ ok: true, inviteLink: LINK });
      if (m[2] === 'send-memo') { if (!r.deal.compensation?.length) return no('Fill in the compensation on the deal memo first.'); const stop = answer.gate?.(r); if (stop) return no(stop); r.status = 'Memo sent'; r.memoComment = ''; }
      if (m[2] === 'countersign') { sign(r, 'producer', b.typedName); r.status = 'Signed'; }
      if (m[2] === 'wrap') r.status = 'Wrapped';
      if (m[2] === 'deliveries') { if (!/^https:\/\/\S{4,}$/.test(b.link)) return no('Paste a full https:// link to the files.'); r.deliveries.push({ id: ++n, kind: b.kind, link: b.link, note: '', delivered_at: now(), received_at: null, problem: null }); }
      if (m[2] === 'extension') { const d = JSON.parse(r.delivery); const p = full(r).delivery; if (p.items.find((i) => i.kind === 'full').daysLeft < 7) return no('The extension had to be requested at least 7 days before the deadline.'); r.delivery = JSON.stringify({ ...d, extensionUsedDays: p.setting.extensionDays }); }
      if (m[2] === 'credit-submitted') r.credit = { ...r.credit, submitted: now() };
      return ok({ ok: true });
    }
    if (path === '/api/me/work') return ok({ work: [...rows.values()].filter((x) => x.user === me.id).map((x) => ({ id: x.id, kind: x.kind, role: x.role, status: full(x).status, project_title: film(x.project_id).title })) });
    m = /^\/api\/me\/work\/([^/]+)(?:\/([\w-]+))?$/.exec(path); r = m && rows.get(m[1]);
    if (!r || r.user !== me.id) return null;
    if (method === 'GET') { if (m[2]) return null; const { person, signatures, document } = card(r); delete person.memoComment; return ok({ person, signatures, document, project: { id: r.project_id, title: film(r.project_id).title, type: film(r.project_id).type } }); }
    if (m[2] === 'profile') {
      if (b.under18 && (!b.guardianName || !b.guardianEmail)) return no('Add your parent or guardian\'s name and email. They sign with you.');
      Object.assign(r, { status: 'Profile complete', phone: b.phone, isMinor: Boolean(b.under18), guardianName: b.under18 ? b.guardianName : '', guardianEmail: b.under18 ? b.guardianEmail : '', profile: { legalName: b.legalName.trim(), imdb: b.imdb, noImdb: b.noImdb, address: b.address } });
    }
    if (m[2] === 'memo') { if (b.comment) r.memoComment = b.comment; else r.status = 'Memo agreed'; }
    if (m[2] === 'sign') { if (b.typedName.trim().toLowerCase() !== r.profile.legalName.toLowerCase()) return no(`Type your legal name exactly (${r.profile.legalName}) and tick the box to sign.`); sign(r, 'person', b.typedName.trim()); r.status = r.isMinor ? 'Awaiting guardian' : 'Awaiting countersign'; return ok({ ok: true, guardianLink: r.isMinor ? LINK.replace('invite', 'guardian') : null }); }
    if (m[2] === 'receipt') { const d = r.deliveries.find((x) => x.id === b.deliveryId); if (b.problem) d.problem = b.problem; else Object.assign(d, { received_at: now(), problem: null }); }
    if (m[2] === 'restore') r.side_status = 'Image use restored';
    if (m[2] === 'credit-live') r.credit = { ...r.credit, live: now() };
    return ok({ ok: true });
  };
  answer.on = (projectId) => [...rows.values()].filter((r) => r.project_id === projectId).sort(byKind);   // for the call sheets and Chain of Title
  // Before a project's delivery defaults change: whoever's memo has gone out keeps what it says, as on the server.
  answer.pin = (projectId) => { for (const r of rows.values()) if (r.project_id === projectId && !['Invited', 'Profile complete'].includes(r.status)) r.delivery = JSON.stringify(deliverySetting(r, { settings: JSON.stringify(film(projectId).settings ?? {}) })); };
  answer.events = (projectId) => events.get(projectId) ?? [];
  answer.signatures = (id) => copy(signed.get(id) ?? []);
  return answer;
}
