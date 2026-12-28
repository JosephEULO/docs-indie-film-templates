// Something typed and saved by itself a moment later. It lives outside the screens, so the panel, the paper beside it and a phone being
// folded all read the same words, and closing any of them never drops what's waiting to be saved.

/** `load` fetches it, `pick` takes the part that's edited, `save` sends that part back (and may answer with the whole thing afresh). */
export function makeDraft({ load, pick, save, wait = 900, set = setTimeout, clear = clearTimeout }) {
  let s = { all: null, now: null, loading: true, error: null, dirty: false, saving: false, saveError: null, ui: {} }; const ears = new Set(); let turn = 0; let timer = null; let going = null; let ask = 0;
  const put = (p) => { s = { ...s, ...p }; ears.forEach((f) => f()); };
  const later = () => { clear(timer); timer = set(send, wait); };
  async function send() {
    clear(timer); if (going) { await going; return s.dirty && !s.saveError ? send() : undefined; } if (!s.dirty) return undefined;
    const mine = turn; put({ saving: true, saveError: null });
    going = (async () => { try { const all = await save(s.now, s.all); put({ ...(all ? { all } : {}), dirty: turn !== mine }); } catch (e) { put({ saveError: e }); } })();
    await going; going = null; put({ saving: false }); if (s.dirty && !s.saveError) later(); return undefined;
  }
  return {
    get: () => s, on: (f) => { ears.add(f); return () => ears.delete(f); },
    async reload() { const mine = ++ask; put({ loading: true, error: null }); try { const all = await load(); if (mine === ask) put({ all, loading: false, ...(s.dirty || s.saving ? {} : { now: pick(all) }) }); } catch (error) { if (mine === ask) put({ loading: false, error }); } },
    change(p) { turn += 1; put({ now: { ...s.now, ...(typeof p === 'function' ? p(s.now) : p) }, dirty: true }); later(); },
    /** The server already has these. */
    take(p) { put({ now: { ...s.now, ...(typeof p === 'function' ? p(s.now) : p) } }); },
    /** Something beside the words changed, like a file that finished uploading. */
    know(p) { put({ all: { ...s.all, ...(typeof p === 'function' ? p(s.all) : p) } }); },
    replace(all) { put({ all, now: pick(all), dirty: false, saveError: null }); },
    look: (ui) => put({ ui: { ...s.ui, ...ui } }), save: send,
  };
}
export const savedWord = (s) => (s.saveError ? 'Not saved' : s.saving || s.dirty ? 'Saving' : 'Saved');
