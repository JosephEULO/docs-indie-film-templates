// Deleting an account, reports, blocks and terms in the React Native preview, by the server's own lists and rules. Everyone here is made up.
import { KEPT_COPY } from '../worker/src/modules/archive.js';
import { ERASED, KEPT } from '../worker/src/modules/deletion.js';

const DAY = 864e5;
export function makeSafety({ rec, studio, ok, copy }) {
  const me = rec['/api/me'].user; const admin = rec['/api/admin']; const s = rec[`/api/studios/${studio}`]; const now = () => new Date().toISOString(); const on = (n) => new Date(Date.now() + n * DAY).toISOString();
  const user = (name) => admin.users.find((u) => u.name === name); const [cal, rhea, dev, leo] = ['Cal Ortiz', 'Rhea Vance', 'Dev Shah', 'Leo Park'].map(user); const brief = (u) => ({ id: u.id, name: u.name });
  for (const [id, label, enabled] of [['account_delete', 'Delete my account', true], ['safety', 'Report and block', true], ['terms', 'Agree to the terms', false]]) if (!admin.modules.some((m) => m.id === id)) admin.modules.push({ id, label, phase: 'service', enabled });
  const live = (id) => admin.modules.find((m) => m.id === id).enabled; const config = () => Object.assign(rec['/api/config'], { accountDelete: live('account_delete'), safety: live('safety') }); config();
  if (!s.team.some((t) => t.user_id === cal.id)) s.team.push({ user_id: cal.id, role: 'producer', title: 'Line producer', name: cal.name, email: cal.email, source: cal.source });

  let days = 30; let mine = null; let seq = 0; const receipts = new Map(); const blocked = [{ ...brief(leo), since: on(-6) }]; let terms = { version: '2026-12-27', termsUrl: 'https://studio.example/terms', privacyUrl: 'https://studio.example/privacy', acceptedAt: null };
  const team = s.team.filter((t) => t.user_id !== me.id).map((t) => ({ id: t.user_id, name: t.name, role: t.role })); let to = team[0];
  const fate = () => [{ id: studio, name: s.studio.name, outcome: 'handover', team, to }];
  const waiting = [{ id: 'leaving-1', status: 'waiting', requestedAt: on(-2), finishBy: on(28), approvedAt: null, ...{ name: rhea.name, email: rhea.email }, late: false, daysLeft: 28, studios: [{ id: 'st-1', name: 'Vance Pictures', outcome: 'handover', team: [brief(dev), brief(leo)].map((x, i) => ({ ...x, role: i ? 'editor' : 'producer' })), to: { ...brief(dev), role: 'producer' } }, { id: 'st-2', name: 'Rhea\'s sketches', outcome: 'deleted', team: [], to: null }] }];
  const done = [{ id: 'left-1', requestedAt: on(-41), finishedAt: on(-11), withoutApproval: true }];
  const filed = (kind, targetId, about, reason, note, excerpt, reporter, at) => ({ id: `report-${++seq}`, kind, targetId, reason, note, excerpt, status: 'open', outcome: null, reporter: brief(reporter), about, studio: { id: studio, name: s.studio.name }, createdAt: at, closedAt: null });
  const reports = [filed('person', leo.id, brief(leo), 'harassment', 'Kept messaging after I asked them to stop.', leo.name, dev, on(-1)), { ...filed('comment', '0', brief(leo), 'spam', '', '', cal, on(-9)), status: 'closed', outcome: 'removed', closedAt: on(-8) }];
  const tally = () => { me.reportsOpen = reports.filter((r) => r.status === 'open').length; me.deletionsWaiting = waiting.filter((w) => !w.approvedAt).length + (mine ? 1 : 0); }; tally();
  const comments = () => answer.comments?.() ?? []; const no = (error, status = 400, code) => ok({ error, code }, status);
  const off = () => no('This part of the app is switched off.', 403, 'module_off'); const names = () => new Map([...admin.users.map((u) => [u.id, u.name])]);

  const answer = (method, path, b) => {
    const flip = /^\/api\/admin\/modules\/(account_delete|safety|terms)$/.exec(path); if (flip) { admin.modules.find((m) => m.id === flip[1]).enabled = Boolean(b.enabled); config(); return null; }
    if (path === '/api/me/terms') { if (method === 'POST') terms.acceptedAt = now(); return ok({ terms: live('terms') ? copy(terms) : null }); }
    if (path === '/api/admin/terms') { terms = { version: b.version, termsUrl: b.termsUrl, privacyUrl: b.privacyUrl, acceptedAt: null }; return ok({ ok: true }); }
    if (path === '/api/me/deletion') {
      if (!live('account_delete')) return off();
      if (method === 'POST') { to = team.find((t) => t.id === b.studios?.[studio]) ?? to; const receipt = `sample${++seq}`; mine = { id: 'mine', status: 'waiting', requestedAt: now(), finishBy: on(days), approvedAt: null }; receipts.set(receipt, mine); tally(); return ok({ request: mine, receipt }); }
      if (method === 'DELETE') { if (mine) Object.assign(mine, { status: 'cancelled', finishedAt: now() }); mine = null; tally(); return ok({ ok: true }); }
      return ok(copy({ request: mine, days, studios: fate(), erased: ERASED, kept: rec['/api/admin'].modules.some((m) => m.id === 'archive' && m.enabled) ? [...KEPT, KEPT_COPY] : KEPT, collectiveAccount: null, blocked: null }));
    }
    let m = /^\/api\/deletion-receipt\/(.+)$/.exec(path); if (m) { const x = receipts.get(m[1]); return x ? ok({ status: x.status, requestedAt: x.requestedAt, finishBy: x.finishBy, finishedAt: x.finishedAt ?? null }) : no('That receipt isn\'t one of ours.', 404); }
    if (path === '/api/admin/deletions') { const own = mine ? [{ ...mine, name: me.name, email: me.email, late: false, daysLeft: days, studios: fate() }] : []; return ok(copy({ waiting: [...waiting, ...own], done, days })); }
    if (path === '/api/admin/deletions/days') { days = b.days; return ok({ ok: true, days }); }
    m = /^\/api\/admin\/deletions\/([^/]+)\/approve$/.exec(path); if (m) { const x = m[1] === 'mine' ? mine : waiting.find((w) => w.id === m[1]); x.approvedAt = now(); for (const z of x.studios ?? []) if (b.studios?.[z.id]) z.to = z.team.find((t) => t.id === b.studios[z.id]); tally(); return ok({ ok: true, status: 'approved' }); }
    if (path === '/api/reports') {
      if (!live('safety')) return off(); if (reports.some((r) => r.status === 'open' && r.kind === b.kind && r.targetId === String(b.id) && r.reporter.id === me.id)) return ok({ ok: true, already: true });
      const c = b.kind === 'comment' ? comments().find((x) => String(x.id) === String(b.id)) : null; const about = b.kind === 'person' ? { id: b.id, name: names().get(b.id) ?? 'Someone' } : c ? { id: c.author_id, name: c.author_name } : brief(me);
      reports.unshift(filed(b.kind, String(b.id), about, b.reason, b.note, c?.body ?? (b.kind === 'person' ? about.name : ''), me, now())); tally(); return ok({ ok: true, already: false });
    }
    if (path === '/api/admin/reports') return ok(copy({ reasons: {}, reports: [...reports].sort((x, y) => (x.status === 'closed') - (y.status === 'closed') || (y.reason === 'child_safety') - (x.reason === 'child_safety')) }));
    m = /^\/api\/admin\/reports\/([^/]+)\/close$/.exec(path); if (m) { const r = reports.find((x) => x.id === m[1]); if (r.kind === 'comment' && b.outcome === 'removed') { const c = comments().find((x) => String(x.id) === r.targetId); if (c) Object.assign(c, { body: '(Comment removed)', quote: '' }); } Object.assign(r, { status: 'closed', outcome: b.outcome, note: '', excerpt: '', closedAt: now() }); tally(); return ok({ ok: true }); }
    if (path === '/api/me/blocks') return live('safety') ? ok(copy({ blocked })) : off();
    m = /^\/api\/me\/blocks\/([^/]+)$/.exec(path); if (m) { const i = blocked.findIndex((x) => x.id === m[1]); if (method === 'DELETE') { if (i >= 0) blocked.splice(i, 1); } else if (i < 0) blocked.unshift({ id: m[1], name: names().get(m[1]) ?? 'Someone', since: now() }); return ok({ ok: true }); }
    return null;
  };
  /** Comments as the reader gets them: a blocked person's words and name are left out. */
  answer.hide = (list) => (live('safety') ? list.map((c) => (blocked.some((x) => x.id === c.author_id) ? { ...c, body: '', quote: '', author_name: '', hidden: true } : c)) : list);
  answer.line = { author_id: cal.id, author_name: cal.name };   // who left the sample's second comment
  return answer;
}
