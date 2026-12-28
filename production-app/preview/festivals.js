// The festival run in the React Native preview, on made-up festivals. Saving, telling people and each person's own page follow the server's
// rules. Sam cut Paper Boats, so the good news about that film is on Sam's own page there.
import * as F from '../web/src/lib/festivals.js';
import { faceOk, heldBack } from '../web/src/lib/marketing.js';
import { addSwitch } from './info.js';

const day = (n = 0) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10); const SIGNED = ['Signed', 'Wrapped'];
const d = (id, name, n, fee) => ({ id, name, on: day(n), fee: fee * 100 });
const BLOOM = {
  screener: 'https://vimeo.com/100000000001', finished: day(-20), online: 'no', first_film: 'no', student: 'no', format: 'Digital, 4K', budget: 30000,
  cover: 'Hello,\n\nThank you for looking at Static Bloom. We shot it in five nights on the streets we grew up on, with the people who live there.\n\nWe\'d love to show it to your audience, and we\'ll be there if you pick it.',
  cuts: [{ id: 'q1', name: 'Teaser, 30 seconds', link: 'https://vimeo.com/100000000002', shape: 'tall', who: [] }, { id: 'q2', name: 'Rhea on the roof, 45 seconds', link: 'https://vimeo.com/100000000003', shape: 'square', who: [] }, { id: 'q3', name: 'The diner, 20 seconds', link: '', shape: 'wide', who: [] }],
  list: [
    { id: 'f1', name: 'Old Mill Film Festival', city: 'Lowell', region: 'Massachusetts', country: 'United States', category: 'Narrative short', deadlines: [d('d1', 'Regular', 5, 25), d('d2', 'Late', 26, 40)], longest: 20 },
    { id: 'f2', name: 'Kite Hill Festival', city: 'Leeds', country: 'United Kingdom', category: 'Shorts', deadlines: [d('d1', 'Early bird', 33, 18), d('d2', 'Regular', 70, 28)], wants: 'world' },
    { id: 'f3', name: 'Nordic Dark', city: 'Bergen', country: 'Norway', category: 'International shorts', deadlines: [d('d1', 'Regular', 48, 30)], wants: 'intl' },
    { id: 'f4', name: 'Prairie Lantern Film Festival', city: 'Omaha', region: 'Nebraska', country: 'United States', category: 'Narrative short', deadlines: [d('d1', 'Early bird', -30, 20)], state: 'sent', sent_on: day(-34), paid: 2000, hears: day(19) },
    { id: 'f5', name: 'Low Light Film Festival', city: 'Philadelphia', region: 'Pennsylvania', country: 'United States', category: 'Narrative short', deadlines: [d('d1', 'Regular', -60, 25)], state: 'in', sent_on: day(-64), paid: 2500, starts: day(38), ends: day(42), schedule: 'https://lowlight.example/schedule/static-bloom', shows: [{ id: 's1', on: day(39), at: 1155, venue: 'The Lantern, screen 2', tickets: 'https://lowlight.example/tickets', talk: true }], awards: [],
      asks: [{ id: 'a1', name: 'Tell them you\'re coming', by: '', done: true }, { id: 'a2', name: 'Send the film in the format they play', by: day(12), done: false }, { id: 'a3', name: 'Send stills', by: day(6), done: false }, { id: 'a4', name: 'Send the captions', by: day(12), done: false }] },
    { id: 'f6', name: 'Harbor City Shorts', city: 'Baltimore', region: 'Maryland', country: 'United States', category: 'Shorts', state: 'in', sent_on: day(-50), paid: 1500, starts: day(61), ends: day(63), quiet: day(9), shows: [] },
    { id: 'f7', name: 'Second Reel', city: 'Chicago', region: 'Illinois', country: 'United States', category: 'Shorts', state: 'no', sent_on: day(-70), paid: 2000 },
  ],
};
const BOATS = { cuts: [{ id: 'q1', name: 'Teaser, 20 seconds', link: 'https://vimeo.com/100000000004', shape: 'tall', who: [] }], list: [{ id: 'b1', name: 'Small Hours Film Festival', city: 'Jersey City', region: 'New Jersey', country: 'United States', category: 'Shorts', state: 'in', starts: day(24), ends: day(26), shows: [{ id: 's1', on: day(25), at: 1110, venue: 'The Ferry House', tickets: 'https://smallhours.example/tickets', talk: true }] }] };

export function makeFestivals({ rec, project, other, ok, copy, people, ask }) {
  addSwitch(rec, 'festivals', 'Festivals'); const me = rec['/api/me'].user; const on = (p, m) => Boolean(rec[`/api/projects/${p}`]?.modules.find((x) => x.id === m)?.on); const runs = new Map(); const news = new Map([[other, { b1: { at: new Date(Date.now() - 7200e3).toISOString(), words: 'Paper Boats got into the Small Hours Film Festival in Jersey City. Thank you for making it with us.', seen: [] } }], [project, { f5: { at: new Date(Date.now() - 6 * 86400e3).toISOString(), words: '', seen: ['x'] } }]]);
  const runOf = (p) => { if (!runs.has(p)) runs.set(p, { ...copy(F.EMPTY), ...(p === project ? F.cleanRun(copy(BLOOM)) : p === other ? F.cleanRun(copy(BOATS)) : {}), version: p === project || p === other ? 1 : 0, updatedAt: null, updatedByName: '' }); return runs.get(p); };
  const newsOf = (p) => { if (!news.has(p)) news.set(p, {}); return news.get(p); }; const signed = (p) => people.on(p).filter((r) => SIGNED.includes(r.status)); const told = (p) => ({ people: signed(p).length, told: Object.fromEntries(Object.entries(newsOf(p)).map(([k, v]) => [k, { at: v.at, words: v.words, seen: v.seen.length }])) });
  const off = () => ok({ error: 'This part of the app is off for this project.', code: 'module_off' }, 403); const title = (p) => rec[`/api/projects/${p}`].project.title; const page = async (p) => (on(p, 'film_page') ? (await ask(`/api/projects/${p}/film-page`))?.live?.url ?? '' : '');
  async function mine(r) {
    const p = r.project_id; if (!SIGNED.includes(r.status)) return { news: [] }; const now = runOf(p); const list = now.list.filter((f) => f.state === 'in' && newsOf(p)[f.id]); if (!list.length) return { news: [] }; const all = await ask(`/api/projects/${p}/marketing`); const small = (await ask(`/api/projects/${p}/marketing/pictures`))?.pictures ?? {}; const open = list.some((f) => !F.hushed(f, day())); const self = all.people.find((x) => x.id === r.id);
    const pics = open ? [...all.kit.pics.filter((q) => (q.kind === 'poster' || !q.off) && !heldBack(q, all.people)).map(({ id, kind, caption, w, h, colors }) => ({ id, kind, caption, w, h, colors })), ...(self && faceOk(self) ? [{ id: r.id, kind: 'face', caption: 'Your photo', w: self.face.w, h: self.face.h, colors: self.face.colors }] : [])] : [];
    return { title: title(p), me: { credit: self?.credit ?? r.name, role: r.role, kind: r.kind }, colors: all.kit.pics.find((q) => q.kind === 'poster')?.colors ?? [], site: await page(p), cuts: open ? F.cutsFor(now, r.id) : [], pictures: pics.filter((q) => small[q.id]).map((q) => ({ ...q, small: small[q.id] })),
      news: list.map((f) => { const n = newsOf(p)[f.id]; return { id: f.id, name: f.name, city: f.city, region: f.region, country: f.country, link: f.link, starts: f.starts, ends: f.ends, quiet: F.hushed(f, day()) ? f.quiet : '', shows: f.shows, awards: f.awards, premiere: F.premiereAt(now.list, f, all.kit.country), words: n.words || F.newsFor(f, { title: title(p) }), at: n.at, seen: n.seen.includes(r.id) }; }).sort((a, b) => b.at.localeCompare(a.at)) };
  }
  function answer(method, path, b) {
    let m = /^\/api\/me\/work\/([^/]+)\/festivals(?:\/(seen|pictures)(?:\/([\w-]+))?)?$/.exec(path);
    if (m) {
      const r = [project, other].flatMap((p) => people.on(p)).find((x) => x.id === m[1]); if (!r) return null; if (!on(r.project_id, 'marketing') || !on(r.project_id, 'festivals')) return off();
      if (m[2] === 'seen') { for (const n of Object.values(newsOf(r.project_id))) if (!n.seen.includes(r.id)) n.seen.push(r.id); return ok({ ok: true }); } if (m[2]) return ask(`/api/projects/${r.project_id}/marketing/pictures/${m[3]}`).then((x) => (x ? ok(x) : ok({ error: 'That picture can\'t be used right now.' }, 404))); return mine(r).then((x) => ok(copy(x)));
    }
    m = /^\/api\/projects\/([^/]+)\/festivals(?:\/([\w-]+)\/tell)?$/.exec(path); const p = m?.[1]; if (!m || !rec[`/api/projects/${p}`]) return null; if (!on(p, 'marketing') || !on(p, 'festivals')) return off(); const o = runOf(p);
    if (m[2]) { const f = o.list.find((x) => x.id === m[2]); if (f?.state !== 'in') return ok({ error: 'Mark it as selected first.' }, 400); if (!signed(p).length) return ok({ error: 'Nobody has signed yet, so there\'s nobody to tell.' }, 400); newsOf(p)[f.id] = { at: new Date().toISOString(), words: String(b.words ?? '').trim().slice(0, 1000), seen: [] }; return ok(copy({ ...told(p), mailed: false })); }
    if (method === 'PUT') { if (b.baseVersion !== o.version) return ok({ error: 'Someone else changed this while you were working on it.', code: 'conflict', run: copy(o) }, 409); let f; try { f = F.cleanRun(b); } catch (e) { return ok({ error: e.message }, 400); } runs.set(p, { ...o, ...f, version: o.version + 1, updatedAt: new Date().toISOString(), updatedByName: me.name }); return ok(copy({ run: runOf(p) })); }
    return page(p).then((site) => ok(copy({ run: o, ...told(p), site })));
  }
  const live = (p) => (on(p, 'marketing') && on(p, 'festivals') ? runOf(p) : null);
  /** For the dates board, the film's page, and what's waiting on somebody's dashboard. */
  answer.list = (p) => live(p)?.list ?? []; answer.forPage = (p) => (live(p) ? F.forPage(live(p), day()) : []); answer.unseen = (r) => (live(r.project_id) && SIGNED.includes(r.status) ? live(r.project_id).list.filter((f) => f.state === 'in' && newsOf(r.project_id)[f.id] && !newsOf(r.project_id)[f.id].seen.includes(r.id)) : []);
  return answer;
}
