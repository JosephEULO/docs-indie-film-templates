// Sending the film out as it's worked on. What's typed saves by itself, like the vision book. The film goes up in pieces, three at a time: a
// piece that slips is sent again, and picking the same file later carries on where it stopped. A film on its way to YouTube or Vimeo is
// moved along by the server, and this nudges it while the screen is open. The rules are in web/src/lib/sendOut.js.
import * as S from '../../../web/src/lib/sendOut.js';
import { makeShared } from './plan.js';

const OUT = { part: 'out', clean: S.cleanSends, changes: S.changesIn, merge: S.mergeSends }; const AT_ONCE = 3; const TRIES = 6;
const nap = (ms) => new Promise((done) => { setTimeout(done, ms); });
export function makeSendOut(projectId, { get, put, post, patch, del, putBytes, hold = () => {}, sleep = nap, ...timers }) {
  const at = `/api/projects/${projectId}/send`; const v = makeShared(OUT, { load: () => get(at), send: (b) => put(at, b), ...timers }); const { d } = v; let up = null; let driving = false; let open = 0;
  const swap = (key, one, id = one?.id) => d.know((all) => { const l = all[key]; return { [key]: !one ? l.filter((q) => q.id !== id) : l.some((q) => q.id === id) ? l.map((q) => (q.id === id ? one : q)) : [one, ...l] }; }); const tell = (more) => d.look({ up: { ...d.get().ui.up, ...more } });

  async function send(got, file) {
    const mine = { stop: new AbortController(), id: file.id }; up = mine; hold(true); const all = S.partsOf(file.size); const now = new Map(); let done = 0; const show = () => { if (up === mine) tell({ sent: Math.min(file.size, done + [...now.values()].reduce((a, b) => a + b, 0)) }); };
    d.look({ up: { id: file.id, name: file.name, size: file.size, sent: 0, state: 'going', say: '' } });
    try {
      const { have } = await get(`${at}/files/${file.id}/parts`); const had = new Set(have); const left = []; for (let n = 1; n <= all; n += 1) if (had.has(n)) done += S.partSize(file.size, n); else left.push(n); show();
      const work = async () => {
        while (left.length && up === mine) {
          const n = left.shift(); const length = S.partSize(file.size, n); const from = (n - 1) * S.PART;
          for (let go = 1; up === mine; go += 1) {
            try { await putBytes(`${at}/files/${file.id}/parts/${n}`, got.file.slice(from, from + length), { sent: (k) => { now.set(n, Math.min(k, length)); show(); }, stop: mine.stop.signal }); now.delete(n); done += length; if (up === mine) tell({ say: '' }); show(); break; } catch (e) {
              now.delete(n); show(); if (up !== mine) return; if ([401, 403, 404, 409, 413].includes(e.status) || go >= TRIES) throw e; tell({ say: 'The connection slipped. Trying that piece again.' }); await sleep(1000 * 2 ** (go - 1));
            }
          }
        }
      };
      await Promise.all(Array.from({ length: AT_ONCE }, work)); if (up !== mine) return null; const r = await post(`${at}/files/${file.id}/done`); swap('files', r.file); d.look({ up: null, came: r.file.id }); return r.file;
    } catch (e) { if (up === mine) { mine.stop.abort(); tell({ state: 'stuck', say: `${e.message} What's there is safe. Pick the same file to carry on.` }); } return null; } finally { if (up === mine) { up = null; hold(false); } }
  }
  /** Moves every film that's on its way along, one piece after another, for as long as somebody is looking. The server carries on without it. */
  async function drive() {
    if (driving) return; driving = true;
    try { while (open > 0) { const job = d.get().all?.jobs.find((j) => j.state === 'going'); if (!job) break; let r; try { r = await post(`${at}/jobs/${job.id}/move`); } catch { r = null; } if (r) swap('jobs', r.job); if (!r || r.job.trouble || (r.job.state === 'going' && r.job.sent === job.sent)) await sleep(15000); } } finally { driving = false; }
  }
  return {
    ...v,
    /** Uploads what was picked, or carries on when it's a file that stopped halfway. */
    async upload(got, kind = 'film') { if (up) return null; d.look({ up: null, came: null }); const { file, ...facts } = got; const half = d.get().all.files.find((f) => f.state === 'loading' && f.size === got.size && f.print && f.print === got.print); const row = half ?? (await post(`${at}/files`, { ...facts, kind, upload: true })).file; if (!half) swap('files', row); return send(got, row); },
    /** Writes down a file that stays on somebody's own drive. */
    async note({ file, ...facts }, kind = 'film') { const r = await post(`${at}/files`, { ...facts, kind }); swap('files', r.file); return r.file; },
    pause() { const mine = up; up = null; hold(false); mine?.stop.abort(); if (mine) tell({ state: 'paused', say: 'Stopped. Pick the same file to carry on.' }); },
    async file(id, more) { const r = await patch(`${at}/files/${id}`, more); swap('files', r.file); },
    async drop(id) { if (d.get().ui.up?.id === id) { const mine = up; up = null; hold(false); mine?.stop.abort(); } await del(`${at}/files/${id}`); swap('files', null, id); d.look({ up: null }); },
    watch: (id) => post(`${at}/files/${id}/watch`),
    link: (service) => post(`/api/me/channels/${service}/start`), async joined(service, code) { d.know(await post(`/api/me/channels/${service}/finish`, { code })); }, async leave(service) { d.know(await del(`/api/me/channels/${service}`)); d.reload(); },
    /** `s` is what was picked for this place. A day opens at nine in the morning where the person is. */
    async go(service, s, file) { await d.save(); const r = await post(`${at}/to/${service}`, { ...s, file, ...(s.on && { at: new Date(`${s.on}T09:00:00`).toISOString() }) }); swap('jobs', r.job); drive(); return r.job; },
    async stop(id) { swap('jobs', (await post(`${at}/jobs/${id}/stop`)).job); }, async again(id) { swap('jobs', (await post(`${at}/jobs/${id}/again`)).job); drive(); },
    /** While the screen is open. Gives back what to call when it closes. */
    look() { open += 1; drive(); return () => { open -= 1; }; }, drive,
  };
}

/** What a file says about itself, in one line. */
export const factsWord = (file, { length, size }) => [file.facts.secs ? length(file.facts.secs) : '', S.pictureWord(file.facts), file.facts.fps ? `${file.facts.fps} frames a second` : '', S.codecWord(file), S.soundWord(file.facts), size(file.size)].filter(Boolean).join(', ');
export const shareOf = (up) => (up?.size ? Math.min(100, Math.floor((up.sent / up.size) * 100)) : 0);
/** What this file still has to do before the places want it. Nothing bad is good news. */
export const fileTag = (f, up) => (f.state === 'here' ? ['Kept here', 'ok'] : f.state === 'loading' ? (up?.id === f.id && up.state === 'going' ? [`Uploading, ${shareOf(up)}%`, 'warn'] : ['Only part of it is here', 'bad']) : [f.place ? `On your drive: ${f.place}` : 'On your drive', '']);
