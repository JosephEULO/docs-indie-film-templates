// A film's own page (module 'film_page'): how it looks, its address, what's on it, and the page itself. The server, the app's preview and
// the production binder all draw it with `pageHtml`, so what a producer sees before it goes up is what everyone gets. It's one plain page
// with no scripts in it. Its colors come from the poster.
import { linkOf } from './casting.js';
import { creditsOf, faceOk, heldBack, lengthWord, nameOk, PICTURE, posterOf, said, stills } from './marketing.js';
import { laurelPaths } from './laurel.js';
import * as FONTS from './pageFonts.js';
import { mergeFields, same } from './storyPlan.js';
import { hexOf } from './visionBook.js';

export const LIMITS = { slug: 40, domain: 100 };
export const EMPTY = { slug: '', address: 'app', domain: '', look: 'poster', ground: 'dark', color: '', hide: [] };
export const FIELDS = Object.keys(EMPTY);
export const NAMES = { slug: 'the address', address: 'which address it uses', domain: 'your own address', look: 'the lettering', ground: 'light or dark', color: 'the color', hide: 'what\'s on the page' };
/** The lettering. `wide` is about how wide one letter is, so a title can fill the page like it fills a poster. */
export const LOOKS = [
  { id: 'poster', name: 'Poster', say: 'Tall and narrow, like the credits on a one-sheet.', font: 'league', wide: 0.37, line: 0.88, most: 15 },
  { id: 'page', name: 'Script page', say: 'The typewriter letters a screenplay is set in.', font: 'courier', wide: 0.6, line: 1, most: 7 },
  { id: 'opera', name: 'Opera', say: 'Thick and hairline strokes, for something grand.', font: 'bodoni', wide: 0.52, line: 0.98, most: 9 },
  { id: 'odd', name: 'Odd', say: 'Wide and a little strange.', font: 'syne', wide: 0.62, line: 0.98, most: 8 },
  { id: 'plain', name: 'Plain', say: 'Quiet, and out of the picture\'s way.', font: 'hanken', wide: 0.54, line: 1, most: 8 },
];
export const GROUNDS = [['dark', 'Dark'], ['light', 'Light']];
export const PARTS = [['trailer', 'Trailer'], ['story', 'Synopsis'], ['statement', 'Director\'s statement'], ['stills', 'Stills'], ['festivals', 'Festivals and screenings'], ['people', 'Photos of cast and crew'], ['credits', 'Full credits'], ['links', 'Links'], ['contact', 'Contact'], ['treatment', 'Treatment']];
/** The treatment gives the ending away, so it's off until somebody turns it on. `hide` holds what's been switched, whichever way. */
const OFF_FIRST = ['treatment']; export const shows = (now, part) => now.hide.includes(part) === OFF_FIRST.includes(part);
export const flip = (now, part) => ({ hide: now.hide.includes(part) ? now.hide.filter((x) => x !== part) : [...now.hide, part] });

// --- its address --------------------------------------------------------------------------------------------------------------------------
export const slugOf = (v) => String(v ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, LIMITS.slug).replace(/^-+|-+$/g, '');
const TAKEN = ['www', 'api', 'app', 'studio', 'studios', 'admin', 'mail', 'email', 'help', 'support', 'login', 'signin', 'sign-in', 'account', 'accounts', 'billing', 'pay', 'payments', 'security', 'status', 'blog', 'shop', 'store', 'static', 'assets', 'cdn', 'dev', 'test', 'staging', 'ftp', 'smtp', 'imap', 'ns1', 'ns2', 'festival', 'festivals', 'magazine', 'indie-film-mojo', 'indiefilmmojo'];
/** What's wrong with an address, or ''. */
export const slugTrouble = (s) => (!s ? 'Give the page an address first.' : s.length < 2 ? 'That\'s too short. Use two letters or more.' : TAKEN.includes(s) ? 'That one is kept for the site itself. Try another.' : '');
export function domainOf(v) { const t = String(v ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').slice(0, LIMITS.domain); return /^(?!-)([a-z0-9-]{1,63}\.)+[a-z]{2,24}$/.test(t) && !/(^|\.)-|-\./.test(t) ? t : ''; }
export const FILM_DOMAIN = 'indiefilmmojo.com';
export function cleanPage(b) {
  const out = {}; const one = (v, l, or) => (l.includes(v) ? v : or);
  if ('slug' in b) out.slug = slugOf(b.slug); if ('address' in b) out.address = one(b.address, ['app', 'sub', 'own'], 'app'); if ('domain' in b) out.domain = domainOf(b.domain);
  if ('look' in b) out.look = one(b.look, LOOKS.map((l) => l.id), 'poster'); if ('ground' in b) out.ground = one(b.ground, ['dark', 'light'], 'dark'); if ('color' in b) out.color = hexOf(b.color);
  if ('hide' in b) out.hide = [...new Set((Array.isArray(b.hide) ? b.hide : []).filter((x) => PARTS.some(([id]) => id === x)))]; return out;
}
export const changesIn = (from, to) => Object.fromEntries(FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]]));
export const mergePage = (from, mine, theirs) => mergeFields({ fields: FIELDS, byId: [] }, from, mine, theirs);

// --- color --------------------------------------------------------------------------------------------------------------------------------
const parts = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const hex = (p) => `#${p.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
export const mix = (a, b, n) => { const [p, q] = [parts(a), parts(b)]; return hex(p.map((v, i) => v + (q[i] - v) * n)); };
const lum = (h) => { const [r, g, b] = parts(h).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const strength = (h) => { const p = parts(h); return Math.max(...p) - Math.min(...p); };
/** The same color, moved toward white or black until it can be read on `on`. */
export function readable(color, on, least) { const to = lum(on) > 0.3 ? '#000000' : '#ffffff'; for (let n = 0; n <= 1; n += 0.05) { const t = mix(color, to, n); if (contrast(t, on) >= least) return t; } return to; }
/** The page's colors, from the poster's. `color` is one somebody picked instead. */
export function tones(colors, ground, color = '') {
  const list = colors.length ? colors : ['#8a8f98']; const byLight = [...list].sort((a, b) => lum(a) - lum(b)); const lively = color || [...list].sort((a, b) => strength(b) - strength(a))[0]; const dark = ground !== 'light';
  // As much of the poster's own darkest or lightest color as leaves the words easy to read.
  const from = mix(dark ? byLight[0] : byLight.at(-1), lively, 0.08); let bg = from; for (let n = 0.05; n <= 1 && (dark ? lum(bg) > 0.016 : lum(bg) < 0.78); n += 0.05) bg = mix(from, dark ? '#000000' : '#ffffff', n);
  const fg = readable(mix(lively, dark ? '#ffffff' : '#000000', 0.9), bg, 11); return { bg, fg, soft: readable(mix(fg, bg, 0.36), bg, 5), accent: readable(lively, bg, 4.5), panel: mix(bg, fg, 0.07), line: mix(bg, fg, 0.2) };
}

// --- what goes on it ----------------------------------------------------------------------------------------------------------------------
/** `festivals` is what the festival run lets out (see forPage in festivals.js). Everything the page says, taken from the kit as it is now. Going live keeps a copy of this. Whatever can't be shown is left out and named in `held`. */
export function snapshotOf({ now, page, from, people, film, festivals = [] }) {
  const held = []; const pic = (p) => { const why = heldBack(p, people); if (why) { held.push(why); return null; } return { id: p.id, caption: p.caption, by: p.by, w: p.w, h: p.h, colors: p.colors, who: p.who }; };
  const first = posterOf(now); const poster = first && pic(first); const shown = stills(now).filter((p) => !p.off); const lead = shown.find((p) => p.lead) ?? shown.find((p) => p.kind === 'still') ?? null; const all = shown.map((p) => [p, pic(p)]).filter(([, q]) => q);
  const get = (k) => said(now, from, k); const url = shows(page, 'trailer') ? linkOf(now.trailer) : '';
  const faces = shows(page, 'people') ? people.filter((p) => faceOk(p)).map((p) => ({ id: p.id, name: p.credit, role: p.role, kind: p.kind, bio: p.face.bio, w: p.face.w, h: p.face.h, colors: p.face.colors })) : [];
  return {
    data: {
      title: film.title, tagline: now.tagline, logline: get('logline'), facts: [now.year, lengthWord(get('minutes')), get('genres').join(', '), now.country, now.language, PICTURE.find(([id]) => id && id === now.picture)?.[1]].filter(Boolean),
      short: shows(page, 'story') ? now.short : '', long: shows(page, 'story') ? now.long : '', statement: shows(page, 'statement') ? get('statement') : '', treatment: shows(page, 'treatment') ? now.treatment : '', trailer: url,
      poster, lead: all.find(([p]) => p.id === lead?.id)?.[1] ?? null, stills: shows(page, 'stills') ? all.filter(([p]) => p.id !== lead?.id).map(([, q]) => q) : [], people: faces, festivals: shows(page, 'festivals') ? festivals : [], credits: creditsOf(now, people), full: shows(page, 'credits'),
      links: shows(page, 'links') ? now.links.map((l) => ({ name: l.name, link: linkOf(l.link) })).filter((l) => l.link) : [], contact: shows(page, 'contact') ? now.contact : '',
      look: page.look, ground: page.ground, tones: tones(poster?.colors?.length ? poster.colors : lead?.colors ?? [], page.ground, page.color), minutes: get('minutes'), year: now.year, genres: get('genres'),
      names: people.filter(nameOk).filter((p) => p.minor).map((p) => ({ id: p.id, name: p.credit })),
    },
    held: [...new Set(held)],
  };
}
/** The copy that's up, with anything taken out that stopped being allowed since. `people` is how things stand right now. */
export function trimNow(data, people) {
  const by = new Map(people.map((p) => [p.id, p])); const fine = (p) => (p && p.who.every((id) => by.has(id)) && !heldBack(p, people) ? p : null); const gone = data.names.filter((n) => !by.has(n.id) || !nameOk(by.get(n.id))).map((n) => n.name);
  return { ...data, poster: fine(data.poster), lead: fine(data.lead), stills: data.stills.filter(fine), people: data.people.filter((f) => by.has(f.id) && faceOk(by.get(f.id))), credits: data.credits.map((r) => ({ ...r, names: r.names.filter((n) => !gone.includes(n.name)) })).filter((r) => r.names.length) };
}
/** What a producer should know before it goes up. The first list stops it. */
export function beforeLive(page, data, held) {
  const stop = []; const know = []; const t = slugTrouble(page.slug); if (t) stop.push(t); if (!data.logline.trim() && !data.short.trim()) stop.push('Write a logline or a short synopsis first.');
  if (!data.poster) know.push('There\'s no poster on it yet.'); if (!data.trailer) know.push('There\'s no trailer on it yet.'); if (!data.credits.some((r) => r.job === 'directed by')) know.push('Nobody is credited as the director.'); return { stop, know: [...know, ...held.map((h) => `One picture is left out. ${h}`)] };
}
/** YouTube and Vimeo play on the page. Anything else opens where it lives. */
export function playerOf(url) {
  try { const u = new URL(url); const host = u.hostname.replace(/^(www|m)\./, ''); const id = host === 'youtu.be' ? u.pathname.slice(1) : host === 'youtube.com' ? u.searchParams.get('v') ?? /^\/(?:embed|shorts)\/([\w-]+)/.exec(u.pathname)?.[1] : ''; if (id && /^[\w-]{6,20}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`; const v = host === 'vimeo.com' ? /^\/(\d{5,12})(?:\/(\w{6,20}))?$/.exec(u.pathname) : null; return v ? `https://player.vimeo.com/video/${v[1]}?dnt=1${v[2] ? `&h=${v[2]}` : ''}` : ''; } catch { return ''; }
}

const BRANCHES = `<svg viewBox="0 0 320 160" aria-hidden="true">${laurelPaths(320, 160).map((p) => `<path d="${p}"/>`).join('')}</svg>`;

// --- the page itself ----------------------------------------------------------------------------------------------------------------------
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x]); const paras = (t) => String(t).trim().split(/\n\s*\n/).filter(Boolean).map((p) => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');
const face = (family, data, weight = '400') => `@font-face{font-family:${family};src:url(data:font/woff2;base64,${data}) format("woff2");font-weight:${weight};font-display:block}`; const nl = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '');
/**
 * The whole page as one file. `src(id, kind)` gives a picture's address ('pic' or 'face'). `url` is where it lives, for a link preview, and
 * `card` is the picture that goes with it. `report` is where someone can write about a page that shouldn't be up. `still` is for looking at it
 * inside the app: the trailer's place is marked, and nothing is fetched from anywhere. A screening is off the page the day after `today`.
 */
export function pageHtml(d, { src, url = '', card = '', report = '', still = false, today = '' }) {
  const look = LOOKS.find((l) => l.id === d.look) ?? LOOKS[0]; const t = d.tones; const title = d.title.trim() || 'Untitled'; const longest = Math.max(...title.split(/\s+/).map((w) => w.length), 3); const across = title.length <= 24 ? Math.max(title.length, 4) : Math.max(longest, Math.ceil(title.length / 2));
  const size = `clamp(2.6rem, min(${(92 / (across * look.wide)).toFixed(2)}vw, 30vh), ${look.most}rem)`; const about = d.logline || d.short; const player = d.trailer && playerOf(d.trailer); const lead = d.lead;
  const img = (p, kind, alt, more = '') => `<img src="${esc(src(p.id, kind))}" width="${p.w}" height="${p.h}" alt="${esc(alt)}" style="background:${p.colors?.[0] ?? t.panel}"${more}>`; const minutes = Number(d.minutes) || 0;
  const json = { '@context': 'https://schema.org', '@type': 'Movie', name: title, ...(about && { description: about }), ...(d.year && { dateCreated: d.year }), ...(minutes && { duration: `PT${minutes}M` }), ...(d.genres.length && { genre: d.genres }), ...(card && { image: card }), ...(url && { url }), ...Object.fromEntries([['directed by', 'director'], ['starring', 'actor']].map(([j, k]) => [k, d.credits.find((r) => r.job === j)?.names.map((n) => ({ '@type': 'Person', name: n.name }))]).filter(([, v]) => v)) };
  const block = d.credits.filter((r) => ['directed by', 'written by', 'starring', 'produced by', 'executive producer', 'director of photography', 'edited by', 'music by'].includes(r.job));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(about.slice(0, 300))}">
<meta name="theme-color" content="${t.bg}">
<meta property="og:type" content="video.movie"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc((d.tagline || about).slice(0, 200))}">${url ? `<meta property="og:url" content="${esc(url)}"><link rel="canonical" href="${esc(url)}">` : ''}${card ? `<meta property="og:image" content="${esc(card)}"><meta name="twitter:card" content="summary_large_image">` : ''}
<script type="application/ld+json">${JSON.stringify(json).replace(/</g, '\\u003c')}</script>
<style>
${face('Title', FONTS[look.font], ['league', 'courier'].includes(look.font) ? '400 900' : '400 800')}${look.font === 'league' ? '' : face('Block', FONTS.league)}${look.font === 'hanken' ? '' : face('Text', FONTS.hanken, '100 900')}
:root{color-scheme:${d.ground};--bg:${t.bg};--fg:${t.fg};--soft:${t.soft};--accent:${t.accent};--panel:${t.panel};--line:${t.line};--edge:clamp(1.15rem,5vw,5rem)}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--fg);font:400 1.0625rem/1.62 ${look.font === 'hanken' ? 'Title' : 'Text'},system-ui,sans-serif}
img{display:block;max-width:100%;height:auto}a{color:var(--accent);text-underline-offset:.2em}a:focus-visible,summary:focus-visible{outline:3px solid var(--accent);outline-offset:3px}h1,h2,p{margin:0}p+p{margin-top:1em}
h1{font:${look.font === 'courier' ? 700 : look.font === 'league' ? 400 : look.font === 'bodoni' ? 500 : 700} ${size}/${look.line} Title,serif;letter-spacing:${look.font === 'league' ? '0' : '-.02em'};text-wrap:balance;overflow-wrap:anywhere}
h2{font:${look.font === 'league' ? 400 : 700} ${look.font === 'league' ? '2.1rem' : '1.5rem'}/1.1 Title,serif;margin-bottom:.9rem;text-wrap:balance}
.top{position:relative}.lead{width:100%;height:min(82vh,58vw);min-height:19rem;object-fit:cover}.over{padding:0 var(--edge)}
.top.has .over{position:absolute;inset:auto 0 0;padding-top:9rem;background:linear-gradient(to top,var(--bg) 4%,${t.bg}d9 38%,${t.bg}00)}.top.bare .over{padding-top:clamp(3rem,12vh,9rem)}
.tag{font-size:clamp(1.05rem,1.7vw,1.4rem);line-height:1.4;margin-top:.7rem;color:var(--accent);max-width:36ch;text-wrap:balance}
.main{display:grid;grid-template-columns:minmax(0,1fr);gap:clamp(2rem,4vw,4rem);padding:clamp(1.6rem,3.4vw,3.2rem) var(--edge) 0}
.poster img{width:min(100%,21rem);box-shadow:0 1.6rem 3.4rem -1.4rem #0009}.facts{margin-top:1.2rem;color:var(--soft);max-width:21rem}.go{display:inline-block;margin-top:1.3rem;padding:.78rem 1.25rem;background:var(--accent);color:var(--bg);font-weight:650;text-decoration:none}
.log{font-size:clamp(1.35rem,2.5vw,2.05rem);line-height:1.34;font-weight:450;max-width:30em;text-wrap:pretty}.text{max-width:66ch}.text+.text,.log+.text,.video+.text{margin-top:clamp(1.8rem,3.4vw,3rem)}
.video{margin-top:clamp(1.6rem,3vw,2.6rem);aspect-ratio:16/9;background:#000}.video iframe{width:100%;height:100%;border:0;display:block}.wait{display:grid;place-content:center;color:#cfcfcf}.said{border-left:3px solid var(--accent);padding-left:1.4rem}
.wide{padding:clamp(2.8rem,6vw,5.4rem) var(--edge) 0}.row{display:flex;flex-wrap:wrap;gap:.5rem}.row figure{margin:0;min-width:min(100%,14rem)}.row figure img{width:100%;height:100%;object-fit:cover}.row figure div{overflow:hidden}figcaption{font-size:.86rem;line-height:1.45;color:var(--soft);padding:.45rem 0 .6rem}.row i{flex:1e6 0 0;height:0}
.folk{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(9.5rem,44%),1fr));gap:1.6rem 1.1rem}.folk img{width:100%;aspect-ratio:4/5;object-fit:cover}.folk b{display:block;margin-top:.6rem;font-weight:650;line-height:1.3}.folk span{color:var(--soft);font-size:.92rem;line-height:1.4;display:block}.folk p{font-size:.92rem;line-height:1.5;margin-top:.4rem}
.roll{columns:2 20rem;column-gap:3rem;margin:0}.roll div{break-inside:avoid;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:1rem;padding:.34rem 0}.roll dt{color:var(--soft);text-align:right}.roll dt:first-letter{text-transform:uppercase}.roll dd{margin:0;font-weight:550}
.fests{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(17rem,100%),1fr));gap:2.4rem 2rem}.fest{text-align:center}.laurel{position:relative;max-width:19rem;margin:0 auto;aspect-ratio:2/1;display:grid;place-content:center;padding:0 3.9rem 1.1rem}.laurel svg{position:absolute;inset:0;width:100%;height:100%;fill:var(--accent)}.laurel small{font-size:.8rem;line-height:1.3}.laurel b{font:${look.font === 'league' ? 400 : 700} 1.3rem/1.12 Title,serif;margin:.15rem 0;text-wrap:balance}.laurel a{color:inherit;text-decoration:none}.laurel span,.fest>span{color:var(--soft);font-size:.9rem;display:block}.fest p{margin-top:.6rem;font-size:.98rem;line-height:1.45}
summary{cursor:pointer;width:fit-content}summary h2{display:inline;margin:0}details .text{margin-top:1.2rem}ul{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:.5rem 1.8rem}
.block{margin-top:clamp(3.4rem,8vw,7rem);padding:clamp(2rem,4vw,3rem) var(--edge) calc(2.2rem + env(safe-area-inset-bottom));background:var(--panel);text-align:center}
.bill{font:400 clamp(1.45rem,2.7vw,2.3rem)/1.13 ${look.font === 'league' ? 'Title' : 'Block'},Impact,sans-serif;max-width:32em;margin:0 auto;text-wrap:balance;text-transform:uppercase}.bill small{font-size:.58em;text-transform:lowercase;color:var(--soft);padding:0 .1em}.end{margin-top:1.6rem;color:var(--soft);font-size:.92rem}.end a{color:inherit}
@media(min-width:54rem){.main.two{grid-template-columns:minmax(15rem,21rem) minmax(0,1fr)}.poster{position:sticky;top:2rem;align-self:start}}
@media print{.video,.go{display:none}body{background:#fff;color:#000}}
</style>
</head>
<body>
<header class="top ${lead ? 'has' : 'bare'}">${lead ? img(lead, 'pic', lead.caption || `A still from ${title}`, ' class="lead" fetchpriority="high"') : ''}
<div class="over"><h1>${esc(title)}</h1>${d.tagline ? `<p class="tag">${esc(d.tagline)}</p>` : ''}</div></header>
<main>
<div class="main${d.poster ? ' two' : ''}">
${d.poster ? `<div class="poster">${img(d.poster, 'pic', `The poster for ${title}`)}${d.facts.length ? `<p class="facts">${d.facts.map(esc).join('<br>')}</p>` : ''}</div>` : ''}
<div>${d.logline ? `<p class="log">${esc(d.logline)}</p>` : ''}${!d.poster && d.facts.length ? `<p class="facts">${d.facts.map(esc).join('<br>')}</p>` : ''}
${player && still ? '<div class="video wait">The trailer plays here</div>' : player ? `<div class="video"><iframe src="${esc(player)}" title="The trailer for ${esc(title)}" loading="lazy" allow="fullscreen; picture-in-picture" allowfullscreen></iframe></div>` : d.trailer ? `<a class="go" href="${esc(d.trailer)}" rel="noopener noreferrer" target="_blank">Watch the trailer</a>` : ''}
${d.long || d.short ? `<section class="text"><h2>The story</h2>${paras(d.long || d.short)}</section>` : ''}
${d.statement ? `<section class="text said"><h2>From the director</h2>${paras(d.statement)}</section>` : ''}</div>
</div>
${d.festivals?.length ? `<section class="wide"><h2>At festivals</h2><div class="fests">${d.festivals.map((f) => `<div class="fest"><div class="laurel">${BRANCHES}<small>${esc(f.top)}</small><b>${f.link ? `<a href="${esc(f.link)}" rel="noopener noreferrer" target="_blank">${esc(f.name)}</a>` : esc(f.name)}</b>${f.year ? `<span>${esc(f.year)}</span>` : ''}</div>${f.place ? `<span>${esc(f.place)}</span>` : ''}${f.shows.filter((s) => s.on >= today).map((s) => `<p>${esc([s.words, s.venue].filter(Boolean).join(', '))}${s.tickets ? `<br><a href="${esc(s.tickets)}" rel="noopener noreferrer" target="_blank">Tickets</a>` : ''}</p>`).join('')}</div>`).join('')}</div></section>` : ''}
${d.stills.length ? `<section class="wide"><h2>Stills</h2><div class="row">${d.stills.map((p) => { const r = Math.min(2.6, Math.max(0.5, p.w / p.h)); return `<figure style="flex:${r.toFixed(3)} 1 ${(r * 15).toFixed(2)}rem"><div style="aspect-ratio:${r.toFixed(3)}">${img(p, 'pic', p.caption || `A picture from ${title}`, ' loading="lazy"')}</div>${p.caption || p.by ? `<figcaption>${esc([p.caption, p.by && `Photo: ${p.by}`].filter(Boolean).join(p.caption && /[.!?]$/.test(p.caption) ? ' ' : '. '))}</figcaption>` : ''}</figure>`; }).join('')}<i></i></div></section>` : ''}
${d.people.length ? `<section class="wide"><h2>The people</h2><div class="folk">${d.people.map((p) => `<div>${img(p, 'face', p.name, ' loading="lazy"')}<b>${esc(p.name)}</b>${p.role ? `<span>${esc(p.role)}</span>` : ''}${p.bio ? `<p>${esc(p.bio)}</p>` : ''}</div>`).join('')}</div></section>` : ''}
${d.treatment ? `<section class="wide"><details><summary><h2>Read the treatment</h2></summary><div class="text">${paras(d.treatment)}</div></details></section>` : ''}
${d.full && d.credits.length ? `<section class="wide"><h2>Credits</h2><dl class="roll">${d.credits.map((r) => (r.job === 'starring' ? r.names.map((n) => `<div><dt>${esc(n.as || 'Cast')}</dt><dd>${esc(n.name)}</dd></div>`).join('') : `<div><dt>${esc(r.job)}</dt><dd>${r.names.map((n) => esc(n.name)).join('<br>')}</dd></div>`)).join('')}</dl></section>` : ''}
${d.links.length || d.contact ? `<section class="wide"><h2>${d.links.length ? 'See more' : 'Contact'}</h2>${d.links.length ? `<ul>${d.links.map((l) => `<li><a href="${esc(l.link)}" rel="noopener noreferrer" target="_blank">${esc(l.name || new URL(l.link).hostname.replace(/^www\./, ''))}</a></li>`).join('')}</ul>` : ''}${d.contact ? `<p${d.links.length ? ' style="margin-top:1rem"' : ''}>${/^\S+@\S+\.\S+$/.test(d.contact) ? `<a href="mailto:${esc(d.contact)}">${esc(d.contact)}</a>` : linkOf(d.contact) && !/\s/.test(d.contact) ? `<a href="${esc(linkOf(d.contact))}" rel="noopener noreferrer" target="_blank">${esc(d.contact)}</a>` : esc(d.contact)}</p>` : ''}</section>` : ''}
</main>
<footer class="block">${block.length ? `<p class="bill">${block.map((r) => `<small>${esc(r.job)}</small> ${esc(nl(r.names.map((n) => n.name)))}`).join(' ')}</p>` : ''}<p class="end">Made with the indie film collective${report ? `<br><a href="mailto:${esc(report)}?subject=${encodeURIComponent(`A problem with the page for ${title}`)}">Report a problem with this page</a>` : ''}</p></footer>
</body>
</html>
`;
}
