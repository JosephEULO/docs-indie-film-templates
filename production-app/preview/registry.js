// Protecting a script in the preview. The rules, the fingerprint and the certificate are the app's own. Nothing is sent to a calendar or
// to anyone: a stamp here just waits a moment and then says it's done, with a made-up block.
import { cleanCopyright, cleanRead, cleanWriters, NO_COPYRIGHT, numberOf, REGISTRY } from '../web/src/lib/registry.js';
import * as SP from '../web/src/lib/screenplay.js';
import { fingerprintOf } from '../web/src/lib/sha256.js';

const NOTES = 'Everyone laughed at "More coffee?" and nobody noticed the lights. Scene 4 went by too fast to follow.';
export function makeRegistry({ rec, ok, docs, isOn, me }) {
  let n = 41; const kept = new Map(); const now = () => new Date().toISOString(); const day = (back) => new Date(Date.now() - back * 864e5).toISOString(); const no = (error, status = 400) => ok({ error }, status);
  const bloom = [...docs.values()].find((d) => d.title === 'Static Bloom')?.project;
  const seed = (id) => (id !== bloom ? { list: [], reads: [], copyright: { ...NO_COPYRIGHT } } : {
    reads: [{ id: 'read-1', heldOn: day(6).slice(0, 10), place: 'The studio, around the big table', readers: 'Ava as Rhea, Priya as June, Dev as the cook', notes: NOTES }], copyright: { ...NO_COPYRIGHT },
    list: [{ id: 'reg-41', n: 41, docId: null, title: 'Static Bloom, the first treatment', writers: 'Sam Rivera', draft: '', source: 'outside', status: 'registered', fingerprint: fingerprintOf(new TextEncoder().encode('Static Bloom, the first treatment')), fileName: 'static-bloom-treatment.pdf', size: 48213, by: 'Sam Rivera', askedAt: day(21), registeredAt: day(20), stamp: 'done', block: 930000, checkedAt: day(19), mine: true }],
  });
  const of = (id) => { if (!kept.has(id)) kept.set(id, seed(id)); return kept.get(id); };
  const draftOf = (d) => (d.lockedAt ? d.revision.sets.at(-1)?.name ?? 'White' : '');
  const why = (d, lockOn) => (lockOn && !d.lockedAt ? 'Lock the script first, so what you register is the finished draft.' : lockOn && d.revision.active ? `Finish the ${d.revision.current.toLowerCase()} pages first, then register the new draft.` : '');
  const view = (id) => { const o = of(id); const lockOn = isOn(id, 'review_lock');
    return ok({ registrations: [...o.list].reverse().map(({ n: x, ...r }) => ({ ...r, number: r.status === 'registered' ? numberOf(x, r.registeredAt) : '' })), reads: o.reads, copyright: o.copyright, lockOn, canEdit: true, canSettle: true,
      scripts: isOn(id, 'editor') ? [...docs.values()].filter((d) => d.project === id && !d.gone).map((d) => ({ id: d.id, title: d.title, writer: d.writer?.name ?? me().name, draft: draftOf(d), locked: Boolean(d.lockedAt), scenes: d.sceneCount, why: why(d, lockOn) })) : [] }); };
  const file = (id, r) => rec[`/api/projects/${id}/cot`]?.items.push({ id: `cot-${r.id}`, category: 'script', title: `${REGISTRY}: ${r.title}${r.draft ? `, ${r.draft} draft` : ''}`, party: r.writers, status: 'received', signed_on: r.registeredAt.slice(0, 10), expires_on: null, terms: '', link: `https://studio.theindiefilmcollective.org/#/project/${id}/registry`, note: `Registration ${numberOf(r.n, r.registeredAt)}.` });
  const add = (id, r) => { const o = of(id); if (o.list.some((x) => x.fingerprint === r.fingerprint)) return no('This exact file is already registered.', 409); const all = { ...r, n: ++n, id: `reg-${n}`, by: me().name, askedAt: now(), stamp: r.status === 'registered' ? 'sent' : 'none', block: null, checkedAt: now(), mine: true }; o.list.push(all); if (r.status === 'registered') file(id, all); return view(id); };

  return (method, path, b) => {
    let m = /^\/api\/registrations\/([^/]+)(?:\/(stamp|paid|file|proof))?$/.exec(path);
    if (m) {
      const [id, o] = [...kept].find(([, x]) => x.list.some((r) => r.id === m[1])) ?? []; const r = o?.list.find((x) => x.id === m[1]); if (!r) return no('That registration isn\'t here any more.', 404);
      if (m[2] === 'file' || m[2] === 'proof') return Promise.resolve(new Response(r.copy ?? 'Sample', { headers: { 'content-type': 'application/octet-stream' } }));
      if (m[2] === 'stamp') { if (r.stamp === 'sent' && Date.now() - Date.parse(r.registeredAt) > 4000) Object.assign(r, { stamp: 'done', block: 100001 }); r.checkedAt = now(); return view(id); }
      if (m[2] === 'paid') { Object.assign(r, { status: 'registered', registeredAt: now(), stamp: 'sent' }); file(id, r); return view(id); }
      o.list = o.list.filter((x) => x !== r); return view(id);
    }
    m = /^\/api\/projects\/([^/]+)\/(registry|table-reads|copyright)(?:\/([^/]+))?$/.exec(path); if (!m || !rec[`/api/projects/${m[1]}`]) return null; const id = m[1]; const o = of(id);
    try {
      if (m[2] === 'registry') {
        if (method === 'GET') return view(id); if (b.sure !== true) return no('Tick that you wrote it, or that the writers asked you to register it.'); const writers = cleanWriters(b.writers);
        if (m[3] === 'outside') return add(id, { docId: null, title: b.title, writers, draft: '', source: 'outside', status: 'waiting', fingerprint: b.fingerprint, fileName: b.fileName, size: b.size, registeredAt: null });
        const d = docs.get(b.docId); const stop = why(d, isOn(id, 'review_lock')); if (stop) return no(stop, 409); const copy = SP.toFountain(d.content); const bytes = new TextEncoder().encode(copy); const draft = draftOf(d);
        return add(id, { docId: d.id, title: d.title, writers, draft, source: 'app', status: 'registered', fingerprint: fingerprintOf(bytes), fileName: `${SP.fileBase(d.title)}${draft ? `-${draft.toLowerCase()}` : ''}.txt`, size: bytes.length, copy, registeredAt: now() });
      }
      if (m[2] === 'copyright') { o.copyright = cleanCopyright(b, o.copyright); return view(id); }
      if (method === 'DELETE') o.reads = o.reads.filter((r) => r.id !== m[3]); else { const r = cleanRead(b); if (m[3]) Object.assign(o.reads.find((x) => x.id === m[3]), r); else o.reads.push({ id: `read-${++n}`, ...r }); }
      return view(id);
    } catch (e) { return no(e.message); }
  };
}
