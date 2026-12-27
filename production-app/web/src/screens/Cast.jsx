// Cast & Crew: who's on the project, where each person is in onboarding and delivery, and the producer's actions.
import { useState, Fragment } from 'react';
import { get, post, patch, del } from '../api.js';
import { Avatar, Pill, Toggle, ErrorNote, Loading, useAction, useLoad, useToast, fmtDate, deliveryText } from '../ui.jsx';
import { DeliveryFields } from './Project.jsx';

export const STAGES = ['Invite', 'Profile', 'Deal memo', 'Signing', 'Production', 'Delivery clock', 'Delivery', 'Credit', 'Complete'];
const EVENTS = [['scene_cut', 'Scenes cut'], ['picture_lock', 'Picture lock'], ['festival', 'First festival screening'], ['release', 'Public release'], ['not_releasing', 'Not releasing'], ['wrap', 'Shoot wrapped (last day of principal photography)']];
const COMP = [['ownership_equity', 'Ownership equity'], ['credit', 'Credit'], ['deferred', 'Deferred pay'], ['profit', 'Profit share'], ['work_exchange', 'Work exchange'], ['investment', 'Investment'], ['day_rate', 'Day rate']];
const CREW_ROLES = ['Writer', 'Director', 'Producer', 'Cinematographer', 'Editor/Colorist', 'Sound Designer', 'Actor', 'PA', '1st AD', 'Grip/Electric', 'Sound Mixer', 'Boom Op', 'HMU', '1st AC', 'Craft Services', 'Script Supervisor', 'Other'];

export function nextDue(p) {
  const i = p.delivery.items.filter((x) => x.due && !x.deliveredAt).sort((a, b) => (a.due < b.due ? -1 : 1))[0];
  if (!i) return p.delivery.items.every((x) => x.deliveredAt) && p.delivery.items.length ? 'Delivered' : '—';
  return `${i.label.replace(' (your footage and scenes)', '')}: ${i.expected ? 'expected ' : ''}${fmtDate(i.due)}${i.late ? ' (late)' : i.daysLeft >= 0 && !i.expected ? ` (${i.daysLeft} days)` : ''}`;
}

export default function Cast({ project, canEdit, isProducer }) {
  const data = useLoad(() => get(`/api/projects/${project.id}/people`), [project.id]);
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(false);
  if (data.loading) return <Loading />;
  if (data.error) return <ErrorNote error={data.error} />;
  const { people, counts, events, shoot, today, emailReady } = data.data;
  const actorsWaiting = people.some((p) => p.delivery.setting.fromShootEnd);
  const stats = [['To sign', counts.toSign], ['Awaiting guardian', counts.awaitingGuardian], ['Delivery due in 30 days', counts.due30], ['Overdue', counts.overdue, true], ['Credits pending', counts.creditsPending]];
  return (
    <>
      <div className="strip">{stats.map(([l, n, alert]) => <div key={l} className={`stat${alert && n ? ' alert' : ''}`}><div className="n">{n}</div><div className="l">{l}</div></div>)}</div>
      {!emailReady && <p className="note" style={{ marginBottom: 14 }}>Email is off, so invites aren't sent automatically. After you add someone, copy their invite link and send it yourself.</p>}
      {actorsWaiting && !shoot.wrapped && !shoot.scheduled && <p className="flag" style={{ marginBottom: 14 }}>Add the last shoot day in Settings, under Key dates. Actors' delivery dates count from it, and their deal memos can't go out until it's there.</p>}
      {actorsWaiting && !shoot.wrapped && shoot.scheduled && shoot.scheduled < today && <p className="flag" style={{ marginBottom: 14 }}>The last scheduled shoot day was {fmtDate(shoot.scheduled)}. If the shoot has wrapped, log it below so actors' delivery dates are final.</p>}
      <div className="stack">
        <section className="panel">
          <div className="panel-h"><h3>Cast & Crew</h3>{canEdit && <button className="btn gold sm" type="button" onClick={() => setAdding(true)}>+ Add person</button>}</div>
          <div className="tscroll"><table>
            <thead><tr><th>Person</th><th>Status</th><th>Next delivery</th><th>Agreement</th></tr></thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id} className="click" onClick={() => setOpen({ id: p.id })}>
                  <td><div className="who"><Avatar name={p.name} /><div><b>{p.name}</b><span>{p.role || (p.kind === 'actor' ? 'Cast' : 'Crew')}{p.isMinor ? ' · under 18' : ''}</span> {p.isMember && <span className="tag member">Member</span>}</div></div></td>
                  <td><Pill tone={p.tone}>{p.status}</Pill>{p.side && <div style={{ marginTop: 4 }}><Pill tone={p.sideTone}>{p.side}</Pill></div>}</td>
                  <td className="muted">{nextDue(p)}</td>
                  <td className="muted">{p.agreementName}</td>
                </tr>
              ))}
              {!people.length && <tr><td colSpan={4} className="muted">No one yet. Add your cast and crew to send their invites.</td></tr>}
            </tbody>
          </table></div>
        </section>
        <Events project={project} events={events} isProducer={isProducer} onChange={data.reload} />
      </div>
      {adding && <AddPerson project={project} onClose={() => setAdding(false)} onAdded={(id, link) => { setAdding(false); data.reload(); setOpen({ id, link }); }} />}
      {open && <PersonDrawer key={open.id} id={open.id} firstLink={open.link} isProducer={isProducer} canEdit={canEdit} onClose={() => setOpen(null)} onChange={data.reload} />}
    </>
  );
}

function Events({ project, events, isProducer, onChange }) {
  const [kind, setKind] = useState('scene_cut');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const a = useAction();
  return (
    <section className="panel">
      <div className="panel-h"><h3>What's happened</h3><span className="muted">Delivery clocks start from these</span></div>
      <div className="panel-b">
        {events.length ? <ul style={{ margin: 0, paddingLeft: 18 }}>{events.map((e) => <li key={e.id}>{fmtDate(e.happened_on)}: {EVENTS.find(([k]) => k === e.kind)?.[1]}{e.note ? ` (${e.note})` : ''} <span className="muted">· {e.by_name}</span></li>)}</ul>
          : <p className="muted">Nothing logged yet.</p>}
        {isProducer && (
          <form className="row" onSubmit={(ev) => { ev.preventDefault(); a.run(async () => { await post(`/api/projects/${project.id}/events`, { kind, date }); onChange(); }); }}>
            <select className="inp" value={kind} onChange={(e) => setKind(e.target.value)} style={{ width: 'auto' }} aria-label="What happened">{EVENTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: 'auto' }} aria-label="Date" />
            <button className="btn sm" disabled={a.busy}>Log it</button>
          </form>
        )}
        <ErrorNote error={a.error} />
      </div>
    </section>
  );
}

function Drawer({ title, onClose, children }) {
  return <><div className="scrim" onClick={onClose} /><aside className="drawer" role="dialog" aria-label={title}><button className="btn ghost sm close" type="button" onClick={onClose}>Close</button>{children}</aside></>;
}

function AddPerson({ project, onClose, onAdded }) {
  const [f, setF] = useState({ kind: 'actor', name: '', email: '', role: '', roleType: 'Supporting', department: '', unionStatus: 'Non-Union' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const a = useAction();
  const toast = useToast();
  return (
    <Drawer title="Add person" onClose={onClose}>
      <h2>Add to {project.title}</h2>
      <form onSubmit={(e) => { e.preventDefault(); a.run(async () => { const r = await post(`/api/projects/${project.id}/people`, f); toast('Invite ready'); onAdded(r.id, r.inviteLink); }); }}>
        <div className="seg" style={{ marginTop: 14 }}>
          <button type="button" aria-selected={f.kind === 'actor'} onClick={() => setF({ ...f, kind: 'actor' })}>Cast</button>
          <button type="button" aria-selected={f.kind === 'crew'} onClick={() => setF({ ...f, kind: 'crew' })}>Crew</button>
        </div>
        <div className="field"><label>Name</label><input type="text" required value={f.name} onChange={set('name')} /></div>
        <div className="field"><label>Email (their invite goes here)</label><input type="email" required value={f.email} onChange={set('email')} /></div>
        <div className="field"><label>{f.kind === 'actor' ? 'Character' : 'Role'}</label><input type="text" value={f.role} onChange={set('role')} placeholder={f.kind === 'actor' ? 'RHEA' : 'Cinematographer'} /></div>
        {f.kind === 'actor' ? <>
          <div className="field"><label>Role type</label><select className="inp" value={f.roleType} onChange={set('roleType')}>{['Lead', 'Supporting', 'Background', 'Under-five'].map((x) => <option key={x}>{x}</option>)}</select></div>
          <div className="field"><label>Union</label><select className="inp" value={f.unionStatus} onChange={set('unionStatus')}><option>Non-Union</option><option>SAG-AFTRA</option></select></div>
        </> : <div className="field"><label>Department</label><input type="text" value={f.department} onChange={set('department')} placeholder="Camera" /></div>}
        <div className="row"><button className="btn gold" disabled={a.busy}>Add and make invite</button></div>
        <ErrorNote error={a.error} />
      </form>
    </Drawer>
  );
}

function DealMemo({ person, document, locked, onSave }) {
  const [d, setD] = useState(person.deal || {});
  const set = (k, v) => setD({ ...d, [k]: v });
  const t = (k, label, props = {}) => <div className="field"><label>{label}</label><input type="text" disabled={locked} value={d[k] ?? ''} onChange={(e) => set(k, e.target.value)} {...props} /></div>;
  const comp = d.compensation || [];
  const crew = person.kind === 'crew';
  const total = (Number(d.laborValue) || 0) + (Number(d.kitValue) || 0);
  return (
    <div className="dsec">
      <h3>Deal memo</h3>
      <p className="muted" style={{ fontSize: 12.5 }}>These are the blanks on the {document.title}. The agreement text itself is the original, word for word.</p>
      <div className="chips" style={{ marginTop: 10 }}>{COMP.filter(([k]) => crew || k !== 'investment').map(([k, l]) => (
        <button key={k} type="button" className="choice" style={{ padding: '6px 10px' }} disabled={locked} aria-pressed={comp.includes(k)} onClick={() => set('compensation', comp.includes(k) ? comp.filter((x) => x !== k) : [...comp, k])}>{l}</button>
      ))}</div>
      {comp.includes('ownership_equity') && t('equityPct', 'Ownership equity (%)', { inputMode: 'decimal' })}
      {comp.includes('deferred') && t('deferredAmount', 'Deferred amount ($)', { inputMode: 'decimal' })}
      {comp.includes('profit') && t('profitPct', 'Profit share (%)', { inputMode: 'decimal' })}
      {comp.includes('work_exchange') && t('workExchange', 'Work exchange')}
      {(comp.includes('profit') || comp.includes('deferred')) && <div className="field"><label>Payout schedule</label><select className="inp" disabled={locked} value={d.payoutSchedule || ''} onChange={(e) => set('payoutSchedule', e.target.value)}><option value="">Pick one</option><option value="quarterly">Quarterly</option><option value="semi-annually">Semi-annually</option><option value="annually">Annually</option></select></div>}
      {crew && <>
        <div className="field"><label>Roles</label><div className="chips">{CREW_ROLES.map((r) => <button key={r} type="button" className="choice" style={{ padding: '4px 8px', fontSize: 12 }} disabled={locked} aria-pressed={(d.roles || []).includes(r)} onClick={() => set('roles', (d.roles || []).includes(r) ? d.roles.filter((x) => x !== r) : [...(d.roles || []), r])}>{r}</button>)}</div></div>
        <div className="field"><label>Scope of work</label><textarea rows={3} disabled={locked} value={d.scopeOfWork || ''} onChange={(e) => set('scopeOfWork', e.target.value)} /></div>
        {t('laborValue', 'Labor value ($)', { inputMode: 'decimal' })}{t('kitValue', 'Kit / gear value ($)', { inputMode: 'decimal' })}
        <p className="note">Total contribution ${total.toFixed(2)}{comp.includes('investment') ? `; investment payout at 1.3×: $${(total * 1.3).toFixed(2)}` : ''}</p>
        {t('creditAs', 'Credit as')}{t('terminationDays', 'Termination notice (days)', { inputMode: 'numeric' })}{t('arbitrationRules', 'Arbitration rules')}
      </>}
      {!crew && document.version < '2026-12-23' && t('workCopyTimeframe', 'Work copy timeframe (as printed on the memo)')}
      {!crew && document.version >= '2026-12-23' && <>
        {t('workCopyDays', 'Work copy: days after principal photography is completed', { inputMode: 'numeric', placeholder: '90' })}
        <div className="field"><label>Work copy link sent by</label><select className="inp" disabled={locked} value={d.deliverBy || ''} onChange={(e) => set('deliverBy', e.target.value)}><option value="">Pick one</option><option value="email">Email</option><option value="portal">Film portal</option></select></div>
        {t('fileQuality', 'Work copy video quality', { placeholder: 'For example HD 1080p or higher' })}
        {t('linkOpenDays', 'Download link stays open (days)', { inputMode: 'numeric', placeholder: 'For example 30' })}
        {t('finalFilmDays', 'Final film: days after its release', { inputMode: 'numeric', placeholder: 'For example 30' })}
      </>}
      {t('productionCompany', 'Production company')}{t('producerName', 'Producer name')}{t('locations', 'Locations')}
      {t('jurisdictionState', 'Governing state')}{t('jurisdictionCounty', 'County')}{t('ipOwner', 'IP owner')}
      {!locked && <div className="row"><button className="btn sm" type="button" onClick={() => onSave(d)}>Save deal memo</button></div>}
    </div>
  );
}

function PersonDrawer({ id, firstLink, isProducer, canEdit, onClose, onChange }) {
  const r = useLoad(() => get(`/api/people/${id}`), [id]);
  const a = useAction();
  const toast = useToast();
  const [link, setLink] = useState(firstLink || null);
  const [sign, setSign] = useState({ typedName: '', confirm: false });
  const [deliv, setDeliv] = useState({ kind: 'full', link: '', note: '' });
  const [delivSetting, setDelivSetting] = useState(null);
  const act = (fn, msg) => a.run(async () => { const out = await fn(); if (msg) toast(msg); r.reload(); onChange(); return out; });
  if (r.loading) return <Drawer title="Person" onClose={onClose}><Loading /></Drawer>;
  if (r.error) return <Drawer title="Person" onClose={onClose}><ErrorNote error={r.error} /></Drawer>;
  const { person: p, signatures, document } = r.data;
  const locked = !['Invited', 'Profile complete', 'Memo sent'].includes(p.storedStatus);
  return (
    <Drawer title={p.name} onClose={onClose}>
      <div className="who" style={{ marginTop: 6 }}><Avatar name={p.name} size="lg" /><div><h2>{p.name}</h2><span>{p.role || (p.kind === 'actor' ? 'Cast' : 'Crew')} · {p.email}</span></div></div>
      <div className="row"><Pill tone={p.tone}>{p.status}</Pill>{p.side && <Pill tone={p.sideTone}>{p.side}</Pill>}{p.isMinor && <Pill tone="warn">Under 18 · guardian {p.guardianName}</Pill>}</div>
      <ol className="stages">{STAGES.map((s, i) => <li key={s} className={i < p.stage ? 'done' : i === p.stage ? 'now' : ''}><span className="dot">{i + 1}</span><div><b>{s}</b></div></li>)}</ol>

      <div className="dsec">
        <h3>Next step</h3>
        {p.storedStatus === 'Invited' && <>
          <p className="muted">{p.linked ? 'They\'ve accepted and are filling in their profile.' : 'Waiting for them to open their invite and fill in their profile.'}</p>
          {!p.linked && canEdit && <div className="row"><button className="btn sm" type="button" onClick={() => act(async () => { const o = await post(`/api/people/${id}/resend-invite`); setLink(o.inviteLink); }, 'New invite link made')}>Make a new invite link</button></div>}
        </>}
        {['Profile complete', 'Memo sent'].includes(p.storedStatus) && isProducer && <>
          <p className="muted">{p.storedStatus === 'Memo sent' ? 'The deal memo is with them.' : 'Their profile is done. Fill in the deal memo below, then send it.'}</p>
          {p.memoComment && <p className="flag"><b>Their comment:</b> {p.memoComment}</p>}
          <div className="row"><button className="btn gold sm" type="button" onClick={() => act(() => post(`/api/people/${id}/send-memo`), 'Deal memo sent')}>{p.storedStatus === 'Memo sent' ? 'Send the memo again' : 'Send deal memo'}</button></div>
        </>}
        {p.storedStatus === 'Memo agreed' && <p className="muted">They agreed to the memo. They sign next{p.isMinor ? ', then their guardian' : ''}.</p>}
        {p.storedStatus === 'Awaiting guardian' && <p className="muted">They signed. Waiting for {p.guardianName} to sign as their guardian.</p>}
        {p.storedStatus === 'Awaiting countersign' && isProducer && (
          <form onSubmit={(e) => { e.preventDefault(); act(() => post(`/api/people/${id}/countersign`, sign), 'Countersigned'); }}>
            <p className="muted">They{p.isMinor ? ' and their guardian' : ''} signed. Countersign to make it binding.</p>
            <div className="field"><label>Your full name</label><input type="text" value={sign.typedName} onChange={(e) => setSign({ ...sign, typedName: e.target.value })} /></div>
            <label className="row" style={{ alignItems: 'center' }}><input className="chk" type="checkbox" checked={sign.confirm} onChange={(e) => setSign({ ...sign, confirm: e.target.checked })} /> I sign the {document.title} for the production.</label>
            <div className="row"><button className="btn gold sm">Countersign</button></div>
          </form>
        )}
        {p.storedStatus === 'Signed' && isProducer && <div className="row"><button className="btn sm" type="button" onClick={() => act(() => post(`/api/people/${id}/wrap`), 'Marked wrapped')}>Mark wrapped</button></div>}
        {['Signed', 'Wrapped'].includes(p.storedStatus) && isProducer && (
          <form onSubmit={(e) => { e.preventDefault(); act(() => post(`/api/people/${id}/deliveries`, deliv), 'Delivery recorded'); }}>
            <div className="field"><label>Deliver a copy (paste the link to the files)</label>
              <div className="seg">{(p.delivery.setting.fromShootEnd ? [['scenes', 'Footage and scenes'], ['full', 'Final film'], ['unfinished', 'Unfinished cut']] : [['scenes', 'Scenes'], ['full', 'Full copy'], ['unfinished', 'Unfinished cut']]).map(([k, l]) => <button key={k} type="button" aria-selected={deliv.kind === k} onClick={() => setDeliv({ ...deliv, kind: k })}>{l}</button>)}</div></div>
            <div className="field"><input type="text" placeholder="https://" value={deliv.link} onChange={(e) => setDeliv({ ...deliv, link: e.target.value })} aria-label="Link to the files" /></div>
            <div className="row"><button className="btn sm">Record delivery</button>
              {!p.delivery.extensionUsed && <button className="btn ghost sm" type="button" onClick={() => act(() => post(`/api/people/${id}/extension`), 'Extension recorded, with written notice on their page')}>Use the one extension</button>}
              {p.status === 'Received' && <button className="btn ghost sm" type="button" onClick={() => act(() => post(`/api/people/${id}/credit-submitted`), 'Credit marked submitted')}>Credit submitted</button>}
            </div>
          </form>
        )}
        {link && <p className="note">Invite link: <span className="mono" style={{ wordBreak: 'break-all' }}>{link}</span> <button className="ic" type="button" onClick={() => { navigator.clipboard?.writeText?.(link)?.catch?.(() => {}); toast('Copied'); }}>Copy</button></p>}
        <ErrorNote error={a.error} />
      </div>

      <div className="dsec">
        <h3>Delivery</h3>
        <dl className="kv">{p.delivery.items.map((i) => <Fragment key={i.kind}><dt>{i.label.replace('your', 'their')}</dt><dd>{deliveryText(i)}{p.delivery.setting.fromShootEnd && !i.deliveredAt && <div className="muted">{i.terms}</div>}</dd></Fragment>)}</dl>
        {p.delivery.extensionNotice && <p className="note">Extended by {p.delivery.extensionNotice.days} days, once. Written notice given {fmtDate(p.delivery.extensionNotice.at?.slice(0, 10))}; it's on their page too.</p>}
        {p.delivery.setting.fromShootEnd && <p className="muted" style={{ fontSize: 12.5 }}>The days are on their deal memo below. Dates are expected until you log that the shoot wrapped.</p>}
        {!locked && canEdit && (delivSetting ? <div className="sw-list">
          <DeliveryFields kind={p.kind} person fromShootEnd={p.delivery.setting.fromShootEnd} value={delivSetting} onChange={setDelivSetting} />
          <div className="row"><button className="btn sm" type="button" onClick={() => act(() => patch(`/api/people/${id}`, { delivery: delivSetting }), 'Delivery setting saved')}>Save delivery setting</button></div>
        </div> : <div className="row"><button className="btn ghost sm" type="button" onClick={() => setDelivSetting(p.delivery.setting)}>Change for this person</button></div>)}
      </div>

      <DealMemo person={p} document={document} locked={locked || !canEdit} onSave={(deal) => act(() => patch(`/api/people/${id}`, { deal }), 'Deal memo saved')} />

      <div className="dsec">
        <h3>Agreement</h3>
        <p><a href={document.file} target="_blank" rel="noreferrer">{document.title}</a></p>
        <p className="muted mono" style={{ fontSize: 11, wordBreak: 'break-all' }}>File SHA-256 {document.sha256}</p>
        {signatures.length ? <ul style={{ paddingLeft: 18 }}>{signatures.map((s, i) => <li key={i}>{s.signer}: {s.signer_name}, {s.signed_at?.slice(0, 10)}</li>)}</ul> : <p className="muted">No signatures yet.</p>}
      </div>

      <div className="dsec">
        <h3>Call sheet</h3>
        <div className="field"><label>Call time offset (minutes from general call; negative is earlier)</label>
          <input type="text" inputMode="numeric" defaultValue={p.callOffset || 0} onBlur={(e) => canEdit && act(() => patch(`/api/people/${id}`, { callOffset: Number(e.target.value) || 0 }))} disabled={!canEdit} /></div>
      </div>

      {isProducer && !signatures.length && <div className="dsec"><button className="btn ghost sm" type="button" onClick={() => { if (window.confirm(`Remove ${p.name} from this project?`)) act(async () => { await del(`/api/people/${id}`); onClose(); }); }}>Remove from project</button></div>}
    </Drawer>
  );
}

export { Drawer, Toggle };
