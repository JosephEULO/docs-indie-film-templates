// Super Admin: every studio, every user, the app-wide module switches and the activity log.
import { useState } from 'react';
import { get, put, post, del } from '../api.js';
import { Toggle, ErrorNote, Loading, useAction, useLoad, useToast, fmtDate } from '../ui.jsx';

export default function Admin({ me, onAccessChange }) {
  const r = useLoad(() => get('/api/admin'), []);
  const [tab, setTab] = useState(me.accessWaiting > 0 ? 'access' : 'modules');
  const a = useAction();
  const toast = useToast();
  if (me.role !== 'super_admin') return <main className="wrap"><p className="muted">Only Super Admins can open this.</p></main>;
  if (r.loading) return <main className="wrap"><Loading /></main>;
  if (r.error) return <main className="wrap"><ErrorNote error={r.error} /></main>;
  const { users, modules, studios, activity } = r.data;
  const phases = [['core', 'Core'], ['mvp', 'In this version'], ['service', 'Services'], ['phase2', 'Phase 2'], ['later', 'Later']];
  return (
    <main className="wrap">
      <div className="head"><div><p className="eyebrow">Super Admin</p><h1>Everything</h1><div className="meta"><span>{studios.length} studios</span><span>{users.length} people</span></div></div></div>
      <nav className="tabs">{[['modules', 'Module switches'], ['access', 'Access'], ['studios', 'Studios'], ['users', 'People'], ['log', 'Activity']].map(([k, l]) => <a key={k} href="#/admin" onClick={(e) => { e.preventDefault(); setTab(k); }} aria-current={tab === k ? 'page' : undefined}>{l}</a>)}</nav>
      <ErrorNote error={a.error} />
      {tab === 'modules' && <section className="panel panel-b">
        <p className="muted">Turning a module on here makes it available to every project; producers can still switch it off per project. New modules start off.</p>
        {phases.map(([ph, l]) => (
          <div className="sw-group" key={ph}><h3 style={{ marginTop: 18 }}>{l}</h3><div className="sw-list">{modules.filter((m) => m.phase === ph).map((m) => (
            <div className="sw" key={m.id}><div className="t"><b>{m.label}</b><span className="mono">{m.id}</span></div>
              <Toggle label={m.label} on={m.enabled} disabled={ph === 'core' || a.busy} onChange={(v) => a.run(async () => { await put(`/api/admin/modules/${m.id}`, { enabled: v }); r.reload(); if (m.id === 'invite_only') onAccessChange(); })} /></div>
          ))}</div></div>
        ))}
        <div className="row"><button className="btn sm" type="button" disabled={a.busy} onClick={() => a.run(async () => { const o = await post('/api/admin/reminders'); toast(`Reminders run: ${o.queued ?? 0} queued`); })}>Run today's reminders now</button></div>
      </section>}
      {tab === 'access' && <Access onChange={onAccessChange} />}
      {tab === 'studios' && <section className="panel"><div className="tscroll"><table>
        <thead><tr><th>Studio</th><th>Owner</th><th>Projects</th><th>Team</th></tr></thead>
        <tbody>{studios.map((s) => <tr key={s.id} className="click" onClick={() => { window.location.hash = `/studio/${s.id}`; }}><td><b>{s.name}</b></td><td>{s.owner_name}</td><td>{s.projects}</td><td>{s.team}</td></tr>)}</tbody>
      </table></div></section>}
      {tab === 'users' && <section className="panel"><div className="tscroll"><table>
        <thead><tr><th>Person</th><th>Sign-in</th><th>Role</th><th>Paid access until</th></tr></thead>
        <tbody>{users.map((u) => <UserRow key={u.id} u={u} me={me} a={a} onChange={r.reload} />)}</tbody>
      </table></div></section>}
      {tab === 'log' && <section className="panel panel-b" style={{ display: 'grid', gap: 8 }}>
        {activity.map((x, i) => <div key={i} style={{ fontSize: 12.5 }}><b>{x.actor_name || 'Guardian'}</b> <span className={x.action.startsWith('admin_') ? '' : 'muted'}>{x.action.replace(/_/g, ' ')}</span>{x.detail?.person ? ` · ${x.detail.person}` : ''}<span className="muted mono" style={{ marginLeft: 8, fontSize: 11 }}>{x.at?.replace('T', ' ').slice(0, 16)}</span></div>)}
      </section>}
    </main>
  );
}

/** Who can start a studio while Invite only is on: people asking, people let in, and invites by email. */
function Access({ onChange }) {
  const r = useLoad(() => get('/api/admin/access'), []);
  const [email, setEmail] = useState('');
  const a = useAction();
  const toast = useToast();
  if (r.loading) return <Loading />;
  if (r.error) return <ErrorNote error={r.error} />;
  const { inviteOnly, waiting, letIn, invited } = r.data;
  const act = (fn, msg) => a.run(async () => { await fn(); if (msg) toast(msg); await r.reload(); onChange(); });
  const decide = (u, action, msg) => act(() => put(`/api/admin/access/${u.id}`, { action }), msg);
  const who = (u) => <div className="t"><b>{u.name}</b><span>{u.email}{u.source === 'community' ? ' · member' : ''}{u.level ? ` (${u.level})` : ''}</span></div>;
  return (
    <div className="stack">
      <p className="note">{inviteOnly
        ? 'Invite only is on. Super Admins, the member level that is open right now and the people you let in can start a studio. Cast, crew and teammates still get in through their own invites.'
        : 'Invite only is off, so any Collective member can start a studio. Turn it on under Module switches.'}</p>
      <ErrorNote error={a.error} />
      <section className="panel panel-b">
        <h3>Waiting for an answer ({waiting.length})</h3>
        {!waiting.length && <p className="muted">Nobody is waiting.</p>}
        <div className="sw-list">{waiting.map((u) => (
          <div className="sw" key={u.id} style={{ flexWrap: 'wrap' }}>
            <div className="t" style={{ minWidth: 200 }}><b>{u.name}</b><span>{u.email}{u.source === 'community' ? ' · member' : ''} · asked {fmtDate(u.requested_at.slice(0, 10))}</span>{u.request_note && <span style={{ display: 'block', color: 'var(--fg)', marginTop: 4 }}>{u.request_note}</span>}</div>
            <button className="btn gold sm" type="button" disabled={a.busy} onClick={() => decide(u, 'let_in', `${u.name} can start a studio now`)}>Let in</button>
            <button className="btn ghost sm" type="button" disabled={a.busy} onClick={() => decide(u, 'dismiss')}>Dismiss</button>
          </div>
        ))}</div>
      </section>
      <section className="panel panel-b">
        <h3>Invite someone</h3>
        <form onSubmit={(e) => { e.preventDefault(); act(async () => { const o = await post('/api/admin/access/invites', { email }); setEmail(''); toast(o.joined ? 'They can start a studio now' : 'Invited. They get in when they sign in with this email.'); }); }}>
          <div className="field"><label htmlFor="ai">Their email</label><input id="ai" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="row"><button className="btn sm" disabled={a.busy}>Invite</button></div>
        </form>
        <p className="muted">The app doesn't email them. Tell them to sign in with this address.</p>
      </section>
      <section className="panel panel-b">
        <h3>Let in ({letIn.length + invited.length})</h3>
        {!letIn.length && !invited.length && <p className="muted">Nobody yet.</p>}
        <div className="sw-list">
          {letIn.map((u) => <div className="sw" key={u.id}>{who(u)}<button className="btn ghost sm" type="button" disabled={a.busy} onClick={() => decide(u, 'remove')}>Remove</button></div>)}
          {invited.map((i) => <div className="sw" key={i.email}><div className="t"><b>{i.email}</b><span>Invited, hasn't signed in yet</span></div><button className="btn ghost sm" type="button" disabled={a.busy} onClick={() => act(() => del(`/api/admin/access/invites?email=${encodeURIComponent(i.email)}`))}>Cancel</button></div>)}
        </div>
        <p className="muted">Removing someone stops new studios. The ones they already have stay.</p>
      </section>
    </div>
  );
}

function UserRow({ u, me, a, onChange }) {
  const [paid, setPaid] = useState(u.paid_until?.slice(0, 10) || '');
  return (
    <tr>
      <td><b>{u.name}</b><div className="muted" style={{ fontSize: 12 }}>{u.email}</div></td>
      <td>{u.source === 'community' ? <span className="tag member">Member</span> : <span className="tag">Email code</span>}</td>
      <td><select className="inp" style={{ width: 'auto' }} value={u.role} disabled={u.id === me.id} aria-label={`Role for ${u.name}`} onChange={(e) => a.run(async () => { await put(`/api/admin/users/${u.id}`, { role: e.target.value }); onChange(); })}>
        <option value="user">User</option><option value="super_admin">Super Admin</option></select></td>
      <td>{u.source === 'community' ? <span className="muted">Included</span> : <div className="row" style={{ marginTop: 0 }}>
        <input type="date" value={paid} onChange={(e) => setPaid(e.target.value)} style={{ width: 'auto' }} aria-label={`Paid access for ${u.name}`} />
        <button className="btn sm" type="button" onClick={() => a.run(async () => { await put(`/api/admin/users/${u.id}`, { paidUntil: paid || null }); onChange(); })}>Save</button></div>}</td>
    </tr>
  );
}
