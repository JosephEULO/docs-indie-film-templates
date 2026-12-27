// The invited person's side: accept the invite, fill in a profile, review the deal memo, sign, and later
// confirm their copy arrived and their credit is live.
import { useState, Fragment } from 'react';
import { get, post } from '../api.js';
import { Pill, ErrorNote, Loading, useAction, useLoad, useToast, fmtDate, deliveryText } from '../ui.jsx';
import { STAGES } from './Cast.jsx';
import { go } from '../App.jsx';
import MyPay from './MyPay.jsx';
import { MyTextConsent } from './CallSheetAddons.jsx';

const COMP_LABEL = { ownership_equity: 'Ownership equity', credit: 'Credit', deferred: 'Deferred pay', profit: 'Profit share', work_exchange: 'Work exchange', investment: 'Investment', day_rate: 'Day rate' };

export function WorkList() {
  const r = useLoad(() => get('/api/me/work'), []);
  return (
    <main className="wrap">
      <div className="head"><div><p className="eyebrow">My work</p><h1>Projects you're on</h1></div></div>
      {r.loading ? <Loading /> : <ErrorNote error={r.error} />}
      <div className="projects">{r.data?.work.map((w) => (
        <a key={w.id} className="proj" href={`#/work/${w.id}`}><div><p className="eyebrow">{w.kind === 'actor' ? 'Cast' : 'Crew'}</p><h3 style={{ marginTop: 4 }}>{w.project_title}</h3></div><div className="row2"><span>{w.role}</span><span>{w.status}</span></div></a>
      ))}</div>
      {r.data && !r.data.work.length && <p className="muted">You're not on any projects yet. When a producer invites you, open the link in your email.</p>}
    </main>
  );
}

export function InvitePage({ token, me, onSignOut }) {
  const r = useLoad(() => get(`/api/invite/${token}`), [token]);
  const a = useAction();
  if (r.loading) return <main className="wrap"><Loading /></main>;
  if (r.error) return <main className="wrap"><ErrorNote error={r.error} /></main>;
  const i = r.data;
  return (
    <main className="wrap" style={{ maxWidth: 620 }}>
      <p className="eyebrow">You're invited</p>
      <h1>{i.projectTitle}</h1>
      <p className="muted" style={{ marginTop: 8 }}>{i.name}, you're invited as {i.role || (i.kind === 'actor' ? 'cast' : 'crew')}. Next you'll fill in a short profile and review your deal memo.</p>
      <p className="note">This invite was sent to {i.emailHint}. You're signed in as {me.email}.</p>
      <div className="row">
        <button className="btn gold" type="button" disabled={a.busy} onClick={() => a.run(async () => { const o = await post(`/api/invite/${token}/accept`); go(`/work/${o.personId}`); })}>Accept and continue</button>
        {a.error?.data?.code === 'wrong_email' && <button className="btn ghost" type="button" onClick={onSignOut}>Sign in with another email</button>}
      </div>
      <ErrorNote error={a.error} />
    </main>
  );
}

export function WorkPage({ id }) {
  const r = useLoad(() => get(`/api/me/work/${id}`), [id]);
  const a = useAction();
  const toast = useToast();
  const [gLink, setGLink] = useState(null);
  const act = (fn, msg) => a.run(async () => { await fn(); if (msg) toast(msg); r.reload(); });
  if (r.loading) return <main className="wrap"><Loading /></main>;
  if (r.error) return <main className="wrap"><ErrorNote error={r.error} /></main>;
  const { person: p, project, signatures, document } = r.data;
  return (
    <main className="wrap" style={{ maxWidth: 760 }}>
      <nav className="crumbs"><a href="#/work">My work</a><span>/</span><span>{project.title}</span></nav>
      <div className="head"><div><p className="eyebrow">{p.kind === 'actor' ? 'Cast' : 'Crew'} · {project.type}</p><h1>{project.title}</h1>
        <div className="meta"><span>{p.role}</span><Pill tone={p.tone}>{p.status}</Pill>{p.side && <Pill tone={p.sideTone}>{p.side}</Pill>}</div></div></div>
      <ol className="stages panel panel-b" style={{ marginTop: 0 }}>{STAGES.map((s, i) => <li key={s} className={i < p.stage ? 'done' : i === p.stage ? 'now' : ''}><span className="dot">{i + 1}</span><div><b>{s}</b></div></li>)}</ol>
      <ErrorNote error={a.error} />
      {['Invited', 'Profile complete'].includes(p.storedStatus) && <Profile p={p} onSave={(f) => act(() => post(`/api/me/work/${id}/profile`, f), 'Profile saved')} />}
      {p.storedStatus === 'Profile complete' && <p className="note">Thanks. The producer sends your deal memo next; you'll get an email when it's ready.</p>}
      {['Memo sent', 'Memo agreed', 'Awaiting guardian', 'Awaiting countersign', 'Signed', 'Wrapped'].includes(p.storedStatus) && <Memo p={p} document={document} />}
      {p.storedStatus === 'Memo sent' && <MemoAnswer onAgree={() => act(() => post(`/api/me/work/${id}/memo`, { agree: true }), 'Agreed')} onComment={(c) => act(() => post(`/api/me/work/${id}/memo`, { comment: c }), 'Comment sent to the producer')} />}
      {p.storedStatus === 'Memo agreed' && <Sign p={p} document={document} onSign={(f) => a.run(async () => { const o = await post(`/api/me/work/${id}/sign`, f); toast('Signed'); setGLink(o.guardianLink); r.reload(); })} />}
      {gLink && <p className="note">Email is off, so send this signing link to your guardian yourself: <span className="mono" style={{ wordBreak: 'break-all' }}>{gLink}</span></p>}
      {p.storedStatus === 'Awaiting guardian' && <p className="note">You signed. Your guardian, {p.guardianName}, got an email to sign too. Nothing counts as signed until they do.</p>}
      {p.storedStatus === 'Awaiting countersign' && <p className="note">You signed. The producer countersigns next, then you'll get your copy.</p>}
      {['Signed', 'Wrapped'].includes(p.storedStatus) && <Delivery p={p} id={id} act={act} />}
      <MyPay personId={id} person={p} project={project} />
      <MyTextConsent personId={id} person={p} />
      <section className="panel panel-b" style={{ marginTop: 16 }}>
        <h3>Your agreement</h3>
        <p style={{ marginTop: 6 }}><a href={document.file} target="_blank" rel="noreferrer">{document.title}</a></p>
        {signatures.length ? <ul style={{ paddingLeft: 18 }}>{signatures.map((s, i) => <li key={i}>{s.signer}: {s.signer_name}, {s.signed_at?.slice(0, 10)}</li>)}</ul> : <p className="muted">Not signed yet.</p>}
      </section>
    </main>
  );
}

function Profile({ p, onSave }) {
  const [f, setF] = useState({ legalName: p.profile.legalName || p.name, phone: p.phone || '', imdb: p.profile.imdb || '', noImdb: Boolean(p.profile.noImdb), address: p.profile.address || '', under18: p.isMinor, guardianName: p.guardianName || '', guardianEmail: p.guardianEmail || '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return (
    <form className="panel panel-b" onSubmit={(e) => { e.preventDefault(); onSave(f); }}>
      <h2>Your profile</h2>
      <div className="field"><label>Legal name (as it goes on the agreement)</label><input type="text" required value={f.legalName} onChange={set('legalName')} /></div>
      <div className="field"><label>Phone</label><input type="text" inputMode="tel" value={f.phone} onChange={set('phone')} /></div>
      <div className="field"><label>Mailing address</label><input type="text" value={f.address} onChange={set('address')} /></div>
      <div className="field"><label>IMDb page</label><input type="text" value={f.imdb} disabled={f.noImdb} onChange={set('imdb')} placeholder="https://www.imdb.com/name/…" /></div>
      <label className="row" style={{ alignItems: 'center' }}><input className="chk" type="checkbox" checked={f.noImdb} onChange={set('noImdb')} /> No IMDb page yet</label>
      <label className="row" style={{ alignItems: 'center' }}><input className="chk" type="checkbox" checked={f.under18} onChange={set('under18')} /> I'm under 18</label>
      {f.under18 && <>
        <p className="note">Your parent or guardian signs with you.</p>
        <div className="field"><label>Guardian's name</label><input type="text" required value={f.guardianName} onChange={set('guardianName')} /></div>
        <div className="field"><label>Guardian's email</label><input type="email" required value={f.guardianEmail} onChange={set('guardianEmail')} /></div>
      </>}
      <div className="row"><button className="btn gold">Save profile</button></div>
    </form>
  );
}

function Memo({ p, document }) {
  const d = p.deal || {};
  const rows = [
    ['Compensation', (d.compensation || []).map((c) => COMP_LABEL[c]).join(', ')],
    d.equityPct != null && ['Ownership equity', `${d.equityPct}%`], d.deferredAmount != null && ['Deferred amount', `$${d.deferredAmount}`], d.profitPct != null && ['Profit share', `${d.profitPct}%`],
    d.workExchange && ['Work exchange', d.workExchange], d.payoutSchedule && ['Payout schedule', d.payoutSchedule],
    d.roles?.length && ['Roles', d.roles.join(', ')], d.scopeOfWork && ['Scope of work', d.scopeOfWork],
    d.totalContribution != null && p.kind === 'crew' && ['Total contribution', `$${d.totalContribution}`], (d.compensation || []).includes('investment') && ['Investment payout', `$${d.investmentPayout}`],
    d.creditAs && ['Credit as', d.creditAs], d.productionCompany && ['Production company', d.productionCompany], d.producerName && ['Producer', d.producerName],
    d.locations && ['Locations', d.locations], (d.jurisdictionState || d.jurisdictionCounty) && ['Governing law', [d.jurisdictionCounty, d.jurisdictionState].filter(Boolean).join(', ')],
    d.workCopyDays != null && ['Work copy', `${d.workCopyDays} days after principal photography is completed, or before release, whichever comes first`],
    d.deliverBy && ['Work copy link sent by', d.deliverBy === 'portal' ? 'Film portal' : 'Email'], d.fileQuality && ['Video quality', d.fileQuality],
    d.linkOpenDays != null && ['Link stays open', `${d.linkOpenDays} days`], d.finalFilmDays != null && ['Final film', `Within ${d.finalFilmDays} days after its release`],
  ].filter(Boolean);
  const items = p.delivery.items;
  return (
    <section className="panel panel-b" style={{ marginTop: 16 }}>
      <h2>Your deal memo</h2>
      <dl className="kv">{rows.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v || '—'}</dd></Fragment>)}</dl>
      <h3 style={{ marginTop: 16 }}>When you get your copy</h3>
      <ul style={{ paddingLeft: 18 }}>{items.map((i) => <li key={i.kind}>{i.label}: {i.due ? <><b>{i.expected ? 'expected by ' : 'due by '}{fmtDate(i.due)}</b>{p.delivery.setting.fromShootEnd && `. That's ${i.terms}.`}</> : i.terms}</li>)}</ul>
      {items.some((i) => i.expected) && <p className="note">"Expected" means the date is worked out from the planned schedule. It becomes final once the shoot wraps or the film is released.</p>}
      <p className="note">The memo is part of the {document.title}. The agreement is the original, word for word; read it before you agree.</p>
    </section>
  );
}

function MemoAnswer({ onAgree, onComment }) {
  const [c, setC] = useState('');
  return (
    <section className="panel panel-b" style={{ marginTop: 16 }}>
      <div className="row" style={{ marginTop: 0 }}><button className="btn gold" type="button" onClick={onAgree}>I agree to this memo</button></div>
      <div className="field"><label>Or ask the producer for a change</label><textarea rows={3} value={c} onChange={(e) => setC(e.target.value)} /></div>
      <div className="row"><button className="btn sm" type="button" disabled={!c.trim()} onClick={() => { onComment(c); setC(''); }}>Send comment</button></div>
    </section>
  );
}

function Sign({ p, document, onSign }) {
  const [f, setF] = useState({ typedName: '', confirm: false });
  const legal = p.profile.legalName || p.name;
  return (
    <form className="panel panel-b" style={{ marginTop: 16 }} onSubmit={(e) => { e.preventDefault(); onSign(f); }}>
      <h2>Sign your agreement</h2>
      <p className="muted" style={{ marginTop: 6 }}>Read the <a href={document.file} target="_blank" rel="noreferrer">{document.title}</a>. Then type your legal name, {legal}, exactly.</p>
      <div className="field"><label>Your legal name</label><input type="text" value={f.typedName} onChange={(e) => setF({ ...f, typedName: e.target.value })} /></div>
      <label className="row" style={{ alignItems: 'center' }}><input className="chk" type="checkbox" checked={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.checked })} /> I have read and agree to sign this agreement.</label>
      {p.isMinor && <p className="note">Because you're under 18, {p.guardianName} gets an email to sign too.</p>}
      <div className="row"><button className="btn gold">Sign</button></div>
    </form>
  );
}

function Delivery({ p, id, act }) {
  const [problem, setProblem] = useState('');
  const late = p.delivery.items.some((i) => i.revokes && i.deliveredLate) && !p.delivery.items.some((i) => i.revokes && i.late);
  return (
    <section className="panel panel-b" style={{ marginTop: 16 }}>
      <h2>Your copy</h2>
      <dl className="kv">{p.delivery.items.map((i) => <Fragment key={i.kind}><dt>{i.label}</dt><dd>{deliveryText(i)}</dd></Fragment>)}</dl>
      {p.delivery.extensionNotice && <p className="note">Written notice, {fmtDate(p.delivery.extensionNotice.at?.slice(0, 10))}: the producer extended your delivery date by up to {p.delivery.extensionNotice.days} days, as your agreement allows once.</p>}
      {p.deliveries.map((d) => (
        <div key={d.id} className="rec-row">
          <span style={{ flex: 1 }}><a href={d.link} target="_blank" rel="noreferrer">{d.kind === 'unfinished' ? 'Unfinished cut' : p.delivery.setting.fromShootEnd ? (d.kind === 'scenes' ? 'Your footage and scenes' : 'Final film') : d.kind === 'scenes' ? 'Your scenes' : 'Your copy'}</a> <span className="muted">{d.delivered_at?.slice(0, 10)}</span></span>
          {d.received_at ? <Pill tone="ok">Received</Pill> : <>
            <button className="btn sm" type="button" onClick={() => act(() => post(`/api/me/work/${id}/receipt`, { deliveryId: d.id }), 'Thanks, marked received')}>I got it</button>
            <input type="text" placeholder="Problem with the link?" value={problem} onChange={(e) => setProblem(e.target.value)} style={{ width: 200 }} />
            <button className="btn ghost sm" type="button" disabled={!problem.trim()} onClick={() => act(() => post(`/api/me/work/${id}/receipt`, { deliveryId: d.id, problem }), 'Sent to the producer')}>Report</button>
          </>}
        </div>
      ))}
      {p.kind === 'actor' && late && p.side === 'Deadline missed' && (
        <div className="ready"><b>Your copy arrived late</b><span>Under your agreement, the producer's use of your image was paused. One click restores it.</span>
          <button className="btn gold" type="button" onClick={() => act(() => post(`/api/me/work/${id}/restore`), 'Image use restored')}>Restore image use</button></div>
      )}
      {p.credit?.submitted && !p.credit?.live && <div className="row"><span className="muted">The producer submitted your credit.</span><button className="btn sm" type="button" onClick={() => act(() => post(`/api/me/work/${id}/credit-live`), 'Thanks')}>My credit is live</button></div>}
    </section>
  );
}
