// Chain of Title: does the film own what it needs? Every cast and crew agreement checked, outside rights and releases
// tracked, the project's shared deal details, the studio's own templates, and a packet to print or download.
// The agreements stay the Collective's originals, word for word; fixes only fill in the blanks on a deal memo.
import { useState } from 'react';
import { get, post, put, patch, del, getToken } from '../api.js';
import { Avatar, Pill, ErrorNote, Loading, useAction, useLoad, useToast, fmtDate } from '../ui.jsx';

const STATE = {
  clear: ['Clear', 'ok'], gaps: ['Gaps', 'bad'], signing: ['Signing', 'info'], ready_to_send: ['Memo ready to send', 'info'], not_ready: ['Memo has gaps', 'warn'],
};
const ITEM_STATE = { clear: ['Clear', 'ok'], open: ['Open', 'warn'], expired: ['Expired', 'bad'], no_copy: ['No copy linked', 'warn'] };
const LEVEL = { blocker: ['Must fix', 'bad'], warning: ['Check', 'warn'], info: ['Note', 'info'] };
const SIGNER = { person: 'Signed', guardian: 'Guardian', producer: 'Producer' };

export default function ChainOfTitle({ project, isProducer, canEdit, sub }) {
  const r = useLoad(() => get(`/api/projects/${project.id}/cot`), [project.id]);
  if (r.loading) return <Loading />;
  if (r.error) return <ErrorNote error={r.error} />;
  const d = r.data;
  const s = d.summary;
  const views = [['agreements', 'Cast & crew agreements'], ['rights', 'Rights & releases'], ['details', 'Shared details'], ['templates', 'Templates'], ['packet', 'Packet']];
  const view = views.some(([k]) => k === sub) ? sub : 'agreements';
  const stats = [['Agreements clear', `${s.clear}/${s.people}`], ['Not signed yet', s.notSigned], ['Gaps to fix', s.gaps, true], ['Rights still open', s.openItems, true], ['Expired or expiring', s.expired + s.expiringSoon, true]];
  return (
    <>
      <section className="panel panel-b" style={{ marginBottom: 14 }}>
        <Pill tone={s.readyForDelivery ? 'ok' : 'warn'}>{s.readyForDelivery ? 'Ready for delivery' : 'Not ready for delivery yet'}</Pill>{' '}
        <span className="muted">{s.readyForDelivery
          ? 'Every agreement is signed and checks out, and every outside right is in hand. Download the packet for your distributor or insurer.'
          : readinessLine(s)}</span>
      </section>
      <div className="strip">{stats.map(([l, n, alert]) => <div key={l} className={`stat${alert && n ? ' alert' : ''}`}><div className="n">{n}</div><div className="l">{l}</div></div>)}</div>
      <nav className="tabs" style={{ marginTop: 6 }}>{views.map(([k, l]) => <a key={k} href={`#/project/${project.id}/cot/${k}`} aria-current={k === view ? 'page' : undefined}>{l}</a>)}</nav>
      {view === 'agreements' && <Agreements d={d} project={project} isProducer={isProducer} reload={r.reload} />}
      {view === 'rights' && <Rights d={d} project={project} canEdit={canEdit} isProducer={isProducer} reload={r.reload} />}
      {view === 'details' && <Details d={d} project={project} isProducer={isProducer} reload={r.reload} />}
      {view === 'templates' && <Templates d={d} project={project} isProducer={isProducer} reload={r.reload} />}
      {view === 'packet' && <Packet d={d} project={project} />}
    </>
  );
}

function readinessLine(s) {
  const parts = [];
  if (!s.people) parts.push('nobody is on the project yet');
  if (s.notSigned) parts.push(`${s.notSigned} ${s.notSigned === 1 ? 'person hasn\'t' : 'people haven\'t'} signed`);
  if (s.gaps) parts.push(`${s.gaps} signed ${s.gaps === 1 ? 'agreement has a gap' : 'agreements have gaps'}`);
  if (s.openItems) parts.push(`${s.openItems} outside ${s.openItems === 1 ? 'right is' : 'rights are'} still open`);
  return parts.length ? `${parts.join(', ')}.`.replace(/^./, (c) => c.toUpperCase()) : '';
}

function Agreements({ d, project, isProducer, reload }) {
  const a = useAction();
  const toast = useToast();
  const [overriding, setOverriding] = useState(null);
  const [reason, setReason] = useState('');
  const fixOne = (personId, field) => a.run(async () => { await post(`/api/projects/${project.id}/cot/fix`, { personId, fields: { [field]: true } }); toast('Filled in'); reload(); });
  const fixAll = () => a.run(async () => { const o = await post(`/api/projects/${project.id}/cot/fix`, { all: true }); toast(`Filled in for ${o.changed.length} ${o.changed.length === 1 ? 'person' : 'people'}`); reload(); });
  const override = (personId, key) => a.run(async () => { await post(`/api/projects/${project.id}/cot/override`, { personId, key, reason }); setOverriding(null); setReason(''); toast('Marked as checked'); reload(); });
  const undo = (personId, key) => a.run(async () => { await post(`/api/projects/${project.id}/cot/override`, { personId, key, remove: true }); reload(); });
  return (
    <section className="panel">
      <div className="panel-h"><h3>Cast & crew agreements</h3>
        {isProducer && d.summary.fixes > 0 && <button className="btn gold sm" type="button" disabled={a.busy} onClick={fixAll}>Fill in {d.summary.fixes} suggested {d.summary.fixes === 1 ? 'blank' : 'blanks'}</button>}</div>
      <div className="panel-b">
        <p className="muted" style={{ marginTop: 0 }}>Each person's agreement is checked against the Collective's original: the right document and version, every signature (a guardian's too for anyone under 18), the exact file signed, and the blanks on the deal memo. While this module is on, a deal memo with something marked "Must fix" doesn't go out until it's fixed or you mark it as checked with a reason.</p>
        <ErrorNote error={a.error} />
        {!d.people.length && <p className="muted">Nobody's on the project yet. Add cast and crew in Cast & Crew.</p>}
        <div style={{ display: 'grid', gap: 12 }}>{d.people.map((p) => {
          const [label, tone] = STATE[p.state] || [p.state, ''];
          const shown = p.issues.filter((i) => i.level !== 'info' || !i.overridden);
          return (
            <div key={p.id} className="panel panel-b" style={{ boxShadow: 'none' }}>
              <div className="row" style={{ justifyContent: 'space-between', marginTop: 0 }}>
                <div className="who"><Avatar name={p.name} /><div><b>{p.legalName || p.name}</b><span>{p.role || (p.kind === 'actor' ? 'Cast' : 'Crew')}{p.isMinor ? ' · under 18' : ''} · {p.status}</span></div></div>
                <Pill tone={tone}>{label}</Pill>
              </div>
              <p className="muted" style={{ fontSize: 12.5, margin: '8px 0 0' }}>{p.document.title}
                {p.signatures.length > 0 && <> · {p.signatures.map((x) => `${SIGNER[x.signer]}: ${x.signer_name}, ${x.signed_at.slice(0, 10)}${x.method === 'docusign' ? ' (DocuSign)' : ''}`).join(' · ')}</>}
                {p.waitingOn.length > 0 && p.stage !== 'not_signed' && <> · Waiting on: {p.waitingOn.map((w) => (w === 'person' ? 'their signature' : w === 'guardian' ? `guardian (${p.guardianName || 'not named'})` : 'your countersignature')).join(', ')}</>}
              </p>
              {shown.length === 0 && <p style={{ margin: '8px 0 0', fontSize: 13 }}>Nothing to fix.</p>}
              {shown.length > 0 && <ul style={{ margin: '10px 0 0', paddingLeft: 0, listStyle: 'none', display: 'grid', gap: 8 }}>{shown.map((i) => (
                <li key={i.key} style={{ fontSize: 13, opacity: i.overridden ? 0.65 : 1 }}>
                  <Pill tone={i.overridden ? '' : LEVEL[i.level][1]}>{i.overridden ? 'Checked' : LEVEL[i.level][0]}</Pill> {i.text}
                  {i.overridden && <span className="muted"> Marked as checked by {i.overridden.by || 'a producer'}: "{i.overridden.reason}"{isProducer && <> <button className="btn ghost sm" type="button" onClick={() => undo(p.id, i.key)}>Undo</button></>}</span>}
                  {!i.overridden && i.fix && p.stage === 'not_signed' && isProducer && (
                    <span> <button className="btn sm" type="button" disabled={a.busy} onClick={() => fixOne(p.id, i.fix.field)}>Fill in "{String(i.fix.value)}"</button> <span className="muted">from {i.fix.source}</span></span>)}
                  {!i.overridden && i.overridable && i.level !== 'info' && isProducer && overriding !== `${p.id}|${i.key}` && (
                    <> <button className="btn ghost sm" type="button" onClick={() => { setOverriding(`${p.id}|${i.key}`); setReason(''); }}>Mark as checked</button></>)}
                  {overriding === `${p.id}|${i.key}` && (
                    <div className="row" style={{ marginTop: 6 }}>
                      <input className="inp" style={{ flex: '1 1 240px' }} placeholder="Why it's OK (kept on the record)" value={reason} onChange={(e) => setReason(e.target.value)} />
                      <button className="btn gold sm" type="button" disabled={a.busy} onClick={() => override(p.id, i.key)}>Save</button>
                      <button className="btn ghost sm" type="button" onClick={() => setOverriding(null)}>Cancel</button>
                    </div>)}
                </li>
              ))}</ul>}
              {p.stage !== 'not_signed' && shown.some((i) => i.fix) && <p className="note">They've signed, so the deal memo is part of the agreement now. A change needs their acceptance.</p>}
            </div>
          );
        })}</div>
      </div>
    </section>
  );
}

const blankItem = { category: 'location', title: '', party: '', status: 'needed', signedOn: '', expiresOn: '', terms: '', link: '', note: '', templateId: '' };

function Rights({ d, project, canEdit, isProducer, reload }) {
  const a = useAction();
  const toast = useToast();
  const [form, setForm] = useState(null);
  const set = (k, v) => setForm({ ...form, [k]: v });
  const save = () => a.run(async () => {
    const body = { ...form }; delete body.id;
    if (form.id) await patch(`/api/cot/items/${form.id}`, body); else await post(`/api/projects/${project.id}/cot/items`, body);
    setForm(null); toast('Saved'); reload();
  });
  const edit = (i) => setForm({ id: i.id, category: i.category, title: i.title, party: i.party, status: i.status, signedOn: i.signed_on || '', expiresOn: i.expires_on || '', terms: i.terms, link: i.link, note: i.note });
  const remove = (i) => a.run(async () => { await del(`/api/cot/items/${i.id}`); toast('Removed'); reload(); });
  const fromTemplate = (id) => { const t = d.templates.find((x) => x.id === id); setForm({ ...blankItem, templateId: id, category: t?.category || 'other', title: t?.name || '', link: '' }); };
  const groups = Object.keys(d.categories).filter((c) => d.items.some((i) => i.category === c));
  return (
    <section className="panel">
      <div className="panel-h"><h3>Rights & releases</h3>{canEdit && !form && <button className="btn gold sm" type="button" onClick={() => setForm({ ...blankItem })}>+ Add a right or release</button>}</div>
      <div className="panel-b">
        <p className="muted" style={{ marginTop: 0 }}>Everything the film needs besides cast and crew: the script and any story it's based on, music, locations, people and artwork on camera, archival footage, insurance. Link the signed copy (a Google Drive or Dropbox link works) so the packet can point to it.</p>
        <ErrorNote error={a.error} />
        {form && (
          <div className="panel panel-b" style={{ boxShadow: 'none', marginBottom: 14 }}>
            {!form.id && d.templates.length > 0 && (
              <div className="field"><label>Start from one of your studio's templates (optional)</label>
                <select className="inp" value={form.templateId} onChange={(e) => (e.target.value ? fromTemplate(e.target.value) : set('templateId', ''))}>
                  <option value="">No template</option>{d.templates.map((t) => <option key={t.id} value={t.id}>{t.name}{t.lawyer_approved ? ' (lawyer-approved)' : ''}</option>)}
                </select></div>)}
            {form.templateId && d.templates.find((t) => t.id === form.templateId)?.link && <p className="note">Template document: <a href={d.templates.find((t) => t.id === form.templateId).link} target="_blank" rel="noreferrer">open it</a>. Fill it in and get it signed, then link the signed copy below.</p>}
            <div className="field"><label>What it covers</label><input className="inp" value={form.title} placeholder='e.g. "Diner location release" or "Song: Night Bus"' onChange={(e) => set('title', e.target.value)} /></div>
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <div className="field" style={{ flex: '1 1 220px' }}><label>Kind</label><select className="inp" value={form.category} onChange={(e) => set('category', e.target.value)}>{Object.entries(d.categories).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
              <div className="field" style={{ flex: '1 1 220px' }}><label>Who grants it</label><input className="inp" value={form.party} placeholder="The owner, the band, the writer..." onChange={(e) => set('party', e.target.value)} /></div>
              <div className="field" style={{ flex: '1 1 160px' }}><label>Status</label><select className="inp" value={form.status} onChange={(e) => set('status', e.target.value)}>{Object.entries(d.statuses).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            </div>
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <div className="field" style={{ flex: '1 1 160px' }}><label>Signed on</label><input type="date" value={form.signedOn} onChange={(e) => set('signedOn', e.target.value)} /></div>
              <div className="field" style={{ flex: '1 1 160px' }}><label>Expires (if it does)</label><input type="date" value={form.expiresOn} onChange={(e) => set('expiresOn', e.target.value)} /></div>
            </div>
            <div className="field"><label>Terms (territory, length, media, fee)</label><input className="inp" value={form.terms} onChange={(e) => set('terms', e.target.value)} /></div>
            <div className="field"><label>Link to the signed copy (https://)</label><input className="inp" value={form.link} onChange={(e) => set('link', e.target.value)} /></div>
            <div className="field"><label>Note</label><input className="inp" value={form.note} onChange={(e) => set('note', e.target.value)} /></div>
            <div className="row"><button className="btn gold" type="button" disabled={a.busy} onClick={save}>Save</button><button className="btn ghost" type="button" onClick={() => setForm(null)}>Cancel</button></div>
          </div>
        )}
        {!d.items.length && !form && <p className="muted">Nothing tracked yet. Start with the script rights, then any music and locations.</p>}
        {groups.map((g) => (
          <div key={g} style={{ marginTop: 12 }}>
            <h3 style={{ fontSize: 14 }}>{d.categories[g]}</h3>
            <div className="tscroll"><table>
              <thead><tr><th>Item</th><th>Status</th><th>Signed</th><th>Expires</th><th>Copy</th><th /></tr></thead>
              <tbody>{d.items.filter((i) => i.category === g).map((i) => {
                const [l, tone] = ITEM_STATE[i.state];
                return (
                  <tr key={i.id}>
                    <td><b>{i.title}</b><div className="muted" style={{ fontSize: 12 }}>{[i.party, i.terms].filter(Boolean).join(' · ')}</div></td>
                    <td><Pill tone={tone}>{i.state === 'clear' ? d.statuses[i.status] : l}</Pill>{i.state !== 'clear' && i.state !== 'expired' && <div className="muted" style={{ fontSize: 12 }}>{d.statuses[i.status]}</div>}</td>
                    <td className="muted">{fmtDate(i.signed_on) || '—'}</td>
                    <td className="muted">{fmtDate(i.expires_on) || '—'}{i.expiringSoon && <div><Pill tone="warn">Within 60 days</Pill></div>}</td>
                    <td>{i.link ? <a href={i.link} target="_blank" rel="noreferrer">Open</a> : <span className="muted">—</span>}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{canEdit && <button className="btn ghost sm" type="button" onClick={() => edit(i)}>Edit</button>}{isProducer && <button className="btn ghost sm" type="button" disabled={a.busy} onClick={() => remove(i)}>Remove</button>}</td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Details({ d, project, isProducer, reload }) {
  const [v, setV] = useState(d.defaults || {});
  const a = useAction();
  const toast = useToast();
  return (
    <section className="panel panel-b">
      <h2>Shared details</h2>
      <p className="muted" style={{ marginTop: 6 }}>Enter these once for the project. New cast and crew start with them on their deal memo, and Chain of Title suggests them wherever a memo is missing one. They fill in blanks only; the agreements' wording never changes.</p>
      {d.defaultFields.map(([k, l]) => (
        <div className="field" key={k}><label>{l}</label>
          <input className="inp" disabled={!isProducer} inputMode={k === 'terminationDays' ? 'numeric' : undefined} value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></div>
      ))}
      {isProducer && <div className="row"><button className="btn gold" type="button" disabled={a.busy} onClick={() => a.run(async () => { const o = await put(`/api/projects/${project.id}/cot/defaults`, { defaults: v }); setV(o.defaults); toast('Saved'); reload(); })}>Save</button></div>}
      <ErrorNote error={a.error} />
    </section>
  );
}

function Templates({ d, project, isProducer, reload }) {
  const a = useAction();
  const toast = useToast();
  const [f, setF] = useState({ name: '', category: 'location', link: '', lawyerApproved: false, note: '' });
  return (
    <div className="studio-grid">
      <section className="panel">
        <div className="panel-h"><h3>Your studio's templates</h3></div>
        <div className="panel-b">
          <p className="muted" style={{ marginTop: 0 }}>Cast and crew use the Collective's Actor's Bill of Rights and Collaborators Bill of Rights agreements, built in. For everything else (location, appearance and music releases), add your own documents here, ideally ones your lawyer has approved. Every project in this studio can start from them. The app doesn't write release wording.</p>
          <ul style={{ paddingLeft: 18 }}>
            {Object.values(d.documents).map((doc) => <li key={doc.key}><a href={doc.file} target="_blank" rel="noreferrer">{doc.title}</a> <Pill tone="ok">{doc.lawyerApproved ? 'Built in, lawyer-approved' : 'Built in'}</Pill></li>)}
            {d.templates.map((t) => (
              <li key={t.id} style={{ marginTop: 6 }}>{t.link ? <a href={t.link} target="_blank" rel="noreferrer">{t.name}</a> : t.name} <span className="muted">· {d.categories[t.category]}</span> {t.lawyer_approved ? <Pill tone="ok">Lawyer-approved</Pill> : <Pill tone="warn">Not marked lawyer-approved</Pill>}
                {t.note && <div className="muted" style={{ fontSize: 12 }}>{t.note}</div>}
                {isProducer && <button className="btn ghost sm" type="button" disabled={a.busy} onClick={() => a.run(async () => { await del(`/api/cot/templates/${t.id}`); toast('Removed'); reload(); })}>Remove</button>}</li>
            ))}
          </ul>
        </div>
      </section>
      {isProducer && <section className="panel panel-b">
        <h3>Add a template</h3>
        <div className="field"><label>Name</label><input className="inp" value={f.name} placeholder="Location release (our lawyer, 2026)" onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div className="field"><label>Kind</label><select className="inp" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{Object.entries(d.categories).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div className="field"><label>Link to the document (https://)</label><input className="inp" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} /></div>
        <label className="chk"><input type="checkbox" checked={f.lawyerApproved} onChange={(e) => setF({ ...f, lawyerApproved: e.target.checked })} /> A lawyer approved this document</label>
        <div className="field"><label>Note</label><input className="inp" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
        <div className="row"><button className="btn gold" type="button" disabled={a.busy} onClick={() => a.run(async () => { await post(`/api/projects/${project.id}/cot/templates`, f); setF({ name: '', category: 'location', link: '', lawyerApproved: false, note: '' }); toast('Template added'); reload(); })}>Add template</button></div>
        <ErrorNote error={a.error} />
      </section>}
    </div>
  );
}

function Packet({ d, project }) {
  const a = useAction();
  const download = () => a.run(async () => {
    const res = await fetch(`/api/projects/${project.id}/cot/packet.csv`, { headers: { Authorization: `Bearer ${getToken()}` } });
    if (!res.ok) throw new Error('The download didn\'t work. Please try again.');
    const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || 'chain-of-title.csv';
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement('a'); link.href = url; link.download = name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  return (
    <section className="panel">
      <div className="panel-h"><h3>Chain of Title packet</h3>
        <div className="row" style={{ marginTop: 0 }}><button className="btn sm" type="button" disabled={a.busy} onClick={download}>Download CSV</button><button className="btn gold sm" type="button" onClick={() => window.print()}>Print or save as PDF</button></div></div>
      <ErrorNote error={a.error} />
      <div className="panel-b paper" style={{ fontSize: 13 }}>
        <h2 style={{ marginTop: 0 }}>{d.project.title}: Chain of Title</h2>
        <p className="muted">Prepared {fmtDate(d.generatedAt.slice(0, 10))}. {d.summary.readyForDelivery ? 'All agreements signed and checked; all outside rights in hand.' : readinessLine(d.summary)}</p>
        <h3>Cast and crew agreements</h3>
        <div className="tscroll"><table>
          <thead><tr><th>Name</th><th>Role</th><th>Document</th><th>Signatures</th><th>State</th></tr></thead>
          <tbody>{d.people.map((p) => (
            <tr key={p.id}><td>{p.legalName || p.name}{p.isMinor ? ' (minor)' : ''}</td><td>{p.role}</td>
              <td>{p.document.title}<div className="mono muted" style={{ fontSize: 10.5, wordBreak: 'break-all' }}>SHA-256 {p.document.sha256}</div></td>
              <td>{p.signatures.length ? p.signatures.map((x, i) => <div key={i}>{SIGNER[x.signer]}: {x.signer_name}, {x.signed_at.slice(0, 10)}{x.method === 'docusign' ? ' (DocuSign)' : ''}</div>) : <span className="muted">Not signed</span>}</td>
              <td>{(STATE[p.state] || [p.state])[0]}</td></tr>
          ))}</tbody>
        </table></div>
        <h3 style={{ marginTop: 18 }}>Rights and releases</h3>
        {d.items.length ? <div className="tscroll"><table>
          <thead><tr><th>Kind</th><th>Item</th><th>Granted by</th><th>Status</th><th>Signed</th><th>Expires</th><th>Copy</th></tr></thead>
          <tbody>{d.items.map((i) => (
            <tr key={i.id}><td>{d.categories[i.category]}</td><td>{i.title}{i.terms && <div className="muted" style={{ fontSize: 12 }}>{i.terms}</div>}</td><td>{i.party}</td>
              <td>{i.expired ? 'Expired' : d.statuses[i.status]}</td><td>{i.signed_on || '—'}</td><td>{i.expires_on || '—'}</td><td style={{ wordBreak: 'break-all' }}>{i.link || '—'}</td></tr>
          ))}</tbody>
        </table></div> : <p className="muted">None tracked.</p>}
        <p className="muted" style={{ marginTop: 18, fontSize: 11.5 }}>Each SHA-256 identifies the exact agreement file that was signed. This list is a record kept by the production; it isn't legal advice.</p>
      </div>
    </section>
  );
}
