// The dashboard and Super Admin in the React Native preview. What's waiting comes from the server's own rules, read off the same sample
// cast, sheets, hours and receipts as every other screen, so signing or approving something there takes it off the list here.
import { deliveryPlan, personState, SIGNED_STATUSES } from '../worker/src/delivery.js';
import { teamNeeds, yourNeeds } from '../worker/src/needs.js';
import { actionsOf, NEWS, NOT_FOR_STUDIOS } from '../web/src/lib/activity.js';
import { sampleLog } from './activity.js';

export function makeHome({ rec, studio, ok, copy, people, calls, money, dates, fests, shelf }) {
  const me = rec['/api/me'].user; me.homeOn = true; const now = () => new Date().toISOString(); const admin = rec['/api/admin'];
  const label = [['story_plan', 'Logline, premise and beats'], ['story_board', 'Story board, timeline and characters'], ['beat_script', 'Script beside its beats'], ['review_lock', 'Script review, score and lock'], ['script_registry', 'Protect and register a script'], ['vision_book', 'Director\'s vision book'], ['my_dashboard', 'A dashboard for each person'], ['activity_log', 'Activity log for every studio and account']];
  for (const [id, l] of label) if (!admin.modules.some((m) => m.id === id)) admin.modules.push({ id, label: l, phase: 'phase2', enabled: true });
  const user = (i) => admin.users[i];   // made-up answers for the people waiting, let in and invited
  const access = { inviteOnly: true, waiting: [{ ...user(1), requested_at: '2026-12-26T18:20:00Z', request_note: 'I have a short about my grandfather\'s barbershop, ready to shoot in spring.' }], letIn: [{ ...user(2), granted_at: '2026-12-20T15:00:00Z' }], invited: [{ email: 'noor@example.test', created_at: '2026-12-22T15:00:00Z' }] };
  const count = () => { me.accessWaiting = access.waiting.length; }; count(); 
  const log = sampleLog({ admin, me, rec, studio }); const logOn = () => admin.modules.find((m) => m.id === 'activity_log').enabled; let seen = log.at(0).id - 4; const news = () => log.filter((x) => x.id > seen && NEWS.includes(x.action) && x.actor_id !== me.id);
  const tally = () => { me.activityNew = logOn() ? news().length : null; }; tally(); const wrote = (action, detail) => { const x = { id: log[0].id + 1, action, detail, at: now(), actor_id: me.id, studio_id: null, project_id: null, actor_name: me.name }; admin.activity.unshift(x); log.unshift(x); };
  const read = async (answer, path) => { const r = await answer('GET', path, {}); return r?.ok ? r.json() : null; };

  async function home() {
    const s = rec[`/api/studios/${studio}`]; const needs = [['reports', me.reportsOpen], ['deletions', me.deletionsWaiting], ['access', access.waiting.length]].filter(([, n]) => n).map(([kind, n]) => ({ kind, n })); if (me.activityNew) needs.push({ kind: 'news', n: me.activityNew, latest: news()[0] }); const work = []; const days = []; const projects = []; const today = now().slice(0, 10);
    for (const { id } of s.projects) {
      const { project: x, modules } = rec[`/api/projects/${id}`]; const on = (m) => modules.find((y) => y.id === m)?.on; const where = { projectId: x.id, project: x.title }; projects.push({ id, title: x.title, type: x.type, status: x.status, studioId: studio, created_at: x.created_at, dates: x.dates, settings: x.settings });
      const row = (p) => ({ kind: p.kind, status: p.status, side_status: p.side_status, delivery: p.delivery, credit: JSON.stringify(p.credit) }); const plan = (p) => deliveryPlan(row(p), { settings: JSON.stringify(x.settings ?? {}) }, people.events(id), p.deliveries, today); const cast = people.on(id);
      for (const p of cast.filter((y) => y.user === me.id)) {
        const pay = await read(money, `/api/me/work/${p.id}/pay`); const back = (list) => (list ?? []).filter((c) => c.status === 'rejected').length; const pl = plan(p); work.push({ id: p.id, ...where, kind: p.kind, role: p.role, ...personState(row(p), pl), delivery: pl });
        const got = fests?.unseen(p) ?? []; if (got.length) needs.push({ kind: 'festival', n: got.length, name: got[0].name, ...where, personId: p.id });
        needs.push(...yourNeeds({ status: p.status, deliveries: p.deliveries, credit: p.credit, rate: pay?.rate ?? null, cards: back(pay?.timecards), receipts: back(pay?.expenses) }).map((n) => ({ ...n, ...where, personId: p.id })));
      }
      const waiting = (list, ...st) => (list ?? []).filter((c) => st.includes(c.status)).length;
      const time = on('timecards') ? await read(money, `/api/projects/${id}/timecards`) : null; const spent = on('expenses') ? await read(money, `/api/projects/${id}/expenses`) : null;
      needs.push(...teamNeeds({ people: on('cast') ? cast.map((p) => ({ name: p.name, status: p.status, asked: Boolean(p.memoComment), items: plan(p).items })) : [], cards: waiting(time?.cards, 'submitted', 'dept_approved'), receipts: waiting(spent?.expenses, 'submitted') }).map((n) => ({ ...n, ...where })));
      needs.push(...dates.needs(id).map((n) => ({ ...n, ...where }))); if (shelf?.need(id)) needs.push({ kind: 'archive', ...where });
      if (on('calls')) days.push(...calls.mine(id).map((d) => ({ ...d, ...where })));
    }
    days.sort((a, b) => (a.date < b.date ? -1 : 1));
    return ok(copy({ needs, days, work, studios: [{ id: studio, name: s.studio.name, role: s.role, projects: projects.map(({ id, title }) => ({ id, title })) }], projects }));
  }
  return function answer(method, path, b) {
    if (path === '/api/me/home') return me.homeOn ? home() : ok({ error: 'This part of the app is switched off.', code: 'module_off' }, 403);
    if (path === '/api/admin/modules/my_dashboard') me.homeOn = Boolean(b.enabled);   // the shim flips the switch itself
    let g = /^\/api\/admin\/modules\/(.+)$/.exec(path); if (g) { wrote('admin_app_module', { module: g[1], enabled: Boolean(b.enabled) }); if (g[1] === 'activity_log') setTimeout(tally); }
    if (path === '/api/admin/log/seen') { seen = Math.max(seen, b.upTo); tally(); return ok({ ok: true }); }
    if (path.startsWith('/api/admin/log')) {
      const q = new URLSearchParams(path.split('?')[1]); const u = admin.users.find((x) => x.id === q.get('person')); const kind = q.get('kind') && actionsOf(q.get('kind')); const any = ['studio', 'person', 'kind', 'before'].some((k) => q.get(k));
      const rows = log.filter((x) => (!q.get('studio') || x.studio_id === q.get('studio')) && (!u || x.actor_id === u.id || [x.detail.user, x.detail.person, x.detail.email].includes(u.email)) && (!kind || kind.includes(x.action)) && (!q.get('before') || x.id < Number(q.get('before'))));
      return ok(copy({ rows: rows.slice(0, 60), more: rows.length > 60, ...(any ? {} : { news: news(), newest: log[0].id }) }));
    }
    let own = /^\/api\/studios\/([^/?]+)\/log(?:\?|$)/.exec(path);
    if (own) {
      if (!logOn()) return ok({ error: 'This part of the app is switched off.', code: 'module_off' }, 403);
      const q = new URLSearchParams(path.split('?')[1]); const kind = q.get('kind') && actionsOf(q.get('kind')); const mine = log.filter((x) => x.studio_id === own[1] && !NOT_FOR_STUDIOS.includes(x.action));
      const rows = mine.filter((x) => (!q.get('person') || x.actor_id === q.get('person')) && (!q.get('project') || x.project_id === q.get('project')) && (!kind || kind.includes(x.action)) && (!q.get('before') || x.id < Number(q.get('before'))));
      const once = (list) => [...new Map(list.filter(([id]) => id).map((x) => [x[0], x])).values()].sort((a, b) => a[1].localeCompare(b[1]));
      return ok(copy({ rows: rows.slice(0, 60), more: rows.length > 60, people: once(mine.map((x) => [x.actor_id, x.actor_name])).map(([id, name]) => ({ id, name })), projects: once(mine.map((x) => [x.project_id, x.project_title])).map(([id, title]) => ({ id, title })) }));
    }
    if (path === '/api/admin/modules/invite_only') access.inviteOnly = Boolean(b.enabled);
    if (path === '/api/admin/access') return ok(copy(access));
    if (path.startsWith('/api/admin/access/invites')) { if (method === 'DELETE') access.invited = access.invited.filter((i) => !path.endsWith(encodeURIComponent(i.email))); else { const email = b.email.toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(email)) return ok({ error: 'Enter a full email address.' }, 400); access.invited.unshift({ email, created_at: now() }); wrote('admin_access_invited', { person: email }); } return ok({ ok: true, joined: false }); }
    let m = /^\/api\/admin\/access\/([^/]+)$/.exec(path);
    if (m) { const u = [...access.waiting, ...access.letIn].find((x) => x.id === m[1]); access.waiting = access.waiting.filter((x) => x !== u); access.letIn = access.letIn.filter((x) => x !== u); if (b.action === 'let_in') access.letIn.unshift(u); count(); wrote(`admin_access_${b.action}`, { person: u.email }); return ok({ ok: true }); }
    m = /^\/api\/admin\/users\/([^/]+)$/.exec(path);
    if (m) { const u = admin.users.find((x) => x.id === m[1]); if ('role' in b) u.role = b.role; if ('paidUntil' in b) u.paid_until = b.paidUntil; wrote('admin_user_changed', { user: u.email, ...b }); return ok({ ok: true }); }
    if (path === '/api/admin/reminders') return ok({ queued: 0, sent: 0 });
    return null;
  };
}
