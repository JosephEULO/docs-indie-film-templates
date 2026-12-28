// Pictures that are fetched once and kept while the project is open: the small ones together, and a large one when somebody looks closer.
import { useSyncExternalStore } from 'react';

/** `at` answers with every small picture at /pictures and one large one at /pictures/:id. */
export function makePictures(get, at) {
  let pics = { small: {}, large: {} }; const ears = new Set(); const asked = new Set();
  const put = (size, more) => { pics = { ...pics, [size]: { ...pics[size], ...more } }; ears.forEach((f) => f()); };
  return {
    now: () => pics, on: (f) => { ears.add(f); return () => ears.delete(f); }, put,
    /** A new photo under the same id, as when somebody changes their own. */
    swap(id, small, large) { asked.add(id); put('small', { [id]: small }); put('large', { [id]: large }); },
    async wall() { try { put('small', (await get(`${at}/pictures`)).pictures); } catch { /* each picture's colors hold its place instead */ } },
    async open(id) { if (pics.large[id] || asked.has(id)) return; asked.add(id); try { put('large', { [id]: (await get(`${at}/pictures/${id}`)).picture }); } catch { asked.delete(id); } },
  };
}
export const usePictures = (v) => useSyncExternalStore(v.pictures.on, v.pictures.now, v.pictures.now);
