// The studio dashboard: a member's studios, the projects in each, the team, and creating a new studio.
import { useState, useEffect } from 'react';
import { get, post, del } from '../api.js';
import { Avatar, Pill, ErrorNote, Loading, useAction, useLoad, useToast } from '../ui.jsx';
import { go } from '../App.jsx';
import { ProfileForm } from './WhatYouGot.jsx';

const PHASES = ['Development', 'Pre-production', 'Production', 'Post', 'Delivery'];

export default function Studios({ me, studioId, onProfile }) {
  const list = useLoad(() => get('/api/studios'), []);
  const studios = list.data?.studios ?? [];
  const current = studioId || studios[0]?.id;

  useEffect(() => { if (!studioId && studios[0]) go(`/studio/${studios[0].id}`); }, [studioId, studios]);

  if (list.loading) return <main className="wrap"><Loading /></main>;
  return (
    <main className="wrap">
      <ErrorNote error={list.error} />
      {studios.length > 0 && (
        <div className="row" style={{ marginTop: 0, marginBottom: 16, alignItems: 'center' }}>
          <label className="select">Studio
            <select value={current || ''} onChange={(e) => go(`/studio/${e.target.value}`)}>
              {studios.map((s) => <option key={s.id} value={s.id}>{s.name}{s.role === 'admin' ? ` (${s.owner_name})` : ''}</option>)}
            </select>
          </label>
        </div>
      )}
      {current ? <StudioView key={current} id={current} me={me} onChanged={list.reload} /> : <FirstStudio me={me} onProfile={onProfile} onMade={(id) => { list.reload(); go(`/studio/${id}`); }} />}
      {current && (me.inviteOnly && !me.canCreateStudios ? <RequestAccess me={me} compact /> : <NewStudio me={me} onMade={(id) => { list.reload(); go(`/studio/${id}`); }} />)}
    </main>
  );
}

function FirstStudio({ me, onMade, onProfile }) {
  const [skipped, setSkipped] = useState(false);
  if (me.inviteOnly && !me.canCreateStudios) return <RequestAccess me={me} />;
  if (me.hasProfile === false && !skipped) {
    return (
      <div className="stack" style={{ maxWidth: 620 }}>
        <div><p className="eyebrow">Welcome, {me.name}</p><h1>First, you</h1>
          <p className="muted" style={{ marginTop: 8 }}>Say what you do once, and every project can use it. Your studio comes next.</p></div>
        <ProfileForm save="Save and name your studio" onSaved={onProfile} onSkip={() => setSkipped(true)} />
      </div>
    );
  }
  return (
    <div className="stack" style={{ maxWidth: 560 }}>
      <div><p className="eyebrow">Welcome, {me.name}</p><h1>Start your first studio</h1>
        <p className="muted" style={{ marginTop: 8 }}>A studio holds your projects. Only you and the teammates you add can see it.</p></div>
      <NewStudio me={me} onMade={onMade} open />
    </div>
  );
}

/** Invite only: the page for someone who is signed in but hasn't been let in. `compact`: the line under a studio they're a teammate in. */
function RequestAccess({ me, compact }) {
  const [askedAt, setAskedAt] = useState(me.accessRequestedAt);
  const [note, setNote] = useState('');
  const [show, setShow] = useState(!compact);
  const a = useAction();
  const send = (e) => { e.preventDefault(); a.run(async () => { const r = await post('/api/access/request', { note }); if (r.open) window.location.reload(); else setAskedAt(r.requestedAt); }); };
  const form = askedAt
    ? <p className="note" role="status">We have your request. You'll be able to start a studio here once you're invited.</p>
    : (
      <form className="panel panel-b" onSubmit={send}>
        <h3>Request access</h3>
        <div className="field"><label htmlFor="ra">What would you like to make? (optional)</label><textarea id="ra" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></div>
        <div className="row"><button className="btn gold" disabled={a.busy}>{a.busy ? 'Sending…' : 'Request access'}</button>{compact && <button className="btn ghost" type="button" onClick={() => setShow(false)}>Cancel</button>}</div>
        <ErrorNote error={a.error} />
      </form>
    );
  if (compact) {
    return <div style={{ marginTop: 28, maxWidth: 560 }}>{show || askedAt ? form : <button className="btn ghost sm" type="button" onClick={() => setShow(true)}>Request a studio of your own</button>}</div>;
  }
  return (
    <div className="stack" style={{ maxWidth: 560 }}>
      <div><p className="eyebrow">Welcome, {me.name}</p><h1>Access is by invitation right now</h1>
        <p className="muted" style={{ marginTop: 8 }}>Starting a studio isn't open to everyone yet.</p></div>
      {form}
      <p className="muted">On a project as cast or crew? Open the link in your invite, or find it under <a href="#/work">My work</a>. If your access changed recently, sign out and back in.</p>
    </div>
  );
}

function NewStudio({ me, onMade, open }) {
  const [show, setShow] = useState(Boolean(open));
  const [name, setName] = useState('');
  const a = useAction();
  if (!me.canCreateStudios) {
    return <p className="note">Studios are included with Collective membership. For non-members they're a paid plan; checkout isn't switched on yet, so ask a Super Admin for access. You can still work on projects you're invited to.</p>;
  }
  if (!show) return <div className="row" style={{ marginTop: 28 }}><button className="btn ghost sm" type="button" onClick={() => setShow(true)}>+ New studio</button></div>;
  return (
    <form className="panel panel-b" style={{ marginTop: open ? 0 : 28, maxWidth: 560 }} onSubmit={(e) => { e.preventDefault(); a.run(async () => { const r = await post('/api/studios', { name }); setName(''); setShow(Boolean(open)); onMade(r.id); }); }}>
      <h3>New studio</h3>
      <div className="field"><label htmlFor="sn">Studio name</label><input id="sn" type="text" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="First Frame Films" /></div>
      <div className="row"><button className="btn gold" disabled={a.busy}>Create studio</button>{!open && <button className="btn ghost" type="button" onClick={() => setShow(false)}>Cancel</button>}</div>
      <ErrorNote error={a.error} />
    </form>
  );
}

function StudioView({ id, me, onChanged }) {
  const s = useLoad(() => get(`/api/studios/${id}`), [id]);
  if (s.loading) return <Loading />;
  if (s.error) return <ErrorNote error={s.error} />;
  const { studio, role, asAdmin, team, invites, projects, apps } = s.data;
  const canEdit = ['owner', 'producer', 'editor', 'admin'].includes(role);
  return (
    <>
      <div className="head">
        <div>
          <p className="eyebrow">Studio</p>
          <h1>{studio.name}</h1>
          <div className="meta"><span>Owner: {studio.ownerName}</span><span>Your role: {asAdmin ? 'Super Admin' : role}</span><span>{projects.length} project{projects.length === 1 ? '' : 's'}</span></div>
        </div>
        {apps?.story_dept || apps?.studio_list
          ? <div className="row" style={{ marginTop: 0 }}>{apps.story_dept && <a className="btn gold" href={`#/studio/${id}/story`}>Story Department</a>}{apps.studio_list && <a className="btn" href={`#/studio/${id}/list`}>What You Got</a>}{canEdit && <a className="btn" href={`#/studio/${id}/new`}>Set up a new project</a>}</div>
          : canEdit && <a className="btn gold" href={`#/studio/${id}/new`}>Set up a new project</a>}
      </div>
      {asAdmin && <p className="note" style={{ marginBottom: 14 }}>You're viewing this studio as Super Admin. What you change here is logged.</p>}
      {me.hasProfile === false && team.some((t) => t.user_id === me.id) && <p className="note" style={{ marginBottom: 14 }}><a href="#/profile">Fill in your profile</a> with your roles and gear. You do it once, and every studio you're on can use it.</p>}
      <div className="studio-grid">
        <div className="projects">
          {projects.map((p) => (
            <a key={p.id} className="proj" href={`#/project/${p.id}`}>
              <div><p className="eyebrow">{p.type}</p><h3 style={{ marginTop: 4 }}>{p.title}</h3></div>
              <div className="phase" aria-label={`Phase: ${p.status}`}>{PHASES.map((ph, i) => <i key={ph} className={PHASES.indexOf(p.status) >= i ? 'on' : ''} />)}</div>
              <div className="row2"><span>{p.status}</span><span>{p.people} cast and crew</span></div>
            </a>
          ))}
          {canEdit && <a className="proj new" href={`#/studio/${id}/new`}><b>+ Set up your project</b><span>Title, phases, agreements and modules in six steps</span></a>}
        </div>
        <Team id={id} role={role} asAdmin={asAdmin} team={team} invites={invites} me={me} onChanged={() => { s.reload(); onChanged(); }} />
      </div>
    </>
  );
}

function Team({ id, role, asAdmin, team, invites, me, onChanged }) {
  const canManage = asAdmin || ['owner', 'producer'].includes(role);
  const canRemove = asAdmin || role === 'owner';
  const [email, setEmail] = useState('');
  const [r, setR] = useState('editor');
  const [title, setTitle] = useState('');
  const a = useAction();
  const toast = useToast();
  return (
    <aside className="stack">
      <section className="panel team">
        <div className="panel-h"><h3>Team</h3><span className="muted">{team.length}</span></div>
        <div className="panel-b">
          <ul>
            {team.map((t) => (
              <li key={t.user_id}>
                <Avatar name={t.name} />
                <div style={{ flex: 1, minWidth: 0 }}><b>{t.name}</b><span>{t.title || t.role} · {t.role}{t.source === 'community' ? ' · member' : ''}</span></div>
                {canRemove && t.role !== 'owner' && t.user_id !== me.id && (
                  <button className="ic" type="button" aria-label={`Remove ${t.name}`} onClick={() => a.run(async () => { await del(`/api/studios/${id}/team/${t.user_id}`); onChanged(); })}>×</button>
                )}
              </li>
            ))}
            {invites.map((i) => (
              <li key={i.email}>
                <Avatar name={i.email} />
                <div style={{ flex: 1, minWidth: 0 }}><b>{i.email}</b><span>Invited · {i.role}</span></div>
                {canManage && <button className="ic" type="button" aria-label={`Cancel invite for ${i.email}`} onClick={() => a.run(async () => { await del(`/api/studios/${id}/invites?email=${encodeURIComponent(i.email)}`); onChanged(); })}>×</button>}
              </li>
            ))}
          </ul>
          {canManage && (
            <form onSubmit={(e) => { e.preventDefault(); a.run(async () => { const res = await post(`/api/studios/${id}/team`, { email, role: r, title }); setEmail(''); setTitle(''); toast(res.joined ? 'Added to the studio' : 'Invited. They join when they sign in.'); onChanged(); }); }}>
              <div className="field"><label htmlFor="te">Add a teammate</label><input id="te" type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
              <div className="row" style={{ marginTop: 8 }}>
                <input type="text" placeholder="Title (e.g. 1st AD)" value={title} onChange={(e) => setTitle(e.target.value)} style={{ flex: 1, minWidth: 120 }} />
                <select className="inp" value={r} onChange={(e) => setR(e.target.value)} style={{ width: 'auto' }} aria-label="Role">
                  <option value="producer">Producer</option><option value="editor">Editor</option><option value="viewer">Viewer</option>
                </select>
              </div>
              <div className="row"><button className="btn sm" disabled={a.busy}>Add</button></div>
            </form>
          )}
          <ErrorNote error={a.error} />
        </div>
      </section>
      <section className="panel panel-b privacy">
        <strong>Who can see this studio</strong>
        <span>Only the people on this team. Cast and crew see just their own page on a project.</span>
        <span>Super Admins can open every studio; what they change is logged.</span>
        <span><Pill tone="gold">Producer</Pill> runs onboarding and call sheets. <Pill>Editor</Pill> edits. <Pill>Viewer</Pill> looks.</span>
      </section>
    </aside>
  );
}
