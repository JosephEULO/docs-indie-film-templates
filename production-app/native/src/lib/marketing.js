// The marketing kit, the film's page and the listings as they're worked on. Each saves by itself, only the parts that changed, like the
// vision book. The page and the listings read the kit, so what's typed there shows here at once. The rules are in web/src/lib.
import * as F from '../../../web/src/lib/filmPage.js';
import * as R from '../../../web/src/lib/festivals.js';
import * as L from '../../../web/src/lib/listings.js';
import * as K from '../../../web/src/lib/marketing.js';
import { makePictures } from './pictures.js';
import { makeShared } from './plan.js';

const KIT = { part: 'kit', clean: K.cleanKit, changes: K.changesIn, merge: K.mergeKit }; const PAGE = { part: 'page', clean: F.cleanPage, changes: F.changesIn, merge: F.mergePage }; const LISTING = { part: 'listing', clean: L.cleanListing, changes: L.changesIn, merge: L.mergeListing }; const RUN = { part: 'run', clean: R.cleanRun, changes: R.changesIn, merge: R.mergeRun };
const jpeg = (b) => `data:image/jpeg;base64,${b}`;

export function makeKit(projectId, { get, put, post, ...timers }) {
  const at = `/api/projects/${projectId}/marketing`; const v = makeShared(KIT, { load: () => get(at), send: (b) => put(at, b), ...timers }); const pictures = makePictures(get, at);
  return {
    ...v, pictures,
    /** Adds pictures one after another. A bad one is skipped and named; the rest still go in. The first poster in is the one that's used. */
    async bring(files, shrink, kind = 'still') {
      const list = files.slice(0, Math.max(0, K.LIMITS.pics - v.d.get().now.pics.length)); const bad = []; const ids = [];
      for (const [i, file] of list.entries()) {
        v.d.look({ adding: { kind, n: i + 1, of: list.length } });
        try { const p = await shrink(file); const { id } = await post(`${at}/pictures`, { small: p.small, large: p.large }); pictures.swap(id, jpeg(p.small), jpeg(p.large)); v.act({ pics: [...v.d.get().now.pics, K.blank('pics', { id, kind, w: p.w, h: p.h, colors: p.colors })] }, 'adding a picture'); ids.push(id); } catch (e) { bad.push(e.message); }
      }
      v.d.look({ adding: null, trouble: [...new Set(bad), ...(files.length > list.length ? [`The kit holds ${K.LIMITS.pics} pictures, so ${files.length - list.length} didn't fit.`] : [])].join(' ') }); return ids;
    },
    /** A photo of somebody, put in for them. It waits for their own yes. */
    async face(person, file, shrink) { const p = await shrink(file); const r = await put(`${at}/faces/${person}`, { small: p.small, large: p.large, w: p.w, h: p.h, colors: p.colors }); pictures.swap(person, jpeg(p.small), jpeg(p.large)); return r; },
  };
}
export function makeFilmPage(projectId, { get, put, post, ...timers }) { const at = `/api/projects/${projectId}/film-page`; return { ...makeShared(PAGE, { load: () => get(at), send: (b) => put(at, b), ...timers }), live: (up) => post(`${at}/live`, { up }) }; }
export function makeListing(projectId, { get, put, ...timers }) { const at = `/api/projects/${projectId}/listings`; return makeShared(LISTING, { load: () => get(at), send: (b) => put(at, b), ...timers }); }
export function makeFestivals(projectId, { get, put, post, ...timers }) { const at = `/api/projects/${projectId}/festivals`; return { ...makeShared(RUN, { load: () => get(at), send: (b) => put(at, b), ...timers }), tell: (id, words) => post(`${at}/${id}/tell`, { words }) }; }

/** What a row says about one of the words: its start, or where it's coming from. */
export const wordTag = (now, from, w) => (K.borrowed(now, from, w.id) ? [`From ${w.from ?? 'the film'}`, 'info'] : String(now[w.id] ?? '').trim() ? null : ['Not written yet', '']);
export const firstLine = (t, n = 150) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, '')}…` : s; };
/** Where the page would live, as people read it. */
export const addressOf = (now, all) => (now.slug ? (now.address === 'sub' && all.subOn ? `${now.slug}.${F.FILM_DOMAIN}` : `${all.base}${now.slug}`) : '');
/** Whether what's saved now says something the page that's up doesn't. */
export const behind = (up, next) => JSON.stringify({ ...up, names: 0 }) !== JSON.stringify({ ...next, names: 0 });
export const fileName = (title, end) => `${String(title || 'Film').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 80) || 'Film'} ${end}`;
/** Everything for IMDb as one page of plain words. */
export const imdbText = (title, pack) => [`${title}: for IMDb`, ...pack.groups.map(([name, rows]) => [name.toUpperCase(), ...rows.map((r) => `${r.name}: ${r.value.replace(/\n/g, ', ') || (r.state === 'extra' ? '(left out)' : '(still missing)')}`)].join('\n')), ...(pack.left.length ? [`STILL NEEDED\n${pack.left.map((x) => `- ${x}`).join('\n')}`] : [])].join('\n\n');
/** Every answer for the festival forms as one page of plain words. */
export const packText = (title, groups) => [`${title}: for festival forms`, ...groups.map(([name, rows]) => [name.toUpperCase(), ...rows.map((r) => `${r.name}: ${r.value || (r.state === 'extra' ? '(left out)' : '(still missing)')}`)].join('\n'))].join('\n\n');
