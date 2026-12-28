// Where a film is headed and what it takes to get in (module 'distribution'), shared by the server, the app and the preview. The checklist
// runs from before the shoot to the day a distributor writes back. What the rest of the app already knows ticks itself, a place that needs
// a file puts it on the list, and nothing here ever stops anyone. The specs were read on the places' own pages on December 27, 2026.
import { linkOf } from './casting.js';
import { creditsOf, newId, posters, said, stills } from './marketing.js';
import { clockOf, lockOf, secsFrom, songsOf } from './postPlan.js';
import { mergeFields, same } from './storyPlan.js';

export const READ_ON = '2026-12-27';
export const LIMITS = { places: 40, ticks: 200, cues: 200, ai: 400, offers: 40, quotes: 20, asks: 80, name: 120, line: 200, link: 500, note: 2000, money: 100000000000 };
const line = (v, max = LIMITS.line) => String(v ?? '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); const words = (v, max = LIMITS.note) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').slice(0, max);
const one = (v, l) => (l.some(([k]) => k === v) ? v : ''); const idOf = (v) => String(v ?? '').replace(/[^\w-]/g, '').slice(0, 60); const day = (v) => { const t = String(v ?? ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return ''; const d = new Date(`${t}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t ? t : ''; };
const whole = (v, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0; }; const secs = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Math.min(86400, Math.round(Number(v))));
const rows = (v, max, make, k) => { const ids = new Set(); return v.slice(0, max).filter((x) => x && typeof x === 'object').map((x) => { let id = idOf(x.id) || newId(k); while (ids.has(id)) id = `${id}x`; ids.add(id); return { id, ...make(x) }; }); };

// --- the places ---------------------------------------------------------------------------------------------------------------------------
/** `self` is whether a filmmaker can send it in without a company between them. `needs` are checklist ids. */
const STORE = ['master', 'mixes', 'captions', 'clean', 'posters', 'words', 'title'];
export const PLACES = [
  { id: 'festivals', group: 'Festivals and cinemas', name: 'Festivals', self: true, file: 'An H.264 screener to apply, then usually a DCP to screen', sound: '5.1 is best on the big screen', caps: 'Many ask for them, sometimes on the picture', say: 'The DCP is often due a few weeks after they say yes, so plan for it before you apply.', needs: ['screener', 'dcp', 'dcpcap', 'mixes', 'captions', 'stills', 'words'], room: 'festivals' },
  { id: 'cinema', group: 'Festivals and cinemas', name: 'A cinema booking', self: true, file: 'A DCP, 2K Flat or Scope, at 24 frames a second', sound: '5.1 or stereo', caps: 'Ask the cinema', say: 'You arrange it with the cinema. Most want the DCP about two weeks ahead, and a backup.', needs: ['dcp', 'mixes', 'posters', 'title'] },
  { id: 'youtube', group: 'Online, open to anyone', name: 'YouTube', self: true, file: 'H.264 MP4 at the rate you shot', sound: 'Stereo or 5.1', caps: 'You add an SRT file', say: 'A film anyone can watch online is turned down by some festivals and buyers, so most people make this the last stop.', needs: ['screener', 'captions', 'clean', 'words', 'cues'], link: 'https://support.google.com/youtube/answer/1722171', early: true },
  { id: 'vimeo', group: 'Online, open to anyone', name: 'Vimeo', self: true, file: 'H.264, H.265 or ProRes 422 HQ', sound: 'Stereo', caps: 'You add an SRT file', say: 'Good for a private link while you\'re still submitting.', needs: ['screener', 'captions', 'words'], link: 'https://help.vimeo.com/hc/en-us/articles/12426043233169-Video-and-audio-compression-guidelines', early: true },
  { id: 'filmhub', group: 'Stores and streaming', name: 'Filmhub', self: true, file: 'ProRes 422 or 422 HQ, or DNxHD', sound: '5.1 is best, stereo is accepted, at -24 LUFS', caps: 'English captions for deaf and hard of hearing viewers, on every film', say: 'A distributor that takes films straight from filmmakers and offers them to many channels. It refuses captions, logos and web addresses on the picture. Read its contract before you sign.', needs: [...STORE, 'insurance'], link: 'https://help.filmhub.com/en/articles/2663770-video-audio-requirements' },
  { id: 'apple', group: 'Stores and streaming', name: 'Apple TV', self: false, file: 'ProRes 422 HQ, HD or 4K', sound: 'Stereo, and 5.1 if you made one', caps: 'An SCC file in the US', say: 'Every film goes in through a company Apple has approved.', needs: STORE, link: 'https://itunespartner.apple.com/tv-movies/partner-directory' },
  { id: 'amazon', group: 'Stores and streaming', name: 'Amazon Prime Video', self: false, file: 'ProRes 422 HQ', sound: 'Stereo and 5.1', caps: 'Required', say: 'New filmmakers without an account can\'t send films in themselves, so a distributor does it.', needs: [...STORE, 'insurance'], link: 'https://videocentral.amazon.com/support/delivery-experience/videos/video-requirements' },
  { id: 'tubi', group: 'Stores and streaming', name: 'Tubi', self: false, file: 'ProRes is best', sound: 'They tell you when you sign up', caps: 'Required', say: 'Usually through a distributor. Its full list is private until then.', needs: [...STORE, 'insurance'] },
  { id: 'netflix', group: 'Stores and streaming', name: 'Netflix', self: false, file: 'They give it to the companies they work with', sound: '5.1 and stereo', caps: 'Required', say: 'It only listens to an agent, a lawyer, or a company it already works with.', needs: [...STORE, 'stems', 'textless', 'insurance', 'cues'], link: 'https://help.netflix.com/en/node/100386' },
  { id: 'tv', group: 'Television and distributors', name: 'Public television', self: true, file: 'ProRes 422 HQ, 1080', sound: 'Stereo or 5.1, and the voices, music and effects apart', caps: 'Required, as an SCC file', say: 'Your local station, or NETA, takes films from independent producers when they fit a program slot.', needs: ['master', 'textless', 'mixes', 'stems', 'captions', 'dialogue', 'cues', 'stills', 'words', 'title', 'insurance'], link: 'https://www.netaonline.org/programming-service/producers' },
  { id: 'distributor', group: 'Television and distributors', name: 'A distributor', self: true, file: 'Usually ProRes 422 HQ', sound: '5.1, stereo, and the voices, music and effects apart', caps: 'Required', say: 'Each one has its own list. Get it in writing before you sign, because making every file on it costs money.', needs: ['master', 'textless', 'mixes', 'stems', 'captions', 'dialogue', 'cues', 'trailer', 'posters', 'clean', 'stills', 'words', 'title', 'insurance'] },
];
export const placeBy = (id) => PLACES.find((p) => p.id === id);

// --- the checklist ------------------------------------------------------------------------------------------------------------------------
export const STAGES = [['before', 'Before the shoot'], ['shoot', 'While you shoot'], ['edit', 'In the edit'], ['final', 'After the final lock'], ['market', 'To show people'], ['offer', 'When someone makes an offer']];
/** `file` is something you can hold, so it has a place it's kept. `any` stays on the list wherever the film is headed. */
export const ITEMS = [
  ['goal', 'before', 'Pick where the film is headed', 'It decides which files you make, so nobody finds out at the end.', { any: true, panel: 'places' }],
  ['settings', 'before', 'Pick one frame rate, size and shape for every camera', 'Phones too. Stores want the rate you shot at, and no one can fix a mix of rates later.', { any: true, panel: 'settings' }],
  ['aims', 'before', 'List five festivals you\'re aiming for', 'With how long a film they take, their deadlines, and what they say about AI.', { any: true, room: 'festivals', only: ['festivals'] }],
  ['rights', 'before', 'Start your Chain of Title', 'The script, the agreements and the releases. It\'s far easier to collect as you go.', { any: true, room: 'cot' }],
  ['ailog', 'before', 'Start a list of anything made with AI', 'Pictures, sound and voices. Many festivals ask now, and a few turn it down.', { any: true, panel: 'ai' }],
  ['money', 'before', 'Save some of the budget for the end', 'The sound mix, captions, a cinema file and insurance come when the money is usually gone.', { any: true, room: 'budgets' }],
  ['morning', 'shoot', 'Check the settings on every camera each morning', 'One phone on the wrong rate is a scene you fix by hand.', { any: true }],
  ['tone', 'shoot', 'Record 30 seconds of quiet at each place', 'And the doors, steps and props. They rebuild the sound for other languages.', { any: true }],
  ['plates', 'shoot', 'Shoot an empty version of any shot that will hold a title', 'It makes the version without words simple.', { any: true }],
  ['daily', 'shoot', 'Take stills every day', 'Festivals, magazines and stores all ask, and you can\'t go back for them.', { any: true, room: 'marketing' }],
  ['releases', 'shoot', 'Get releases signed before people go home', 'People, places, and any art or logo in the picture.', { any: true, room: 'cot' }],
  ['rate', 'edit', 'Set the frame rate in DaVinci before bringing anything in', 'DaVinci locks it once there\'s footage in the project.', { any: true }],
  ['tracks', 'edit', 'Keep voices, music and effects on their own tracks', 'From the first cut. Pulling them apart later can mean mixing again.', { any: true }],
  ['titles', 'edit', 'Keep titles and captions on their own tracks', 'Then the version without words is one click.', { any: true }],
  ['cues', 'edit', 'Keep the music cue sheet up to date', 'Each piece: who wrote it, where it starts, how long it plays, and that you may use it.', { any: true, panel: 'cues' }],
  ['ending', 'edit', 'Put the collective\'s logo at the end', 'After the credits, with a line like "Made with the indie film collective". This app gets a credit line too.', { any: true }],
  ['master', 'final', 'The master', 'ProRes 422 HQ at the rate you shot. No color bars, no slate, no black borders added.', { file: true, any: true }],
  ['textless', 'final', 'The master without words', 'The same film with no titles or captions on the picture.', { file: true }],
  ['mixes', 'final', 'The 5.1 and stereo mixes', 'One loudness for cinemas, and one near -24 LKFS for television and stores.', { file: true }],
  ['stems', 'final', 'Voices, music and effects as separate files', 'And one mix with everything but the voices, for other languages.', { file: true }],
  ['captions', 'final', 'Captions in English', 'For deaf and hard of hearing viewers, checked against the finished film. SRT for most, SCC for television and Apple.', { file: true, any: true, panel: 'lines' }],
  ['dialogue', 'final', 'The dialogue list', 'Every line with who says it and when. It can come from your captions file.', { file: true, panel: 'lines' }],
  ['screener', 'final', 'The small copy', 'H.264, 1080p. The one you send with a festival form or a letter.', { file: true, any: true }],
  ['dcp', 'final', 'The cinema file (DCP)', '24 frames a second, 5.1 sound, not locked. Watch it in a real cinema before you send it.', { file: true }],
  ['dcpcap', 'final', 'The cinema file with captions', 'Some festivals want them on the picture.', { file: true }],
  ['watched', 'final', 'Watch every file to the end', 'All of it, with the sound on. Most files that come back had something a person would have seen.', { any: true }],
  ['backups', 'final', 'Two copies in two different places', 'One of them not in your home.', { any: true }],
  ['trailer', 'market', 'The trailer', 'Under two and a half minutes, and a copy without words on it.', { room: 'marketing', any: true }],
  ['posters', 'market', 'The poster in three shapes', '2:3 at 2000 x 3000, 3:4 at 1575 x 2100, and 16:9 at 1920 x 1080.', { file: true }],
  ['clean', 'market', 'A wide picture with no words on it', '16:9. Stores put the title on themselves.', { file: true }],
  ['stills', 'market', 'Stills people have said yes to', 'Five or more, with everyone in them agreed.', { room: 'marketing', any: true }],
  ['words', 'market', 'The logline, the synopsis and the credits', 'The same words everywhere, so nobody has to choose.', { room: 'marketing', any: true }],
  ['asklist', 'offer', 'Get their delivery list in writing', 'Before you sign. It says every file you\'d have to make.', { panel: 'offers', deal: true }],
  ['title', 'offer', 'Every agreement in your Chain of Title', 'They\'ll ask for the whole set, and so will the insurer.', { room: 'cot', deal: true }],
  ['insurance', 'offer', 'Errors and omissions insurance', 'It covers claims about names, music and ideas in the film. Buyers ask for proof of it before the deal is done.', { panel: 'insurance', deal: true }],
  ['lawyer', 'offer', 'Have a lawyer read the contract', 'Someone who does film. Volunteer lawyers for the arts help small films in many states.', { deal: true }],
].map(([id, stage, name, say, more]) => ({ id, stage, name, say, ...more }));
/** What a place's row calls each of them when it's still missing. */
export const NEED = { master: 'the master', textless: 'a master without words', mixes: 'the mixes', stems: 'separate sound files', captions: 'captions', dialogue: 'the dialogue list', screener: 'the small copy', dcp: 'the cinema file', dcpcap: 'a cinema file with captions', trailer: 'the trailer', posters: 'the poster in three shapes', clean: 'a picture with no words', stills: 'stills', words: 'the synopsis and credits', cues: 'the cue sheet', title: 'a finished Chain of Title', insurance: 'insurance' };
export const STATES = [['', 'Not yet'], ['going', 'Working on it'], ['done', 'Done'], ['skip', 'Not needed']];

// --- the sheet ----------------------------------------------------------------------------------------------------------------------------
export const EMPTY = { places: [], ticks: [], cues: [], ai: [], no_ai: '', fps: '', size: '', shape: '', audio: '' };
export const FIELDS = Object.keys(EMPTY);
export const NAMES = { places: 'where it\'s headed', ticks: 'the checklist', cues: 'the cue sheet', ai: 'the AI list', no_ai: 'whether there\'s any AI', fps: 'the frame rate', size: 'the picture size', shape: 'the picture shape', audio: 'the sound settings' };
export const FPS = ['24', '23.976', '25', '29.97', '30']; export const SIZES = [['3840x2160', '4K, 3840 x 2160'], ['4096x2160', 'Cinema 4K, 4096 x 2160'], ['1920x1080', 'HD, 1920 x 1080'], ['6k', '6K or more']]; export const SHAPES = ['1.85:1', '2.39:1', '16:9', '4:3']; export const AUDIO = [['48-24', '48 kHz, 24-bit'], ['48-32', '48 kHz, 32-bit float'], ['48-16', '48 kHz, 16-bit'], ['other', 'Something else']];
export const USES = [['', 'Not said'], ['score', 'Score, made for the film'], ['under', 'Playing under a scene'], ['seen', 'Heard by the characters'], ['sung', 'Performed on camera'], ['open', 'Opening titles'], ['end', 'End credits']];
export const CONSENT = [['', 'Nobody real in it'], ['yes', 'They said yes in writing'], ['ask', 'Still to ask']];
const cleanTick = (t) => ({ state: one(t.state, STATES), ...(ITEMS.some((i) => i.id === idOf(t.id)) ? {} : { name: line(t.name, LIMITS.name), stage: one(t.stage, STAGES) || 'final' }), who: line(t.who, LIMITS.name), by: day(t.by), where: line(t.where), link: line(t.link, LIMITS.link), note: words(t.note) });
const cleanCue = (q) => ({ song: idOf(q.song), title: line(q.title, LIMITS.name), writer: line(q.writer), publisher: line(q.publisher), at: secs(q.at), secs: secs(q.secs), use: one(q.use, USES) });
const cleanAi = (a) => ({ what: line(a.what), tool: line(a.tool, LIMITS.name), made: line(a.made), by: line(a.by, LIMITS.name), consent: one(a.consent, CONSENT) });
const list = (b, k, make, id) => { if (!Array.isArray(b[k])) throw new Error('That isn\'t a list this can keep.'); if (b[k].length > LIMITS[k]) throw new Error(`There's room for ${LIMITS[k]} here.`); return rows(b[k], LIMITS[k], make, id); };
/** The parts that were sent, as they're saved. Throws the sentence to show when something can't be. */
export function cleanSheet(b) {
  const out = {}; if ('places' in b) { if (!Array.isArray(b.places)) throw new Error('That isn\'t a list this can keep.'); const has = new Set(b.places); out.places = PLACES.filter((p) => has.has(p.id)).map((p) => p.id); }
  if ('ticks' in b) out.ticks = list(b, 'ticks', cleanTick, 'own'); if ('cues' in b) out.cues = list(b, 'cues', cleanCue, 'q'); if ('ai' in b) out.ai = list(b, 'ai', cleanAi, 'a');
  if ('no_ai' in b) out.no_ai = day(b.no_ai); if ('fps' in b) out.fps = FPS.includes(b.fps) ? b.fps : ''; if ('size' in b) out.size = one(b.size, SIZES); if ('shape' in b) out.shape = line(b.shape, 20); if ('audio' in b) out.audio = one(b.audio, AUDIO); return out;
}
export const changesIn = (from, to) => Object.fromEntries(FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]]));
export function mergeSheet(from, mine, theirs) { const m = mergeFields({ fields: FIELDS.filter((k) => k !== 'places'), byId: ['ticks', 'cues', 'ai'] }, from, mine, theirs); const has = (id) => (from.places.includes(id) === mine.places.includes(id) ? theirs.places.includes(id) : mine.places.includes(id)); return { ...m, now: { ...m.now, places: PLACES.map((p) => p.id).filter(has) } }; }
export const blankCue = (more = {}) => ({ id: newId('q'), ...cleanCue({}), ...more }); export const blankAi = (more = {}) => ({ id: newId('a'), ...cleanAi({}), ...more });
export const setIn = (now, part, id, more) => ({ [part]: now[part].map((x) => (x.id === id ? { ...x, ...more } : x)) }); export const dropIn = (now, part, id) => ({ [part]: now[part].filter((x) => x.id !== id) });
/** Says something about one thing on the list, whether or not anybody has before. */
export const setTick = (now, id, more) => ({ ticks: now.ticks.some((t) => t.id === id) ? now.ticks.map((t) => (t.id === id ? { ...t, ...more } : t)) : [...now.ticks, { id, ...cleanTick({ id }), ...more }] });
export const addOwn = (now, stage, name) => { const id = newId('own'); return { id, ticks: [...now.ticks, { id, ...cleanTick({ id, stage, name }) }] }; };
export const flipPlace = (now, id) => ({ places: PLACES.map((p) => p.id).filter((p) => (p === id ? !now.places.includes(p) : now.places.includes(p))) });

// --- offers, which only producers open ------------------------------------------------------------------------------------------------------
export const OFFER = [['talking', 'Talking'], ['offer', 'They made an offer'], ['signed', 'Signed'], ['no', 'Not this one']];
export const KINDS = [['distributor', 'Distributor'], ['agent', 'Sales agent'], ['streamer', 'Streaming service'], ['tv', 'Television'], ['other', 'Someone else']];
export const RIGHTS = [['cinema', 'Cinemas'], ['rent', 'Rent and buy'], ['sub', 'Streaming by subscription'], ['ads', 'Streaming with ads'], ['tv', 'Television'], ['air', 'Planes and hotels'], ['school', 'Schools and libraries'], ['disc', 'Disc'], ['remake', 'Remakes and series']];
export const OWN_EMPTY = { offers: [], quotes: [] }; export const OWN_FIELDS = ['offers', 'quotes']; export const OWN_NAMES = { offers: 'the offers', quotes: 'the insurance quotes' };
const cleanOffer = (o) => ({ who: line(o.who, LIMITS.name), kind: one(o.kind, KINDS) || 'distributor', state: one(o.state, OFFER) || 'talking', person: line(o.person, LIMITS.name), link: line(o.link, LIMITS.link), rights: RIGHTS.map(([k]) => k).filter((k) => Array.isArray(o.rights) && o.rights.includes(k)), where: line(o.where), years: whole(o.years, 99), only: one(o.only, [['yes'], ['no']]),
  advance: whole(o.advance, LIMITS.money), fee: whole(o.fee, 100), costs: whole(o.costs, LIMITS.money), capped: one(o.capped, [['yes'], ['no']]), answer: day(o.answer), asks: rows(Array.isArray(o.asks) ? o.asks : [], LIMITS.asks, (a) => ({ name: line(a.name, LIMITS.line), item: ITEMS.some((i) => i.id === a.item) ? a.item : '', done: Boolean(a.done) }), 'k'), note: words(o.note) });
const cleanQuote = (q) => ({ who: line(q.who, LIMITS.name), cost: whole(q.cost, LIMITS.money), link: line(q.link, LIMITS.link), note: words(q.note, 600), picked: Boolean(q.picked) });
export function cleanOffers(b) { const out = {}; if ('offers' in b) out.offers = list(b, 'offers', cleanOffer, 'o'); if ('quotes' in b) out.quotes = list(b, 'quotes', cleanQuote, 'i'); return out; }
export const offerChanges = (from, to) => Object.fromEntries(OWN_FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]])); export const mergeOffers = (from, mine, theirs) => mergeFields({ fields: OWN_FIELDS, byId: OWN_FIELDS }, from, mine, theirs);
export const OFFERS = { FIELDS: OWN_FIELDS, EMPTY: OWN_EMPTY };
export const blankOffer = (more = {}) => ({ id: newId('o'), ...cleanOffer({}), ...more }); export const blankQuote = (more = {}) => ({ id: newId('i'), ...cleanQuote({}), ...more });
export const live = (offers) => offers.filter((o) => ['offer', 'signed'].includes(o.state));
/** What an offer doesn't say yet, as the questions to send back. */
export function askThem(o) {
  const q = []; if (!o.rights.length) q.push('Which rights do you want, and which stay with us?'); if (!o.where) q.push('Which countries does it cover?'); if (!o.years) q.push('How many years does it last, and what happens at the end?'); if (!o.only) q.push('Is it only you, or can we sell those rights to someone else too?');
  if (!o.fee) q.push('What share do you keep?'); if (!o.capped) q.push('Which costs do you take out before we\'re paid, and what\'s the most they can come to?'); if (o.capped === 'no') q.push('Can we agree on the most your costs can come to?'); if (!o.asks.length) q.push('Can you send the full list of files and papers you need?'); q.push('How often do you report and pay, and can we see the statements?'); if (o.rights.includes('remake')) q.push('Why do you need the remake rights? We\'d like to keep them.'); return q;
}
/** What would reach the filmmaker if the film brought in `gross`. Their share comes off first, then their costs. A guide: contracts differ. */
export function yours(o, gross) { const left = gross - Math.round((gross * o.fee) / 100) - Math.min(o.costs, gross); return Math.max(o.advance, left, 0); }
/** The lines of a list somebody pasted, each matched to something on the checklist when it plainly is one. */
const MATCH = [[/textless/i, 'textless'], [/dcp|digital cinema/i, 'dcp'], [/m\s*&\s*e\b|music (and|&) effects|stems?\b|d\s*[,/]?\s*m\s*[,/&]?\s*e\b/i, 'stems'], [/caption|subtitle|sdh|\bscc\b|\bsrt\b/i, 'captions'], [/cue sheet/i, 'cues'], [/dialog(ue)? (list|continuity)|transcript|\bccsl\b/i, 'dialogue'], [/chain of title|copyright|title (search|report)/i, 'title'], [/e\s*&\s*o\b|errors (and|&) omissions/i, 'insurance'], [/trailer/i, 'trailer'], [/poster|key ?art|artwork/i, 'posters'], [/stills?\b|photos?\b|photograph/i, 'stills'], [/synopsis|logline|credits|billing/i, 'words'], [/5\.1|stereo|audio mix|sound mix/i, 'mixes'], [/screener/i, 'screener'], [/prores|master/i, 'master']];
export const readList = (t) => String(t ?? '').split(/\n+/).map((l) => line(l.replace(/^\s*(?:[-*•▪◦]|\d{1,3}[.)]|[a-z][.)])\s*/i, ''))).filter((l) => l.length > 1).slice(0, LIMITS.asks).map((name) => ({ id: newId('k'), name, item: MATCH.find(([re]) => re.test(name))?.[1] ?? '', done: false }));

// --- what the rest of the app already knows ---------------------------------------------------------------------------------------------------
/** What each part of the app that's switched on says about this film, cut down to what the checklist reads. A part left out is off. */
export function foundFrom({ status, marketing, cot, post, music = [], sound = false, setup, run, offers, files }) {
  const items = cot?.items ?? []; const rel = items.filter((i) => ['location', 'appearance', 'artwork'].includes(i.category) && i.status !== 'not_needed'); const eo = items.find((i) => i.category === 'insurance' && /\be\s*(&|and)\s*o\b|errors|omission/i.test(i.title)); const sum = cot?.summary; const has = (k) => String(said(marketing.kit, marketing.from, k) ?? '').trim();
  return { files, phase: status, locked: Boolean(post && lockOf(post, 'final')), setup: setup ? { fps: String(setup.fps ?? ''), size: String(setup.size ?? '') } : null, festivals: run ? run.list.length : null, aspect: run?.aspect ?? '', offer: Boolean(offers && live(offers).length), songs: sound && post ? songsOf(post, { songs: music }).map((m) => ({ id: m.id, title: m.title, from: m.from, clear: m.clear })) : null,
    kit: marketing ? { trailer: has('trailer'), posters: posters(marketing.kit).length, stills: stills(marketing.kit).filter((p) => !p.off).length, words: [!has('logline') && 'the logline', !has('short') && 'the short synopsis', !creditsOf(marketing.kit, marketing.people).length && 'the credits'].filter(Boolean) } : null,
    cot: cot ? { started: items.length > 0 || sum.clear > 0, ready: sum.readyForDelivery, open: sum.notSigned + sum.gaps + sum.openItems, releases: rel.length, releasesOpen: rel.filter((i) => i.state !== 'clear').length, eo: eo ? { status: eo.status, expired: Boolean(eo.expired) } : null } : null };
}
export const settingsOf = (now, found) => { const of = (k, from) => ({ value: now[k] || from || '', from: !now[k] && from ? true : false }); const size = SIZES.some(([k]) => k === found?.setup?.size) ? found.setup.size : ''; return { fps: of('fps', FPS.includes(String(found?.setup?.fps ?? '')) ? String(found.setup.fps) : ''), size: of('size', size), shape: of('shape', found?.aspect), audio: of('audio', '') }; };
export const cueRows = (now, found) => [...(found?.songs ?? []).map((s) => { const q = now.cues.find((c) => c.song === s.id); return { ...blankCue({ id: `song-${s.id}`, song: s.id }), ...q, title: q?.title || s.title, writer: q?.writer || s.from, clear: s.clear, kept: Boolean(q) }; }), ...now.cues.filter((q) => !(found?.songs ?? []).some((s) => s.id === q.song)).map((q) => ({ ...q, clear: null, kept: true }))].sort((a, b) => (a.at ?? 1e9) - (b.at ?? 1e9));
export const cueGaps = (q) => [!q.title && 'title', !q.writer && 'writer', q.at === null && 'where it starts', !q.secs && 'how long it plays', !q.use && 'how it\'s used'].filter(Boolean);
/** Changes one piece of music. One that so far only lives in Sound gets its own line the first time. */
export const setCue = (now, row, more) => (now.cues.some((q) => q.id === row.id) ? setIn(now, 'cues', row.id, more) : { cues: [...now.cues, { ...cleanCue({ song: row.song }), id: row.id, ...more }] });
const plenty = (n, a, b = `${a}s`) => `${n} ${n === 1 ? a : b}`;
/** What the app can see for itself about one thing: { done, say } or null. */
export function seen(id, now, found) {
  const { kit, cot, songs, festivals } = found ?? {}; const yes = (done, say) => ({ done: Boolean(done), say });
  if (id === 'goal') return now.places.length ? yes(true, now.places.map((p) => placeBy(p).name).join(', ')) : null; if (id === 'settings') { const s = settingsOf(now, found); const n = Object.values(s).filter((x) => x.value).length; return n ? yes(n === 4, n === 4 ? [s.fps.value && `${s.fps.value} fps`, SIZES.find(([k]) => k === s.size.value)?.[1].split(',')[0], s.shape.value].filter(Boolean).join(', ') : `${4 - n} left to pick`) : null; }
  if (id === 'aims') return festivals ? yes(festivals >= 5, `${plenty(festivals, 'festival')} on the list`) : null; if (id === 'ailog') return now.ai.length ? yes(!now.ai.some((a) => a.consent === 'ask'), now.ai.some((a) => a.consent === 'ask') ? 'Somebody still has to say yes' : `${plenty(now.ai.length, 'thing')} on it`) : now.no_ai ? yes(true, 'Nothing made with AI') : null;
  if (id === 'cues') { const l = cueRows(now, { songs }); if (!l.length) return null; const gaps = l.filter((q) => cueGaps(q).length).length; const open = l.filter((q) => q.clear === false).length; return yes(!gaps && !open, open ? `No permission yet for ${plenty(open, 'piece')}` : gaps ? `${plenty(gaps, 'piece')} not filled in` : `${plenty(l.length, 'piece')}, all filled in`); }
  if (found?.files) { if (id === 'master' && found.files.master) return yes(true, 'In Send it out'); if (id === 'screener' && found.files.small) return yes(true, 'In Send it out'); if (id === 'trailer' && found.files.trailer) return yes(true, 'In Send it out'); }
  if (cot) { if (id === 'rights') return cot.started ? yes(true, 'It\'s started') : null; if (id === 'releases') return cot.releases ? yes(!cot.releasesOpen, cot.releasesOpen ? `${cot.releasesOpen} of ${cot.releases} still open` : `${plenty(cot.releases, 'release')}, all in`) : null; if (id === 'title') return yes(cot.ready, cot.ready ? 'All of it is in' : cot.open ? `${plenty(cot.open, 'thing')} still open` : 'Not started'); if (id === 'insurance' && cot.eo) return yes(['received', 'signed'].includes(cot.eo.status) && !cot.eo.expired, cot.eo.expired ? 'It ran out' : { received: 'In your Chain of Title', signed: 'In your Chain of Title', requested: 'Asked for' }[cot.eo.status] ?? 'On the list, not here yet'); }
  if (kit) { if (id === 'daily' || id === 'stills') return kit.stills ? yes(kit.stills >= 5, `${plenty(kit.stills, 'picture')} in the marketing kit`) : null; if (id === 'trailer') return kit.trailer ? yes(true, 'In the marketing kit') : null; if (id === 'posters') return kit.posters ? yes(false, 'There\'s a poster in the kit. Make the other shapes from it.') : null; if (id === 'words') return kit.words.length ? yes(false, `Still missing: ${kit.words.join(', ')}`) : yes(true, 'In the marketing kit'); }
  return null;
}
/** One thing on the list as it stands. What a person says about it wins over what the app can see. */
export function itemOf(item, now, found) { const t = now.ticks.find((x) => x.id === item.id); const s = seen(item.id, now, found); const state = t?.state || (s?.done ? 'done' : s ? 'going' : ''); return { ...cleanTick({ id: item.id }), ...item, ...(t && { who: t.who, by: t.by, where: t.where, link: t.link, note: t.note }), own: !ITEMS.includes(item), said: t?.state ?? '', seen: s, state }; }
const wanted = (i, now) => { if (i.only) return !now.places.length || i.only.some((p) => now.places.includes(p)); return i.any || !now.places.length || now.places.some((p) => placeBy(p).needs.includes(i.id)) || i.deal; };
/** Every step with its things in order. The ones no chosen place asks for come apart, in `spare`. */
export function stagesOf(now, found) {
  const own = now.ticks.filter((t) => !ITEMS.some((i) => i.id === t.id)).map((t) => ({ id: t.id, stage: t.stage, name: t.name, say: '' }));
  return STAGES.map(([id, name]) => { const all = [...ITEMS, ...own].filter((i) => i.stage === id); const on = (i) => own.includes(i) || wanted(i, now); const items = all.filter(on).map((i) => itemOf(i, now, found)); const counts = items.filter((i) => i.state !== 'skip'); return { id, name, items, spare: all.filter((i) => !on(i)).map((i) => itemOf(i, now, found)), done: counts.filter((i) => i.state === 'done').length, of: counts.length }; });
}
const PHASE = { Development: 'before', 'Pre-production': 'before', Production: 'shoot', Post: 'edit', Delivery: 'final' };
/** The step the film is in now, from the project's own phase, and the last one once somebody has made an offer. */
export const stageNow = (found) => (found?.offer ? 'offer' : found?.locked ? 'final' : PHASE[found?.phase] ?? 'before');
/** What one place still needs. */
export function placeNow(id, now, found) { const p = placeBy(id); const items = p.needs.map((k) => itemOf(ITEMS.find((i) => i.id === k), now, found)).filter((i) => i.state !== 'skip'); return { ...p, items, done: items.filter((i) => i.state === 'done').length, of: items.length, ready: items.every((i) => i.state === 'done') }; }
/** Worth knowing before anything goes out: [words, tone]. */
export function headsUp(now, found) {
  const out = []; const has = (id) => now.places.includes(id); const s = settingsOf(now, found); if (now.places.some((p) => placeBy(p).early) && has('festivals')) out.push(['Put the film online for everyone after the festivals, not before. Some turn down a film people can already watch.', 'warn']);
  if (now.fps && found?.setup?.fps && String(found.setup.fps) !== now.fps) out.push([`This says ${now.fps} frames a second, and Footage says ${found.setup.fps}. Pick one.`, 'bad']); if (s.fps.value === '23.976' && (has('festivals') || has('cinema'))) out.push(['Cinemas run at 24. Your film can stay at 23.976, and only the cinema file is changed to 24.', '']); if (now.ai.some((a) => a.consent === 'ask')) out.push(['Somebody\'s face or voice was made with AI, and they haven\'t said yes yet.', 'bad']); return out;
}
/** Everything with a day on it, for the dates board. */
export const daysOf = (now, offers = []) => [...now.ticks.filter((t) => t.by && t.state !== 'skip').map((t) => ({ key: t.id, what: 'item', name: t.name || ITEMS.find((i) => i.id === t.id)?.name || 'Something to deliver', on: t.by, done: t.state === 'done' })), ...offers.filter((o) => o.answer && ['talking', 'offer'].includes(o.state)).map((o) => ({ key: o.id, what: 'offer', name: o.who, on: o.answer, done: false }))];

// --- captions and the dialogue list ----------------------------------------------------------------------------------------------------------
const stamp = (t) => { const m = /^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/.exec(t.trim()); return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, '0')) / 1000 : null; };
/** An SRT file as lines: [{ from, to, who, text }], and what a viewer would trip over. */
export function readSrt(text) {
  const out = []; for (const block of String(text ?? '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)) { const l = block.split('\n').filter((x) => x.trim()); const i = l.findIndex((x) => x.includes('-->')); if (i < 0) continue; const [a, b] = l[i].split('-->').map((x) => stamp(x.trim().split(/\s+/)[0] ?? '')); if (a === null || b === null) continue; const raw = l.slice(i + 1).map((x) => x.replace(/<[^>]*>|\{\\[^}]*\}/g, '').trim()).filter(Boolean); if (raw.length) out.push({ from: a, to: b, raw }); }
  if (!out.length) return null; out.sort((a, b) => a.from - b.from); const lines = []; let who = '';
  for (const c of out) { for (const r of joined(c.raw)) { const m = /^(?:-\s*)?([A-Z][A-Z0-9 .'’-]{0,28}):\s*(.+)$/.exec(r); if (m) who = m[1].trim(); lines.push({ from: c.from, to: c.to, who: m ? who : '', text: (m ? m[2] : r).replace(/^-\s*/, '') }); } }
  const long = out.filter((c) => c.raw.some((x) => x.length > 42)).length; const fast = out.filter((c) => c.raw.join(' ').length / Math.max(0.1, c.to - c.from) > 20).length; const over = out.filter((c, i) => i && c.from < out[i - 1].to - 0.001).length; const tall = out.filter((c) => c.raw.length > 2).length; const back = out.filter((c) => c.to <= c.from).length;
  const say = (n, a, b) => n && `${plenty(n, 'caption')} ${n === 1 ? a : b}`; return { lines, n: out.length, ends: Math.max(...out.map((c) => c.to)), notes: [say(over, 'starts before the last one ends.', 'start before the last one ends.'), say(back, 'ends before it starts.', 'end before they start.'), say(fast, 'goes by too fast to read.', 'go by too fast to read.'), say(long, 'has a line over 42 letters.', 'have a line over 42 letters.'), say(tall, 'is more than two lines tall.', 'are more than two lines tall.')].filter(Boolean) };
}
/** Two people in one caption start with a dash. Anything else is one sentence broken over lines. */
const joined = (raw) => (raw.length > 1 && raw.every((x) => /^-/.test(x)) ? raw : raw.some((x, i) => i && /^[A-Z][A-Z0-9 .'’-]{0,28}:\s/.test(x)) ? raw : [raw.join(' ')]);
/** 01:02:03:12, the way a delivery list wants it. */
export function codeOf(s, fps) { const rate = Math.round(Number(fps) || 24); const f = Math.round(s * rate); const p = (n) => String(n).padStart(2, '0'); return `${p(Math.floor(f / rate / 3600))}:${p(Math.floor(f / rate / 60) % 60)}:${p(Math.floor(f / rate) % 60)}:${p(f % rate)}`; }

// --- files ------------------------------------------------------------------------------------------------------------------------------------
const cell = (v) => { const t = String(v ?? ''); const safe = /^[=+\-@\t]/.test(t) ? `'${t}` : t; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; }; const sheet = (l) => `\ufeff${l.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
export const cueSheet = (rowsIn) => sheet([['Number', 'Title', 'Writer', 'Publisher', 'Starts', 'Length', 'How it\'s used'], ...rowsIn.map((q, i) => [i + 1, q.title, q.writer, q.publisher, clockOf(q.at), clockOf(q.secs), USES.find(([k]) => k === q.use && k)?.[1] ?? ''])]);
export const dialogueSheet = (lines, fps) => sheet([['Number', 'In', 'Out', 'Who', 'Line'], ...lines.map((l, i) => [i + 1, codeOf(l.from, fps), codeOf(l.to, fps), l.who, l.text])]);
export const aiSheet = (l) => sheet([['Shot or scene', 'Tool', 'What it made', 'Who said yes to it', 'Real people in it'], ...l.map((a) => [a.what, a.tool, a.made, a.by, CONSENT.find(([k]) => k === a.consent)[1]])]);
export { clockOf, linkOf, secsFrom };
