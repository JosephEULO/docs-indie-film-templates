// The dashboard and Super Admin in the React Native preview. What's waiting comes from the server's own rules, read off the same sample
// cast, sheets, hours and receipts as every other screen, so signing or approving something there takes it off the list here.
import { deliveryPlan, personState, SIGNED_STATUSES } from '../worker/src/delivery.js';
import { teamNeeds, yourNeeds } from '../worker/src/needs.js';

export function makeHome({ rec, studio, ok, copy, people, calls, money, dates }) {
  const me = rec['/api/me'].user; me.homeOn = true; const now = () => new Date().toISOString(); const admin = rec['/api/admin'];
  const label = [['story_plan', 'Logline, premise and beats'], ['story_board', 'Story board, timeline and characters'], ['beat_script', 'Script beside its beats'], ['vision_book', 'Director\'s vision book'], ['my_dashboard', 'A dashboard for each person']];
  for (const [id, l] of label) if (!admin.modules.some((m) => m.id === id)) admin.modules.push({ id, label: l, phase: 'phase2', enabled: true });
  const user = (i) => admin.users[i];   // made-up answers for the people waiting, let in and invited
  const access = { inviteOnly: true, waiting: [{ ...user(1), requested_at: '2026-12-26T18:20:00Z', request_note: 'I have a short about my grandfather\'s barbershop, ready to shoot in spring.' }], letIn: [{ ...user(2), granted_at: '2026-12-20T15:00:00Z' }], invited: [{ email: 'noor@example.test', created_at: '2026-12-22T15:00:00Z' }] };
  const count = () => { me.accessWaiting = access.waiting.length; }; count(); const wrote = (action, detail) => admin.activity.unshift({ action, detail, at: now(), studio_id: null, project_id: null, actor_name: me.name });
  const read = async (answer, path) => { const r = await answer('GET', path, {}); return r?.ok ? r.json() : null; };

  async function home() {
    const s = rec[`/api/studios/${studio}`]; const needs = access.waiting.length ? [{ kind: 'access', n: access.waiting.length }] : []; const work = []; const days = []; const projects = []; const today = now().slice(0, 10);
    for (const { id } of s.projects) {
      const { project: x, modules } = rec[`/api/projects/${id}`]; const on = (m) => modules.find((y) => y.id === m)?.on; const where = { projectId: x.id, project: x.title }; projects.push({ id, title: x.title, type: x.type, status: x.status, studioId: studio, created_at: x.created_at, dates: x.dates, settings: x.settings });
      const row = (p) => ({ kind: p.kind, status: p.status, side_status: p.side_status, delivery: p.delivery, credit: JSON.stringify(p.credit) }); const plan = (p) => deliveryPlan(row(p), { settings: JSON.stringify(x.settings ?? {}) }, people.events(id), p.deliveries, today); const cast = people.on(id);
      for (const p of cast.filter((y) => y.user === me.id)) {
        const pay = await read(money, `/api/me/work/${p.id}/pay`); const back = (list) => (list ?? []).filter((c) => c.status === 'rejected').length; const pl = plan(p); work.push({ id: p.id, ...where, kind: p.kind, role: p.role, ...personState(row(p), pl), delivery: pl });
        needs.push(...yourNeeds({ status: p.status, deliveries: p.deliveries, credit: p.credit, rate: pay?.rate ?? null, cards: back(pay?.timecards), receipts: back(pay?.expenses) }).map((n) => ({ ...n, ...where, personId: p.id })));
      }
      const waiting = (list, ...st) => (list ?? []).filter((c) => st.includes(c.status)).length;
      const time = on('timecards') ? await read(money, `/api/projects/${id}/timecards`) : null; const spent = on('expenses') ? await read(money, `/api/projects/${id}/expenses`) : null;
      needs.push(...teamNeeds({ people: on('cast') ? cast.map((p) => ({ name: p.name, status: p.status, asked: Boolean(p.memoComment), items: plan(p).items })) : [], cards: waiting(time?.cards, 'submitted', 'dept_approved'), receipts: waiting(spent?.expenses, 'submitted') }).map((n) => ({ ...n, ...where })));
      needs.push(...dates.needs(id).map((n) => ({ ...n, ...where })));
      if (on('calls')) days.push(...calls.mine(id).map((d) => ({ ...d, ...where })));
    }
    days.sort((a, b) => (a.date < b.date ? -1 : 1));
    return ok(copy({ needs, days, work, studios: [{ id: studio, name: s.studio.name, role: s.role, projects: projects.map(({ id, title }) => ({ id, title })) }], projects }));
  }
  return function answer(method, path, b) {
    if (path === '/api/me/home') return me.homeOn ? home() : ok({ error: 'This part of the app is switched off.', code: 'module_off' }, 403);
    if (path === '/api/admin/modules/my_dashboard') me.homeOn = Boolean(b.enabled);   // the shim flips the switch itself
    if (path === '/api/admin/modules/invite_only') access.inviteOnly = Boolean(b.enabled);
    if (path === '/api/admin/access') return ok(copy(access));
    if (path.startsWith('/api/admin/access/invites')) { if (method === 'DELETE') access.invited = access.invited.filter((i) => !path.endsWith(encodeURIComponent(i.email))); else { const email = b.email.toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(email)) return ok({ error: 'Enter a full email address.' }, 400); access.invited.unshift({ email, created_at: now() }); wrote('admin_access_invited', { person: email }); } return ok({ ok: true, joined: false }); }
    let m = /^\/api\/admin\/access\/([^/]+)$/.exec(path);
    if (m) { const u = [...access.waiting, ...access.letIn].find((x) => x.id === m[1]); access.waiting = access.waiting.filter((x) => x !== u); access.letIn = access.letIn.filter((x) => x !== u); if (b.action === 'let_in') access.letIn.unshift(u); count(); wrote(`admin_access_${b.action}`, { person: u.email }); return ok({ ok: true }); }
    m = /^\/api\/admin\/users\/([^/]+)$/.exec(path);
    if (m) { const u = admin.users.find((x) => x.id === m[1]); if ('role' in b) u.role = b.role; if ('paidUntil' in b) u.paid_until = b.paidUntil; wrote('admin_user_changed', { person: u.email }); return ok({ ok: true }); }
    if (path === '/api/admin/reminders') return ok({ queued: 0, sent: 0 });
    return null;
  };
}
