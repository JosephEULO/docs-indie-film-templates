// The Story Department's rules, without a screen: what an idea is called, and how what someone writes gets saved.
export const TYPES = ['Feature', 'Short', 'Series', 'Documentary', 'Music video'];
export const nameOf = (i) => i.title || i.body.split('\n').find((l) => l.trim())?.trim().slice(0, 60) || (i.kind === 'script' ? 'Imported script' : 'Untitled idea');
export const joinWords = (a, b) => (!a ? b : /\s$/.test(a) ? a + b : `${a} ${b}`);
export const dayOf = (iso) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');

export function foldersOf({ napkins, scripts, away }) {
  return [{ id: 'napkins', label: 'Napkin Ideas', items: napkins }, { id: 'scripts', label: 'Imported scripts', items: scripts }, ...(away.length ? [{ id: 'away', label: 'Put away', items: away }] : [])];
}
/** An idea nobody has written on yet is opened again, so pressing "New idea" twice doesn't leave blanks behind. */
export const blankOf = (napkins) => napkins.find((i) => !i.title && !i.body && !i.project);

/**
 * Saves words as they're written. One save at a time: whatever is typed while one is on its way goes with the next. When someone
 * else changed the same idea, nothing is overwritten until the writer picks whose words stay.
 */
export function makeSaver({ item, send, onChange, wait = 900 }) {
  let f = { title: item.title, body: item.body }; let saved = f; let version = item.version; let busy = null; let timer = null;
  let status = 'saved'; let theirs = null; let why = '';   // saved | waiting | saving | conflict | error
  const same = () => f.title === saved.title && f.body === saved.body;
  const now = () => ({ ...f, status, theirs, why });
  const tell = (s) => { status = s; onChange(now()); };
  const flush = async () => {
    clearTimeout(timer);
    while (busy) await busy;
    if (theirs) return;
    if (same()) { if (status !== 'saved') tell('saved'); return; }
    const sent = f; tell('saving');
    busy = Promise.resolve().then(() => send({ ...sent, baseVersion: version })).then((r) => { version = r.version; saved = sent; tell(same() ? 'saved' : 'waiting'); }, (e) => {
      if (e.data?.code === 'conflict') { theirs = e.data.item; tell('conflict'); } else { why = e.message; tell('error'); }
    }).finally(() => { busy = null; });
    await busy;
  };
  return {
    now, flush,
    change(p) { f = { ...f, ...p }; if (theirs) { onChange(now()); return; } clearTimeout(timer); timer = setTimeout(flush, wait); tell('waiting'); },
    async settle(mine) { version = theirs.version; saved = { title: theirs.title, body: theirs.body }; theirs = null; if (mine) await flush(); else { f = saved; tell('saved'); } },
  };
}
