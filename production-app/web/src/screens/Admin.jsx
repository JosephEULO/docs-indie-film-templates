// Super Admin: every studio, every user, the app-wide module switches and the activity log.
import { useState } from 'react';
import { get, put, post } from '../api.js';
import { Toggle, ErrorNote, Loading, useAction, useLoad, useToast } from '../ui.jsx';

export default function Admin({ me }) {
  const r = useLoad(() => get('/api/admin'), []);
  const [tab, setTab] = useState('modules');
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
      <nav className="tabs">{[['modules', 'Module switches'], ['studios', 'Studios'], ['users', 'People'], ['log', 'Activity']].map(([k, l]) => <a key={k} href="#/admin" onClick={(e) => { e.preventDefault(); setTab(k); }} aria-current={tab === k ? 'page' : undefined}>{l}</a>)}</nav>
      <ErrorNote error={a.error} />
      {tab === 'modules' && <section className="panel panel-b">
        <p className="muted">Turning a module on here makes it available to every project; producers can still switch it off per project. New modules start off.</p>
        {phases.map(([ph, l]) => (
          <div className="sw-group" key={ph}><h3 style={{ marginTop: 18 }}>{l}</h3><div className="sw-list">{modules.filter((m) => m.phase === ph).map((m) => (
            <div className="sw" key={m.id}><div className="t"><b>{m.label}</b><span className="mono">{m.id}</span></div>
              <Toggle label={m.label} on={m.enabled} disabled={ph === 'core' || a.busy} onChange={(v) => a.run(async () => { await put(`/api/admin/modules/${m.id}`, { enabled: v }); r.reload(); })} /></div>
          ))}</div></div>
        ))}
        <div className="row"><button className="btn sm" type="button" disabled={a.busy} onClick={() => a.run(async () => { const o = await post('/api/admin/reminders'); toast(`Reminders run: ${o.queued ?? 0} queued`); })}>Run today's reminders now</button></div>
      </section>}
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
