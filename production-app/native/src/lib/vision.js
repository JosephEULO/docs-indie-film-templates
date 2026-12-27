// The vision book as it's worked on (module 'vision_book'): one draft its screens and its side panel share, saved by itself like the
// plan, and the pictures, which are fetched once and kept while the project is open.
import { useSyncExternalStore } from 'react';
import { addLook, changesIn, cleanBook, LIMITS, looksOfRef, mergeBooks } from '../../../web/src/lib/visionBook.js';
import { makeShared } from './plan.js';

const RULES = { part: 'book', clean: cleanBook, changes: changesIn, merge: mergeBooks };
/** `api` is { get, patch, post }; handed in so the rules can be tested without a server. */
export function makeVision(itemId, { get, patch, post, ...timers }) {
  const at = `/api/story/${itemId}/vision`; const v = makeShared(RULES, { load: () => get(at), send: (b) => patch(at, b), ...timers });
  let pics = { small: {}, large: {} }; const ears = new Set(); const asked = new Set(); const put = (size, more) => { pics = { ...pics, [size]: { ...pics[size], ...more } }; ears.forEach((f) => f()); };
  return {
    ...v,
    pictures: {
      now: () => pics, on: (f) => { ears.add(f); return () => ears.delete(f); },
      async wall() { try { put('small', (await get(`${at}/pictures`)).pictures); } catch { /* the wall shows each picture's colors instead */ } },
      async open(id) { if (pics.large[id] || asked.has(id)) return; asked.add(id); try { put('large', { [id]: (await get(`${at}/pictures/${id}`)).picture }); } catch { asked.delete(id); } },
    },
    /** Adds pictures one after another. A bad one is skipped and named; the rest still go in. With `look`, they go in that look too. */
    async bring(files, shrink, look = '') {
      const room = LIMITS.refs - v.d.get().now.refs.length; const list = files.slice(0, Math.max(0, room)); const bad = []; const ids = [];
      for (const [i, file] of list.entries()) {
        v.d.look({ adding: { n: i + 1, of: list.length } });
        try {
          const p = await shrink(file); const { id } = await post(`${at}/pictures`, { small: p.small, large: p.large }); put('small', { [id]: `data:image/jpeg;base64,${p.small}` }); put('large', { [id]: `data:image/jpeg;base64,${p.large}` });
          const now = v.d.get().now; const ref = { id, note: '', from: '', w: p.w, h: p.h, colors: p.colors };
          v.act({ refs: [...now.refs, ref], ...(look ? { looks: now.looks.map((l) => (l.id === look ? { ...l, pics: [...l.pics, id] } : l)) } : {}) }, 'adding the picture'); ids.push(id);
        } catch (e) { bad.push(e.message); }
      }
      v.d.look({ adding: null, troubleAt: look ?? '', trouble: [...new Set(bad), ...(files.length > list.length ? [`The book holds ${LIMITS.refs} references, so ${files.length - list.length} didn't fit.`] : [])].join(' ') }); return ids;
    },
    /** A look made from one picture: its colors, and the picture itself. */
    lookFrom(ref) { const now = v.d.get().now; const r = addLook(now, { colors: ref.colors ?? [], pics: ref.colors ? [ref.id] : [] }); v.act(r.change, 'making the look'); return r.id; },
  };
}
export const usePictures = (v) => useSyncExternalStore(v.pictures.on, v.pictures.now, v.pictures.now);
export const lookName = (look, looks) => look.name.trim() || `Look ${looks.indexOf(look) + 1}`;
export const refName = (book, ref) => ref.note.trim().split('\n')[0] || ref.from || (looksOfRef(book, ref.id)[0] ? lookName(looksOfRef(book, ref.id)[0], book.looks) : 'Reference');
/** The wall: each picture goes in the shortest column, so they keep their own shape and still read left to right. */
export function columns(refs, n, heightOf) { const cols = Array.from({ length: n }, () => ({ h: 0, refs: [] })); for (const r of refs) { const c = cols.reduce((a, b) => (b.h < a.h - 0.01 ? b : a)); c.refs.push(r); c.h += heightOf(r); } return cols.map((x) => x.refs); }
/** The film as a strip: every scene as wide as it is long, in the colors of its look. */
export function stripOf(scenes) { const total = scenes.reduce((n, s) => n + Math.max(1, s.eighths || 0), 0) || 1; return scenes.map((s) => ({ ...s, share: Math.max(1, s.eighths || 0) / total })); }
