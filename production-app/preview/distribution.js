// Distribution in the React Native preview, on made-up offers. What the other screens know is asked of them every time, so adding a song in
// Sound or a poster in Marketing changes the checklist here, as it does on the server.
import * as D from '../web/src/lib/distribution.js';
import { addSwitch } from './info.js';

const day = (n = 0) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10);
const BLOOM = {
  places: ['festivals', 'youtube', 'filmhub', 'apple', 'distributor'], shape: '1.85:1', audio: '48-24',
  ticks: [{ id: 'money', state: 'done', note: 'It\'s in the second budget, under Post.' }, { id: 'morning', state: 'done' }, { id: 'tone', state: 'going', who: 'Dev Okafor' }, { id: 'plates', state: 'done' }, { id: 'rate', state: 'done' }, { id: 'tracks', state: 'done' }, { id: 'titles', state: 'done' }, { id: 'dcp', state: 'going', who: 'Priya Shah', by: day(12), note: 'The festival wants it two weeks ahead.' }, { id: 'captions', state: 'going', by: day(20) }, { id: 'screener', state: 'done', where: 'Blue drive, Exports folder', link: 'https://vimeo.com/100000000001' }, { id: 'own-1', stage: 'final', name: 'Check the end credits with everyone', who: 'Sam Rivera', by: day(4) }],
  cues: [{ id: 'q-1', title: 'Radio in the diner', writer: 'Marisol Vega', publisher: 'Vega Songs', at: 249, secs: 38, use: 'seen' }],
  ai: [{ id: 'a-1', what: 'Scene 12, the skyline', tool: 'DaVinci Magic Mask', made: 'Cut the crane out of the background', by: 'Sam Rivera' }],
};
const DEALS = {
  offers: [
    { id: 'o-1', who: 'Copper Lantern Releasing', kind: 'distributor', state: 'offer', person: 'Imani Cole', rights: ['rent', 'sub', 'ads'], where: 'United States and Canada', years: 7, only: 'yes', advance: 150000, fee: 25, costs: 400000, answer: day(9), asks: [['ProRes 422 HQ master', 'master'], ['Textless elements', 'textless'], ['5.1 and stereo mixes', 'mixes'], ['English captions, SCC', 'captions'], ['Key art, layered', 'posters'], ['Chain of title documents', 'title'], ['E&O certificate', 'insurance'], ['Lab access letter', '']].map(([name, item], i) => ({ id: `k${i}`, name, item, done: false })), note: 'Imani saw it at Low Light.' },
    { id: 'o-2', who: 'Small Screen Shorts', kind: 'streamer', state: 'talking', rights: ['ads'], person: 'Theo' },
  ],
  quotes: [{ id: 'i-1', who: 'Harbor Film Insurance', cost: 420000, note: '$1 million a claim, $3 million in all, three years.' }, { id: 'i-2', who: 'Stage & Screen Cover', cost: 365000, note: 'The same, but it wants a title report first.' }],
};

export function makeDistributions({ rec, project, ok, copy, ask, sends }) {
  addSwitch(rec, 'distribution', 'Distribution'); const me = rec['/api/me'].user; const on = (p, m) => Boolean(rec[`/api/projects/${p}`]?.modules.find((x) => x.id === m)?.on); const sheets = new Map(); const deals = new Map(); const first = { updatedAt: null, updatedByName: '' };
  const sheetOf = (p) => { if (!sheets.has(p)) sheets.set(p, { ...copy(D.EMPTY), ...(p === project && D.cleanSheet(copy(BLOOM))), version: p === project ? 1 : 0, ...first }); return sheets.get(p); }; const dealsOf = (p) => { if (!deals.has(p)) deals.set(p, { ...copy(D.OWN_EMPTY), ...(p === project && D.cleanOffers(copy(DEALS))), version: p === project ? 1 : 0, ...first }); return deals.get(p); };
  async function found(p) {
    const at = `/api/projects/${p}`; const get = (m, path) => (on(p, m) ? ask(at + path) : null); const [marketing, cot, post, foot, run] = await Promise.all([get('marketing', '/marketing'), get('cot', '/cot'), on(p, 'cuts') || on(p, 'sound') ? ask(`${at}/post`) : null, get('footage', '/footage'), on(p, 'marketing') ? get('festivals', '/festivals') : null]);
    return D.foundFrom({ status: rec[at].project.status, marketing, cot, post: post?.post, sound: on(p, 'sound'), music: cot?.items.filter((i) => i.category === 'music') ?? [], setup: foot?.setup, run: run?.run, offers: dealsOf(p).offers, files: sends?.have(p) ?? null });
  }
  function answer(method, path, b) {
    const m = /^\/api\/projects\/([^/]+)\/distribution(\/offers)?$/.exec(path); const p = m?.[1]; if (!m || !rec[`/api/projects/${p}`]) return null; if (!on(p, 'distribution')) return ok({ error: 'This part of the app is off for this project.', code: 'module_off' }, 403);
    const [map, of, clean, part] = m[2] ? [deals, dealsOf, D.cleanOffers, 'deals'] : [sheets, sheetOf, D.cleanSheet, 'sheet'];
    if (method === 'PUT') { const o = of(p); if (b.baseVersion !== o.version) return ok({ error: 'Someone else changed this while you were working on it.', code: 'conflict', [part]: copy(o) }, 409); let f; try { f = clean(b); } catch (e) { return ok({ error: e.message }, 400); } map.set(p, { ...o, ...f, version: o.version + 1, updatedAt: new Date().toISOString(), updatedByName: me.name }); return ok(copy({ [part]: of(p) })); }
    return m[2] ? ok(copy({ deals: dealsOf(p) })) : found(p).then((x) => ok(copy({ sheet: sheetOf(p), found: x, film: { title: rec[`/api/projects/${p}`].project.title } })));
  }
  /** For the dates board and the dashboard. */
  answer.days = (p) => (on(p, 'distribution') ? D.daysOf(sheetOf(p), dealsOf(p).offers) : []);
  /** The offers, for cash in and cash out. */
  answer.offers = (p) => dealsOf(p).offers;
  return answer;
}
