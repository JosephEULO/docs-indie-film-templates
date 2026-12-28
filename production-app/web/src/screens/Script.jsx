// Script & Breakdown: upload any supported script format; it's read in the browser into scenes, cast tags
// itself from the characters, and you tag the rest by category.
import { useState, useRef } from 'react';
import { get, post, del } from '../api.js';
import { ErrorNote, Loading, useAction, useLoad, useToast, eighthsLabel } from '../ui.jsx';
import { parseScriptFile } from '../lib/scriptParse.js';
import { ScriptDone } from './Business.jsx';

const CATS = [['cast', 'Cast', '--bd-cast'], ['extras', 'Extras', '--bd-extras'], ['props', 'Props', '--bd-props'], ['wardrobe', 'Wardrobe', '--bd-wardrobe'], ['vehicle', 'Vehicles', '--bd-vehicle'],
  ['sfx', 'Special effects', '--bd-sfx'], ['sound', 'Sound', '--bd-sound'], ['makeup', 'Makeup', '--bd-cast'], ['stunts', 'Stunts', '--bd-sfx'], ['set', 'Set dressing', '--bd-props']];
const FORMATS = ['Final Draft (.fdx)', 'Fountain', 'Highland', 'Fade In', 'Celtx (HTML)', 'Word (.docx)', 'RTF', 'PDF', 'Plain text'];

export default function Script({ project, canEdit, modules, reload }) {
  const data = useLoad(() => get(`/api/projects/${project.id}/script`), [project.id]);
  const [sel, setSel] = useState(null);
  const file = useRef(null);
  const up = useAction();
  const toast = useToast();

  const upload = (f) => up.run(async () => {
    const parsed = await parseScriptFile(f);
    if (!parsed.scenes.length) throw new Error('No scenes were found in that file. Check that it has scene headings like INT. KITCHEN - NIGHT.');
    const r = await post(`/api/projects/${project.id}/script`, { filename: f.name, format: parsed.format, pageCount: parsed.pageCount, warnings: parsed.warnings, scenes: parsed.scenes });
    toast(`${r.scenes} scenes imported`); setSel(null); data.reload();
  });

  if (data.loading) return <Loading />;
  if (data.error) return <ErrorNote error={data.error} />;
  const { script, scenes } = data.data;
  const scene = scenes.find((s) => s.id === sel) || scenes[0];
  const totalEighths = scenes.reduce((n, s) => n + (s.eighths || 0), 0);

  return (
    <div className="stack">
      {canEdit && (
        <div className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) upload(f); }}>
          <div>
            <h3>{script ? `Current draft: ${script.filename}` : 'Upload your script'}</h3>
            <p className="muted" style={{ marginTop: 4 }}>{script ? `${script.scene_count} scenes${script.page_count ? `, ${script.page_count} pages` : ''}. A new draft keeps your tags on scenes with the same number.` : 'Drop a file here or choose one. It\'s read on your device; only the scenes are saved.'}</p>
            <div className="fmts">{FORMATS.map((f) => <span key={f} className="tag">{f}</span>)}</div>
          </div>
          <div>
            <input ref={file} type="file" hidden accept=".fdx,.fountain,.spmd,.txt,.md,.highland,.fadein,.html,.htm,.celtx,.docx,.rtf,.pdf" onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) upload(f); }} />
            <button className="btn gold" type="button" disabled={up.busy} onClick={() => file.current.click()}>{up.busy ? 'Reading…' : script ? 'Upload a new draft' : 'Choose a file'}</button>
          </div>
        </div>
      )}
      <ErrorNote error={up.error} />
      {scenes.length > 0 && <ScriptDone project={project} modules={modules} reload={reload} />}
      {script?.warnings?.length > 0 && <p className="note">{script.warnings.join(' ')}</p>}
      {scenes.length > 0 ? (
        <div className="script-grid">
          <section className="panel">
            <div className="panel-h"><h3>Scenes</h3><span className="muted mono">{scenes.length} scenes · {eighthsLabel(totalEighths)} pages</span></div>
            <div>{scenes.map((s) => (
              <button key={s.id} type="button" className="scene" aria-pressed={scene?.id === s.id} onClick={() => setSel(s.id)}>
                <span className="no">{s.number}</span>
                <span><span className="slug">{s.heading}</span><span className="sub" style={{ display: 'block' }}>{s.summary || s.characters.join(', ')}</span></span>
                <span className="pg">{eighthsLabel(s.eighths || 0)}</span>
              </button>
            ))}</div>
          </section>
          {scene && <Breakdown key={scene.id} scene={scene} canEdit={canEdit} onChange={data.reload} />}
        </div>
      ) : !canEdit && <p className="muted">No script yet.</p>}
    </div>
  );
}

function Breakdown({ scene, canEdit, onChange }) {
  const [cat, setCat] = useState('props');
  const [label, setLabel] = useState('');
  const a = useAction();
  return (
    <aside className="panel" style={{ position: 'sticky', top: 70 }}>
      <div className="panel-h"><div><p className="eyebrow">Scene {scene.number}</p><h3 className="mono" style={{ fontSize: 14 }}>{scene.heading}</h3></div></div>
      <div className="panel-b">
        {CATS.map(([k, l, color]) => {
          const items = scene.items.filter((i) => i.category === k);
          if (!items.length) return null;
          return (
            <div key={k} className="bd-cat" style={{ marginBottom: 10 }}>
              <div className="eyebrow">{l}</div>
              <div className="chips">{items.map((i) => (
                <span key={i.id} className="chip" style={{ color: `var(${color})` }}><span>{i.label}</span>
                  {canEdit && <button type="button" className="ic" style={{ marginLeft: 6, padding: '0 5px' }} aria-label={`Remove ${i.label}`} onClick={() => a.run(async () => { await del(`/api/breakdown/${i.id}`); onChange(); })}>×</button>}</span>
              ))}</div>
            </div>
          );
        })}
        {canEdit && (
          <form className="row" onSubmit={(e) => { e.preventDefault(); a.run(async () => { await post(`/api/scenes/${scene.id}/items`, { category: cat, label }); setLabel(''); onChange(); }); }}>
            <select className="inp" value={cat} onChange={(e) => setCat(e.target.value)} style={{ width: 'auto' }} aria-label="Category">{CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Add an element" style={{ flex: 1, minWidth: 120 }} />
            <button className="btn sm" disabled={a.busy || !label.trim()}>Tag</button>
          </form>
        )}
        <ErrorNote error={a.error} />
        {scene.body && <div className="screenplay" style={{ whiteSpace: 'pre-wrap', maxHeight: 420, overflowY: 'auto' }}>{scene.body}</div>}
      </div>
    </aside>
  );
}
