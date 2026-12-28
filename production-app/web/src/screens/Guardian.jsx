// A parent or guardian signs for a minor from the link emailed to them. No account needed.
import { useState, Fragment } from 'react';
import { get, post } from '../api.js';
import { ErrorNote, Loading, useAction, useLoad } from '../ui.jsx';

export default function Guardian({ token }) {
  const r = useLoad(() => get(`/api/guardian/${token}`), [token]);
  const [f, setF] = useState({ typedName: '', confirm: false });
  const [done, setDone] = useState(false);
  const a = useAction();
  if (r.loading) return <main className="wrap"><Loading /></main>;
  if (r.error) return <main className="wrap"><ErrorNote error={r.error} /></main>;
  const g = r.data;
  if (done || g.status !== 'Awaiting guardian') return <main className="wrap" style={{ maxWidth: 620 }}><h1>Thank you</h1><p className="muted" style={{ marginTop: 8 }}>{done ? `You signed for ${g.minorName}. The producer countersigns next.` : 'There\'s nothing waiting for your signature.'}</p></main>;
  const d = g.deal || {};
  return (
    <main className="wrap" style={{ maxWidth: 680 }}>
      <p className="eyebrow">Guardian signature</p>
      <h1>{g.projectTitle}</h1>
      <p className="muted" style={{ marginTop: 8 }}>{g.guardianName}, {g.minorName} is under 18 and has signed their agreement as {g.role || (g.kind === 'actor' ? 'cast' : 'crew')}. As their parent or guardian, please read it and sign below. Nothing counts as signed until you do.</p>
      <section className="panel panel-b" style={{ marginTop: 16 }}>
        <h3>The agreement</h3>
        <p style={{ marginTop: 6 }}><a href={g.document.file} target="_blank" rel="noreferrer">{g.document.title}</a></p>
        <dl className="kv">{[['Compensation', (d.compensation || []).join(', ').replace(/_/g, ' ')], ['Production company', d.productionCompany], ['Producer', d.producerName]].map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v || '—'}</dd></Fragment>)}</dl>
      </section>
      <form className="panel panel-b" style={{ marginTop: 16 }} onSubmit={(e) => { e.preventDefault(); a.run(async () => { await post(`/api/guardian/${token}/sign`, f); setDone(true); }); }}>
        <div className="field"><label>Type your full name ({g.guardianName})</label><input type="text" value={f.typedName} onChange={(e) => setF({ ...f, typedName: e.target.value })} /></div>
        <label className="row" style={{ alignItems: 'center' }}><input className="chk" type="checkbox" checked={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.checked })} /> I am {g.minorName}'s parent or legal guardian, I have read the agreement, and I sign it on their behalf.</label>
        <div className="row"><button className="btn gold" disabled={a.busy}>Sign</button></div>
        <ErrorNote error={a.error} />
      </form>
    </main>
  );
}
