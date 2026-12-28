// Marketing in the React Native preview: the made-up film's poster, stills and photos of its cast and crew, all drawn here in code, with the
// words that go with them and the page they make. Nothing goes up anywhere from here. Same rules as the server.
import * as F from '../web/src/lib/filmPage.js';
import * as L from '../web/src/lib/listings.js';
import * as K from '../web/src/lib/marketing.js';
import { currentCut } from '../web/src/lib/postPlan.js';
import { addSwitch } from './info.js';
import { art, fade, glow, PICS as FRAMES, seeded, times } from './vision.js';

const SIGNED = ['Signed', 'Wrapped']; const DARK = '#0b1a24';
/** A flower made of the lines on an old television, over a city that's gone out. */
function poster() {
  const r = seeded(11); const w = 900; const petal = (y) => { const d = Math.abs(y - 470) / 300; return d >= 1 ? 0 : (0.62 + 0.38 * Math.cos(d * Math.PI * 3.1)) * Math.sqrt(1 - d * d) * 330; };
  const lines = times(62, (i) => { const y = 172 + i * 9.7; const half = petal(y); if (half < 8) return ''; const slip = r() > 0.8 ? (r() - 0.5) * 130 : (r() - 0.5) * 12; const c = y < 430 ? '#f0503c' : y < 560 ? '#f4774a' : '#f3a35e'; return `<rect x="${(450 - half + slip).toFixed(1)}" y="${y.toFixed(1)}" width="${(half * 2).toFixed(1)}" height="5.6" fill="${c}"/>`; });
  const stem = times(30, (i) => `<rect x="${(446 + Math.sin(i / 5) * 9 + (r() > 0.85 ? 22 : 0)).toFixed(1)}" y="${776 + i * 9.7}" width="11" height="5.6" fill="#7fb09a"/>`); let x = 0; let city = '';
  while (x < w) { const b = 40 + r() * 62; const h = 60 + r() * 130; city += `<rect x="${x}" y="${1068 - h}" width="${b}" height="${h}" fill="#07121a"/>`; if (r() > 0.6) city += `<rect x="${x + 12}" y="${1068 - h + 22}" width="6" height="9" fill="#f3a35e"/>`; x += b + 2; }
  const type = 'font-family="League Gothic, Oswald, Impact, sans-serif" text-anchor="middle"';
  return art(w, 1334, `<rect width="${w}" height="1334" fill="url(#a)"/><circle cx="450" cy="470" r="430" fill="url(#h)"/>${lines}<circle cx="450" cy="470" r="34" fill="${DARK}"/>${stem}${city}<rect y="1066" width="${w}" height="268" fill="#07121a"/><text x="450" y="112" ${type} font-size="38" letter-spacing="5" fill="#e9dcc3">TONIGHT THEY CAME ON WRONG</text><text x="450" y="1212" ${type} font-size="172" textLength="760" lengthAdjust="spacingAndGlyphs" fill="#f2e6cf">STATIC BLOOM</text><text x="450" y="1272" ${type} font-size="33" letter-spacing="2" fill="#a9b6b2">A LANTERN STREET FILM   RHEA VANCE   MARA LIN</text>`, fade('a', [0, '#17394a'], [0.62, DARK], [1, '#07121a']) + glow('h', '#b9402f'));
}
/** Somebody from the shoulders up, in the light of a scene. */
const face = ([back, near, skin, hair, top], shape) => art(480, 600, `<rect width="480" height="600" fill="${back}"/><circle cx="390" cy="150" r="250" fill="url(#h)"/>${shape === 'long' ? `<path d="M126 250q0-150 114-150t114 150v220H126z" fill="${hair}"/>` : ''}<path d="M40 600q8-150 128-172h144q120 22 128 172z" fill="${top}"/><path d="M200 356h80v76q-40 40-80 0z" fill="${skin}" /><path d="M200 380q40 40 80 0v26q-40 34-80 0z" fill="#000" opacity=".18"/><ellipse cx="240" cy="270" rx="82" ry="104" fill="${skin}"/><path d="M240 166a82 104 0 0 1 0 208z" fill="#000" opacity=".13"/>${shape === 'short' ? `<path d="M152 256q-8-112 88-114 98 2 88 116-14-62-50-72-60 16-104 0-18 24-22 70z" fill="${hair}"/>` : shape === 'long' ? `<path d="M154 268q-6-124 86-126 94 2 86 126-20-70-86-82-62 12-86 82z" fill="${hair}"/>` : `<path d="M148 236q8-96 92-96t92 96q-90-26-184 0z" fill="${hair}"/><path d="M138 240h204v16q-104-16-204 0z" fill="${hair}"/>`}`, glow('h', near));

const SHOTS = [['pic-poster', 'poster', 900, 1334, ['#07121a', '#17394a', '#f0503c', '#f3a35e', '#f2e6cf'], '', 'Drawn for this sample', poster()], ...[['p1', 'Rhea keeps the order in her head.', true], ['p3', 'The last bus, or the one after it.'], ['p2', 'June\'s side of the counter.'], ['p5', 'The first light to go.']].map(([id, say, lead]) => { const { ref, uri } = FRAMES.find((q) => q.ref.id === id); return [`pic-${id}`, 'still', ref.w, ref.h, ref.colors, say, 'Drawn for this sample', uri, lead]; })];
/** Paper Boats: three of them on flat water before the sun is up. */
const boats = () => { const r = seeded(5); const one = (x, y, k, on) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-70 0h140l-34 40h-72z" fill="${on ? '#f4ead6' : '#cfc3b4'}"/><path d="M0-74 52 0H-52z" fill="${on ? '#fffaf0' : '#e2d7c7'}"/><path d="M0-74 52 0H0z" fill="#000" opacity=".12"/><path d="M-66 46h132l-40 26h-52z" fill="#f4ead6" opacity=".16"/></g>`; return art(1200, 700, `<rect width="1200" height="700" fill="url(#a)"/><circle cx="820" cy="330" r="260" fill="url(#h)"/><path d="M0 330q200-26 420-10t380-8 400 10v40H0z" fill="#2b3a4a"/><rect y="346" width="1200" height="354" fill="url(#w)"/>${times(46, () => `<rect x="${(r() * 1180).toFixed(0)}" y="${(360 + r() * 330).toFixed(0)}" width="${(30 + r() * 120).toFixed(0)}" height="2" fill="#f6c9a0" opacity="${(0.08 + r() * 0.2).toFixed(2)}"/>`)}${one(330, 470, 1.5, true)}${one(690, 420, 0.8)}${one(930, 398, 0.5)}`, fade('a', [0, '#314a63'], [0.4, '#c98d74'], [0.52, '#f2c496'], [1, '#f2c496']) + fade('w', [0, '#b98270'], [0.35, '#4c5a6e'], [1, '#1b2836']) + glow('h', '#ffe2b8')); };
const BOATS = [['pic-boats', 'still', 1200, 700, ['#1b2836', '#314a63', '#c98d74', '#f2c496', '#fffaf0'], 'Three boats, before anyone else is up.', 'Drawn for this sample', boats()]];
const FACES = {
  'Rhea Vance': [['#152a36', '#c8573f', '#a9704f', '#1d1414', '#3a4a52'], 'long', 'Rhea grew up over a repair shop in Queens and has been in eleven short films. This is her first lead.', true],
  'Leo Park': [['#41231c', '#e9a559', '#d8a67c', '#15110f', '#8e2f27'], 'short', 'Leo is in his school\'s theater club. It\'s his first film.', true],
  'Mara Lin': [['#23241d', '#e8c07a', '#e0b48e', '#241a17', '#5b6a52'], 'short', '', false],
  'Cal Ortiz': [['#101722', '#8fb3c9', '#8a5a3e', '#0c0b0b', '#22303a'], 'cap', 'Cal shoots with whatever light is already there.', true],
};
const PEOPLE = {
  tagline: 'Tonight they came on wrong.', trailer: 'https://vimeo.com/100000000000', year: '2027', country: 'United States', language: 'English', picture: 'color', contact: 'hello@lanternstreet.example',
  short: 'Every night the lights in Rhea\'s city come on in the same order, and every night she counts them from the roof. Tonight one is late, and one is early. By the time the last bus leaves she has followed them down to a diner, a stranger named June, and a reason somebody might want her to stop looking up.',
  long: 'Rhea can\'t sleep, so she counts. From her roof she knows the city by its lights: the pharmacy, then the bridge, then the diner on the corner. They\'ve come on in the same order for as long as she\'s been awake to see it.\n\nTonight the diner is first.\n\nShe goes down to find out why. June is behind the counter, the only other person who has noticed, and June isn\'t surprised to see her. Over one night and three cups of coffee the two of them work out what the lights have been saying, and who they\'ve been saying it to.',
  credits: [{ id: 'c1', role: 'Director', name: 'Wren Hale' }, { id: 'c2', role: 'Writer', name: 'Rhea Vance' }, { id: 'c3', role: 'Producer', name: 'Sam Rivera' }, { id: 'c4', role: 'Editor', name: 'Sam Rivera' }, { id: 'c5', role: 'Composer', name: 'Dev Okafor' }],
  links: [{ id: 'k1', name: 'Lantern Street Films', link: 'https://lanternstreet.example' }],
};
// What the guide says in the sample, written for it.
const WAYS = {
  tagline: [['She knows this city by heart. Tonight it skipped a beat.', 'Leads with Rhea.'], ['Somebody changed the order.', 'Leads with the mystery.'], ['Count them. Then count again.', 'Leads with what she does.']],
  outline: [['A sleepless woman counts her city\'s lights every night. When they come on in the wrong order, she goes down into the streets to find out who changed it.', 'Leads with her routine.'], ['When the lights of a city come on in the wrong order, only two people notice, and one of them has been waiting for the other.', 'Leads with the meeting.']],
};

export function makeMarketing({ rec, project, other, ok, copy, people, ask, fests }) {
  for (const [id, label] of [['marketing', 'Marketing kit'], ['film_page', 'The film\'s page'], ['listings', 'Listings & press']]) addSwitch(rec, id, label);
  const me = rec['/api/me'].user; const on = (p, m) => Boolean(rec[`/api/projects/${p}`]?.modules.find((x) => x.id === m)?.on); const art1 = new Map([...SHOTS, ...BOATS].map((s) => [s[0], s[7]])); const faces = new Map(); const kits = new Map(); const pages = new Map(); const lists = new Map(); let n = 0; const stamp = () => ({ updatedAt: new Date().toISOString(), updatedByName: me.name });
  const start = (R, p, more) => ({ ...copy(R.EMPTY), version: 0, updatedAt: null, updatedByName: '', ...(p === project ? { ...more, version: 1 } : {}) }); const keep = (m, p, make) => { if (!m.has(p)) m.set(p, make()); return m.get(p); };
  const kitOf = (p) => keep(kits, p, () => (p === other ? { ...start(K, p), version: 1, country: 'United States', pics: BOATS.map(([id, kind, w, h, colors, caption, by]) => ({ id, kind, w, h, colors, caption, by, who: [], lead: true, off: false })) } : start(K, p, { ...copy(PEOPLE), pics: SHOTS.map(([id, kind, w, h, colors, caption, by, , lead]) => ({ id, kind, w, h, colors, caption, by, who: [], lead: Boolean(lead), off: false })) })));
  const pageOf = (p) => keep(pages, p, () => ({ page: start(F, p, { slug: 'static-bloom' }), live: null })); const listOf = (p) => keep(lists, p, () => start(L, p, { outline: 'A sleepless woman who knows the order her city\'s lights come on in has one night to find out why they came on wrong.' }));
  const faceOf = (r) => { if (!faces.has(r.id)) { const f = r.project_id === project ? FACES[r.name] : null; if (f) art1.set(r.id, face(f[0], f[1])); faces.set(r.id, f ? { has: true, w: 4, h: 5, colors: f[0], bio: f[2], byProducer: false, ok: f[3], guardianOk: false } : null); } return faces.get(r.id); };
  const folk = (p) => people.on(p).filter((r) => r.status !== 'Invited').map((r) => ({ id: r.id, name: r.name, credit: r.deal?.creditAs || r.name, role: r.role, kind: r.kind, minor: r.isMinor, signed: SIGNED.includes(r.status), stopped: false, face: copy(faceOf(r)) }));
  const film = (p) => { const f = rec[`/api/projects/${p}`].project; return { title: f.title, type: f.type, status: f.status }; };
  async function all(p) {
    const get = (m, u) => (on(p, m) ? ask(`/api/projects/${p}${u}`) : null); const [plan, vision, post] = await Promise.all([get('story_plan', '/plan'), get('vision_book', '/vision'), get('cuts', '/post')]); const q = plan?.plan; const cut = post && currentCut(post.post); const minutes = cut?.secs ? Math.max(1, Math.round(cut.secs / 60)) : q?.minutes;
    return { kit: kitOf(p), from: { logline: q?.logline ?? '', genres: (q?.genres ?? []).slice(0, K.LIMITS.genres), statement: vision?.book?.statement ?? '', minutes: minutes ? String(minutes) : '' }, people: on(p, 'cast') ? folk(p) : [], film: film(p), castOn: on(p, 'cast'), hasStory: Boolean(q) };
  }
  const base = 'ifc-production.example/f/'; const pageView = (p) => { const o = pageOf(p); return { page: o.page, live: o.live, base, subOn: false, title: film(p).title, festivals: fests?.forPage(p) ?? [] }; };
  /** Saving one of them, with the server's own limits, and its answer when somebody else got there first. */
  const save = (o, clean, part, b, put) => { if (b.baseVersion !== o.version) return ok({ error: 'Someone else changed this while you were working on it.', code: 'conflict', [part]: copy(o) }, 409); let f; try { f = clean(b); } catch (e) { return ok({ error: e.message }, 400); } put({ ...o, ...f, version: o.version + 1, ...stamp() }); return null; };
  const off = () => ok({ error: 'This part of the app is off for this project.', code: 'module_off' }, 403); const jpeg = (b) => `data:image/jpeg;base64,${b}`; const answer = (p, part, o) => ok(copy({ [part]: o }));
  const myFace = (r, more = {}) => { const f = faceOf(r); return ok(copy({ minor: r.isMinor, guardianName: r.guardianName, title: film(r.project_id).title, picture: f?.has ? art1.get(r.id) : '', bio: f?.bio ?? '', ok: Boolean(f?.ok), guardianOk: Boolean(f?.guardianOk), byProducer: Boolean(f?.byProducer), ...more })); };
  const leo = () => people.on(project).find((r) => r.name === 'Leo Park');   // whoever's guardian the sample link belongs to
  const guard = () => { const r = leo(); const f = r && faceOf(r); return r ? ok(copy({ minorName: r.name, guardianName: r.guardianName, title: film(project).title, picture: f?.has ? art1.get(r.id) : '', bio: f?.bio ?? '', ok: Boolean(f?.guardianOk), waiting: Boolean(f?.ok && f.has) })) : ok({ error: 'This link doesn\'t work any more. Ask for a new one.' }, 404); };
  return (method, path, b) => {
    let m = /^\/api\/me\/work\/([^/]+)\/photo$/.exec(path);
    if (m) {
      const r = [...new Set(Object.keys(rec).map((k) => /^\/api\/projects\/([^/]+)$/.exec(k)?.[1]).filter(Boolean))].flatMap((p) => people.on(p)).find((x) => x.id === m[1]); if (!r) return null; if (!on(r.project_id, 'marketing')) return off(); if (method === 'GET') return myFace(r);
      const f = { has: false, w: 4, h: 5, colors: [], bio: '', byProducer: false, ok: false, guardianOk: false, ...faceOf(r) }; if (b.small) { art1.set(r.id, jpeg(b.large)); Object.assign(f, { has: true, w: b.w, h: b.h, colors: b.colors, byProducer: false }); } if (b.remove) { f.has = false; f.ok = false; } if ('bio' in b) f.bio = String(b.bio).trim().slice(0, K.LIMITS.bio); if ('ok' in b) { if (b.ok && !f.has) return ok({ error: 'Add a photo first.' }, 400); f.ok = Boolean(b.ok) && f.has; } f.guardianOk = false; faces.set(r.id, f);
      return myFace(r, { guardianLink: r.isMinor && f.ok ? 'https://ifc-production.example/#/photo/sample' : null });
    }
    if (/^\/api\/photo\/[^/]+$/.test(path)) { if (method === 'POST') { const r = leo(); if (r) faces.set(r.id, { ...faceOf(r), guardianOk: Boolean(b.yes) }); } return guard(); }
    m = /^\/api\/projects\/([^/]+)\/(marketing|film-page|listings)(?:\/([\w-]+))?(?:\/([\w-]+))?$/.exec(path); const p = m?.[1]; if (!m || !rec[`/api/projects/${p}`]) return null; if (!on(p, 'marketing') || (m[2] !== 'marketing' && !on(p, m[2] === 'listings' ? 'listings' : 'film_page'))) return off();
    if (m[2] === 'marketing') {
      if (m[3] === 'pictures') { if (method === 'POST') { const id = `added-${n += 1}`; art1.set(id, jpeg(b.large)); return ok({ id }); } folk(p); const ids = [...kitOf(p).pics.map((x) => x.id), ...folk(p).filter((x) => x.face?.has).map((x) => x.id)]; if (m[4]) return art1.has(m[4]) ? ok({ picture: art1.get(m[4]) }) : ok({ error: 'That picture isn\'t here any more.' }, 404); return ok({ pictures: Object.fromEntries(ids.filter((id) => art1.has(id)).map((id) => [id, art1.get(id)])) }); }
      if (m[3] === 'faces') { const r = people.on(p).find((x) => x.id === m[4]); const f = r && faceOf(r); if (f?.has && !f.byProducer) return ok({ error: 'They added their own photo. Ask them to change it from their page.' }, 409); art1.set(m[4], jpeg(b.large)); faces.set(m[4], { bio: '', ...f, has: true, w: b.w, h: b.h, colors: b.colors, byProducer: true, ok: false, guardianOk: false }); return ok({ people: folk(p) }); }
      if (m[3] === 'words') return WAYS[b.what] && p === project ? ok({ ways: WAYS[b.what].map(([text, why], i) => ({ id: `way-${i + 1}`, text, why })) }) : ok({ error: 'The sample guide only has a tagline and an outline for Static Bloom. With your own key in, it writes any of these.' }, 409);
      if (method === 'PUT') { const o = kitOf(p); return save(o, K.cleanKit, 'kit', b, (x) => kits.set(p, x)) ?? answer(p, 'kit', kitOf(p)); }
      return all(p).then((d) => ok(copy({ ...d, pageUp: Boolean(pageOf(p).live), guide: { on: on(p, 'story_guide'), connected: true, service: 'claude' } })));
    }
    if (m[2] === 'listings') { if (method === 'PUT') return save(listOf(p), L.cleanListing, 'listing', b, (x) => lists.set(p, x)) ?? answer(p, 'listing', listOf(p)); return ok(copy({ listing: listOf(p), site: pageOf(p).live?.url ?? '', own: ['ifc-production.example', F.FILM_DOMAIN, pageOf(p).page.domain].filter(Boolean) })); }
    if (m[3] === 'live') return all(p).then((d) => { const o = pageOf(p); if (!b.up) { o.live = null; return ok(copy(pageView(p))); } const { data, held } = F.snapshotOf({ now: d.kit, page: o.page, from: d.from, people: d.people, film: d.film, festivals: fests?.forPage(p) ?? [] }); const { stop } = F.beforeLive(o.page, data, held); if (stop.length) return ok({ error: stop[0] }, 400); o.live = { at: new Date().toISOString(), url: `https://${base}${o.page.slug}`, data: copy(data) }; return ok(copy(pageView(p))); });
    if (method === 'PUT') { const o = pageOf(p); if (b.slug !== undefined && F.slugOf(b.slug) === 'night-bus') return ok({ error: 'Another film already has that address. Try adding the year or your name.', code: 'taken' }, 400); return save(o.page, F.cleanPage, 'page', b, (x) => { o.page = x; }) ?? answer(p, 'page', o.page); }
    return ok(copy(pageView(p)));
  };
}
