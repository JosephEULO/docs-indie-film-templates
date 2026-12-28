// Uploading the finished film and sending it out (module 'send_out'), shared by the server, the app and the preview. The film is finished in
// DaVinci and uploaded here once. YouTube and Vimeo take it from here, on the person's own account. Everywhere else has no way in for an app,
// so the app checks the file, gets the words ready and keeps track, and the filmmaker presses send. Nothing goes out without somebody's press.
import { linkOf } from './casting.js';
import { placeBy, PLACES } from './distribution.js';
import { isOver, nameOf } from './festivals.js';
import { creditsOf, said } from './marketing.js';
import { mergeFields, same } from './storyPlan.js';

export const MB = 1024 * 1024; export const PART = 32 * MB;   // YouTube wants steps of 256 KB, and a request here can be 100 MB at most
export const LIMITS = { sends: 40, files: 12, name: 200, title: 100, about: 5000, line: 200, link: 500, note: 2000, gb: 15 };
const line = (v, max = LIMITS.line) => String(v ?? '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); const words = (v, max = LIMITS.note) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').slice(0, max);
const one = (v, l) => (l.some(([k]) => k === v) ? v : ''); const day = (v) => { const t = String(v ?? ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return ''; const d = new Date(`${t}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t ? t : ''; };

// --- the files ----------------------------------------------------------------------------------------------------------------------------
export const KINDS = [['film', 'The finished film'], ['trailer', 'The trailer'], ['other', 'Something else']];
const TYPES = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', mxf: 'application/mxf', avi: 'video/x-msvideo' }; const endOf = (name) => /\.([a-z0-9]{2,4})$/i.exec(String(name ?? ''))?.[1].toLowerCase() ?? '';
export const typeOf = (name) => TYPES[endOf(name)] ?? ''; export const ENDS = Object.keys(TYPES).map((e) => `.${e}`).join(',');
const num = (v, max) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0; };
export const cleanFacts = (f) => ({ secs: Math.round(num(f?.secs, 86400) * 10) / 10, fps: Math.round(num(f?.fps, 240) * 1000) / 1000, w: Math.round(num(f?.w, 20000)), h: Math.round(num(f?.h, 20000)), codec: line(f?.codec, 8), audio: Number(f?.audio) === -1 ? -1 : Math.round(num(f?.audio, 64)), hz: Math.round(num(f?.hz, 400000)) });
/** A file as it's first told about. Throws the sentence to show when it can't be kept. */
export function cleanFile(b) {
  const name = line(b?.name, LIMITS.name); if (!name) throw new Error('That file has no name.'); if (!typeOf(name)) throw new Error('That isn\'t a film file. Pick an MP4 or a MOV.'); const size = Math.round(num(b?.size, 1e15)); if (!size) throw new Error('That file is empty.');
  return { name, size, kind: one(b.kind, KINDS) || 'film', facts: cleanFacts(b.facts), print: String(b.print ?? '').replace(/[^0-9a-f]/gi, '').slice(0, 32), place: line(b.place), link: linkOf(b.link) ? line(b.link, LIMITS.link) : '' };
}
export const partsOf = (size) => Math.max(1, Math.ceil(size / PART)); export const partSize = (size, n) => Math.min(PART, size - (n - 1) * PART);
const CODEC = { avc1: 'h264', avc3: 'h264', hvc1: 'h265', hev1: 'h265', apch: 'hq', apcn: '422', apcs: 'lt', apco: 'proxy', ap4h: '4444', ap4x: '4444', AVdn: 'dnx', AVdh: 'dnx', av01: 'av1', vp09: 'vp9' };
export const CODECS = { h264: 'H.264', h265: 'H.265', hq: 'ProRes 422 HQ', 422: 'ProRes 422', lt: 'ProRes 422 LT', proxy: 'ProRes 422 Proxy', 4444: 'ProRes 4444', dnx: 'DNxHD', av1: 'AV1', vp9: 'VP9' };
export const codecOf = (file) => CODEC[file?.facts?.codec] ?? ''; export const codecWord = (file) => CODECS[codecOf(file)] || file?.facts?.codec || '';
export const pictureWord = (f) => (f.w && f.h ? `${f.w} x ${f.h}` : ''); export const soundWord = (f) => (f.audio === -1 ? '' : !f.audio ? 'No sound' : f.audio === 1 ? 'Mono' : f.audio === 2 ? 'Stereo' : f.audio === 6 ? '5.1' : `${f.audio} channels`);
export const isMaster = (f) => f.kind === 'film' && ['hq', '422', '4444', 'dnx'].includes(codecOf(f)); export const isSmall = (f) => f.kind === 'film' && ['h264', 'h265'].includes(codecOf(f));

/** What Distribution ticks off from the files here. */
export const haveOf = (files) => ({ master: files.some(isMaster), small: files.some(isSmall), trailer: files.some((f) => f.kind === 'trailer') });

// --- the places ---------------------------------------------------------------------------------------------------------------------------
/** The ones an app is let into. The rest are done on their own pages. */
export const SERVICES = { youtube: { id: 'youtube', name: 'YouTube', login: 'Google', channel: 'channel' }, vimeo: { id: 'vimeo', name: 'Vimeo', login: 'Vimeo', channel: 'account' } };
export const CHANNELS = PLACES.filter((p) => p.id !== 'festivals'); export const channelBy = (id) => CHANNELS.find((p) => p.id === id);
const HQ = [['hq', '4444'], 'ProRes 422 HQ']; const TAKES = { youtube: [['h264', 'h265', 'hq', '422', 'dnx'], 'H.264 in an MP4'], vimeo: [['h264', 'h265', 'hq', '422'], 'H.264'], filmhub: [['hq', '422', 'dnx'], 'ProRes 422 or 422 HQ'], apple: HQ, amazon: HQ, tubi: [['hq', '422', '4444'], 'ProRes'], netflix: HQ, tv: HQ, distributor: HQ };
/** What this place would say about this file: [words, tone], the worst first. Nothing here stops anyone. */
export function fits(id, file, { fps = '' } = {}) {
  const out = []; const f = file.facts; const want = TAKES[id]; const has = codecOf(file); if (!want) return out;
  if (f.audio === 0) out.push(['There\'s no sound in this file.', 'bad']);
  if (has && !want[0].includes(has)) out.push([`It asks for ${want[1]}, and this is ${CODECS[has]}.`, 'bad']); else if (!has) out.push([`The app can't tell how this file was made. It should be ${want[1]}.`, 'warn']);
  if (f.w && Math.max(f.w, f.h) < 1920) out.push([`The picture is ${pictureWord(f)}. Most places want 1920 x 1080 or more.`, id === 'youtube' || id === 'vimeo' ? 'warn' : 'bad']);
  if (f.fps && fps && Math.abs(f.fps - Number(fps)) > 0.01) out.push([`This runs at ${f.fps} frames a second, and the film was shot at ${fps}.`, 'warn']);
  if (f.hz && f.hz !== 48000) out.push([`The sound is ${f.hz / 1000} kHz. Video wants 48.`, 'warn']); if (f.audio === 1) out.push(['The sound is on one channel only. Check that it plays in both ears.', 'warn']);
  return out;
}
/** The file to use for a place: one that fits, then the one kept here, then any copy of the film. */
export function fileFor(id, files, o) { const l = files.filter((f) => f.kind === 'film'); const bad = (f) => fits(id, f, o).filter(([, t]) => t === 'bad').length; const own = id in SERVICES ? l.filter((f) => f.state === 'here') : l; return [...(own.length ? own : l)].sort((a, b) => bad(a) - bad(b) || (b.state === 'here') - (a.state === 'here') || (b.addedAt ?? '').localeCompare(a.addedAt ?? ''))[0] ?? null; }

// --- what's been sent ------------------------------------------------------------------------------------------------------------------------
export const STATES = [['', 'Not sent yet'], ['sent', 'Sent, waiting to hear'], ['up', 'People can watch it'], ['no', 'Not going there']];
export const SEEN = [['private', 'Only me'], ['link', 'Anyone with the link'], ['day', 'Everyone, on a day I pick'], ['all', 'Everyone, right away']]; export const seenFor = (id) => SEEN.filter(([k]) => k !== 'day' || id === 'youtube');
export const EMPTY = { sends: [] }; export const FIELDS = ['sends']; export const NAMES = { sends: 'where it\'s going' };
const cleanSend = (s) => ({ state: one(s.state, STATES), on: day(s.on), link: line(s.link, LIMITS.link), who: line(s.who), note: words(s.note), title: line(s.title, LIMITS.title), about: words(s.about, LIMITS.about), seen: one(s.seen, SEEN), kids: one(s.kids, [['yes'], ['no']]), ai: one(s.ai, [['yes'], ['no']]) });
export function cleanSends(b) {
  const out = {}; if (!('sends' in b)) return out; if (!Array.isArray(b.sends)) throw new Error('That isn\'t a list this can keep.'); const had = new Set(); out.sends = [];
  for (const s of b.sends.slice(0, LIMITS.sends)) if (s && typeof s === 'object' && channelBy(s.id) && !had.has(s.id)) { had.add(s.id); out.sends.push({ id: s.id, ...cleanSend(s) }); } return out;
}
export const changesIn = (from, to) => (same(from.sends, to.sends) ? {} : { sends: to.sends }); export const mergeSends = (from, mine, theirs) => mergeFields({ fields: FIELDS, byId: FIELDS }, from, mine, theirs);
export const sendOf = (now, id) => ({ id, ...cleanSend({}), ...now.sends.find((s) => s.id === id) }); export const setSend = (now, id, more) => ({ sends: now.sends.some((s) => s.id === id) ? now.sends.map((s) => (s.id === id ? { ...s, ...more } : s)) : [...now.sends, { id, ...cleanSend({}), ...more }] });
export const jobFor = (jobs, id) => jobs.filter((j) => j.service === id).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0] ?? null; export const pct = (j) => (j.size ? Math.min(100, Math.floor((j.sent / j.size) * 100)) : 0);
/** Where one place stands: what to say, the tone, and how far along it is. A film on its way comes first. */
export function standing(now, jobs, id) {
  const s = sendOf(now, id); const j = jobFor(jobs, id); if (j?.state === 'going') return { s, j, tag: [`On its way, ${pct(j)}%`, 'warn'], going: true }; if (s.state) return { s, j, tag: [STATES.find(([k]) => k === s.state)[1], { sent: 'warn', up: 'ok', no: '' }[s.state]] };
  if (j?.state === 'done') return { s, j, tag: [{ private: 'There, and only you can see it', link: 'There, for anyone with the link', day: 'There, and opens on its day' }[j.seen] ?? 'People can watch it', 'ok'] }; if (j?.state === 'stuck') return { s, j, tag: ['It didn\'t get there', 'bad'] }; return { s, j, tag: s.on ? null : ['Not sent yet', ''] };
}
/** The places in the order that helps: the ones picked in Distribution or already spoken about, then the two this app can send to, then the rest. */
export function placesOf(now, jobs, picked) { const on = (p) => p.id in SERVICES || picked.includes(p.id) || now.sends.some((s) => s.id === p.id && (s.state || s.on || s.link || s.note || s.who)) || Boolean(jobFor(jobs, p.id)); return { mine: CHANNELS.filter(on), more: CHANNELS.filter((p) => !on(p)) }; }

// --- the words, ready to paste ------------------------------------------------------------------------------------------------------------------
const plain = (v) => String(v ?? '').replace(/[<>]/g, '');
/** The title and the words under the film, from the marketing kit until somebody writes their own. */
export function wordsFor(s, { film, kit, from, people, site = '' }) {
  const names = kit ? creditsOf(kit, people ?? []).filter((c) => c.name).slice(0, 40) : []; const get = (k) => (kit ? String(said(kit, from, k) ?? '').trim() : '');
  const auto = [get('short') || get('logline'), names.length ? names.map((c) => `${c.role}: ${c.name}`).join('\n') : '', site, 'Made with the indie film collective.'].filter(Boolean).join('\n\n');
  return { title: plain(s.title || film.title).slice(0, LIMITS.title), about: plain(s.about || auto).slice(0, LIMITS.about), own: Boolean(s.title || s.about) };
}
/** Worth knowing before a film is put where anyone can watch it. `ahead` are the festivals it hasn't played yet. */
export function beforePublic(ahead) { if (!ahead?.length) return ''; const strict = ahead.filter((f) => f.offline); return strict.length ? `${strict[0].name}${strict.length > 1 ? ` and ${strict.length - 1} more` : ''} won't take a film that's already online, and you haven't played there yet.` : `${ahead.length === 1 ? `${ahead[0].name} is` : `${ahead.length} festivals are`} still ahead. Some turn down a film that anyone can already watch.`; }
export const aheadOf = (run, today) => (run?.list ?? []).filter((f) => ['', 'sent', 'in'].includes(f.state) && !isOver(f, today)).map((f) => ({ name: nameOf(f), offline: Boolean(f.offline) }));
/** Why a film can't go to YouTube or Vimeo from here yet, in one sentence, or nothing when it can. */
export function holds({ id, s, file, channel, ready, isProducer }) {
  const v = SERVICES[id]; if (!isProducer) return 'A producer sends the film out.'; if (!ready) return `Sending to ${v.name} isn't set up in this app yet.`; if (!channel) return `Connect your ${v.name} first.`; if (channel.trouble) return `${v.name} stopped letting the app in. Connect it again.`; if (!file || file.state !== 'here') return 'Upload the finished film first.';
  if (!s.seen) return 'Say who can see it.'; if (s.seen === 'day' && !s.on) return 'Pick the day it opens.'; if (id === 'youtube' && !s.kids) return 'Say whether it\'s made for children. YouTube asks every time.'; return '';
}
/** Days for the dates board: when a film is meant to go somewhere and hasn't. */
export const daysOf = (now, jobs = []) => now.sends.filter((s) => s.on && s.state !== 'no').map((s) => ({ key: s.id, name: placeBy(s.id).name, on: s.on, done: Boolean(s.state) || jobFor(jobs, s.id)?.state === 'done' }));
