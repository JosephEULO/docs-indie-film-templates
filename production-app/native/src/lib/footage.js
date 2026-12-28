// The footage list as it's worked on (module 'footage'): cards and clips are changed here first and sent a moment later, a few hundred at a
// time, so reading a full card is never one big save. The rules are in web/src/lib/footage.js.
import * as F from '../../../web/src/lib/footage.js';
import { cardName, cameraOf } from './clipFile.js';
import { day } from './schedule.js';

const newest = (had, more) => { const out = new Map(had.map((x) => [x.id, x])); for (const x of more) { const was = out.get(x.id); if (!was || x.changedAt >= was.changedAt) out.set(x.id, x); } return [...out.values()]; };
/** `api` is { get, put }, handed in so it can be tested without a server. */
export function makeFootage(projectId, { get, put, wait = 700, set = setTimeout, clear = clearTimeout, clock = () => new Date() }) {
  const at = `/api/projects/${projectId}/footage`; let s = { all: null, loading: true, error: null, saving: false, saveError: null, dirty: false, ui: {} }; const ears = new Set(); const tell = (p) => { s = { ...s, ...p }; ears.forEach((f) => f()); }; const due = { cards: new Map(), clips: new Map(), setup: null }; let timer = null; let going = null; const waiting = () => due.cards.size + due.clips.size > 0 || Boolean(due.setup);
  const later = () => { clear(timer); timer = set(send, wait); }; const stamp = () => clock().toISOString();
  async function send() {
    clear(timer); if (going) { await going; return waiting() && !s.saveError ? send() : undefined; } if (!waiting()) return undefined; tell({ saving: true, saveError: null });
    going = (async () => {
      try {
        while (waiting()) {
          const cards = [...due.cards.values()].slice(0, 100); const clips = [...due.clips.values()].slice(0, F.LIMITS.batch); const { setup } = due; await put(at, { cards, clips, ...(setup && { setup }), quiet: true });
          for (const x of cards) if (due.cards.get(x.id) === x) due.cards.delete(x.id); for (const x of clips) if (due.clips.get(x.id) === x) due.clips.delete(x.id); if (due.setup === setup) due.setup = null;
        }
      } catch (e) { tell({ saveError: e }); }
    })(); await going; going = null; tell({ saving: false, dirty: waiting() }); return undefined;
  }
  const change = ({ cards = [], clips = [], setup }) => {
    const now = stamp(); const c = cards.map((x) => F.cleanCard({ ...x, changedAt: now })).filter(Boolean); const k = clips.map((x) => F.cleanClip({ ...x, changedAt: now })).filter(Boolean); c.forEach((x) => due.cards.set(x.id, x)); k.forEach((x) => due.clips.set(x.id, x)); if (setup) due.setup = F.cleanSetup(setup);
    tell({ all: { ...s.all, cards: newest(s.all.cards, c), clips: newest(s.all.clips, k), ...(setup && { setup: due.setup }) }, dirty: true }); later();
  };
  const steps = [];
  const api = {
    get: () => s, on: (f) => { ears.add(f); return () => ears.delete(f); }, look: (ui) => tell({ ui: { ...s.ui, ...ui } }), send, change,
    async load() { tell({ loading: true, error: null }); try { const all = await get(at); tell({ loading: false, all: { ...all, cards: newest(all.cards, [...due.cards.values()]), clips: newest(all.clips, [...due.clips.values()]), ...(due.setup && { setup: due.setup }) } }); } catch (error) { tell({ loading: false, error }); } },
    clip: (id, more, say) => api.act({ clips: s.all.clips.filter((x) => x.id === id).map((x) => ({ ...x, ...more })) }, say), card: (id, more, say) => api.act({ cards: s.all.cards.filter((x) => x.id === id).map((x) => ({ ...x, ...more })) }, say),
    /** One step that can be taken back. `say` names it; typing doesn't need one. */
    act(p, say) { if (say) { const of = (list, k) => (list ?? []).map((x) => s.all[k].find((y) => y.id === x.id)).filter(Boolean); steps.push({ say, was: { cards: of(p.cards, 'cards'), clips: of(p.clips, 'clips') }, made: [...(p.cards ?? []).filter((x) => !s.all.cards.some((y) => y.id === x.id))] }); if (steps.length > 40) steps.shift(); } change(p); tell({ ui: { ...s.ui, undo: steps.at(-1)?.say ?? '' } }); },
    undo() { const st = steps.pop(); if (st) change({ cards: [...st.was.cards, ...st.made.map((x) => ({ ...x, gone: true }))], clips: st.was.clips }); tell({ ui: { ...s.ui, undo: steps.at(-1)?.say ?? '' } }); },
  };
  return api;
}

const many = (n, one, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`; export const plural = many;
/** What the screen works from: everything the server sent, with days and locked places put to their scenes. */
export function sheetOf(all) {
  const key = (v) => String(v ?? '').trim().toUpperCase(); const spot = new Map((all.spots ?? []).map((s) => [key(s.place.replace(/^place\|/, '')), s.name])); const places = Object.fromEntries((all.scenes ?? []).map((s) => [s.number, spot.get(key(s.location).split(/\s+[-–—]\s+|\s*[/,]\s*/)[0]) ?? '']).filter(([, v]) => v)); const setup = all.setup ?? { ...F.SETUP, fps: F.usualRate(all.clips) };
  const whole = { ...all, places, setup }; const first = F.assemblyOf(whole); const days = new Map((all.days ?? []).map((d) => [d.id, d])); const named = (c) => ({ ...c, dayOf: dayWord(days.get(c.t?.day), c.cardOf.on) }); return { ...whole, first: { ...first, list: first.list.map(named), cut: first.cut.map(named) }, worth: F.worthALook(whole, setup) };
}
export const dayWord = (d, on) => (d ? `Day ${d.day}${d.date ? `, ${day(d.date)}` : ''}` : on ? day(on) : '');
/** A card made from the files somebody picked, before any of them is read. A folder that's been read before is the same card. */
export function cardFor(all, picked, today) {
  const folder = picked[0].folder; const name = cardName(folder, picked.map((p) => p.file.name)); const kinds = [...new Set(picked.map((p) => F.kindOf(p.file.name)))]; const had = all.cards.find((c) => !c.gone && c.folder === folder && c.name === name); if (had) return { card: had, again: true };
  const beside = all.cards.find((c) => !c.gone && c.root && c.folder && c.root.replace(/[\\/]+$/, '').endsWith(c.folder)); const root = beside && folder ? beside.root.replace(/[\\/]+$/, '').slice(0, -beside.folder.length) + folder : ''; const d = picked[0].file.lastModified ? new Date(picked[0].file.lastModified) : null; const on = d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : today;
  return { card: { id: F.newId('card-'), name, cam: cameraOf(name, kinds), on, root, folder, drives: [], note: '' }, again: false };
}
/** Which of the picked files this card doesn't have yet. */
export const newOnes = (all, card, picked) => { const had = new Set(all.clips.filter((c) => c.card === card.id && !c.gone).map((c) => c.path)); return picked.filter((p) => !had.has(p.path)); };
export const sizeWord = (n) => { const u = ['KB', 'MB', 'GB', 'TB']; let v = n / 1000; let i = 0; while (v >= 1000 && i < 3) { v /= 1000; i += 1; } return `${v >= 100 || i === 0 ? Math.round(v) : Math.round(v * 10) / 10} ${u[i]}`; };
export const lengthWord = (s) => { const n = Math.round(s); const h = Math.floor(n / 3600); const m = Math.floor((n % 3600) / 60); return h ? `${many(h, 'hour')}${m ? ` ${many(m, 'minute')}` : ''}` : m ? `${many(m, 'minute')}${m < 10 && n % 60 ? ` ${many(n % 60, 'second')}` : ''}` : many(n, 'second'); };
/** Where a card's copies stand, in a few words. */
export function copyWord(card) { const c = F.copiesOf(card); if (c.bad) return ['A copy isn\'t right', 'bad']; if (!c.copies) return ['No copies yet', 'bad']; if (c.safe) return [`${many(c.checked, 'checked copy', 'checked copies')}`, 'ok']; return [`${many(c.copies, 'copy', 'copies')}, ${c.checked ? `${c.checked} checked` : 'not checked'}`, 'warn']; }
export const HOW = { code: 'Read from the slate', name: 'From the file\'s own name', clock: 'Matched by the time', hand: 'Set by hand' };
/** "A1 of 4 checked": how a check went, for the drive it was on. */
export function checkWord(d) { const k = d.check; if (!k) return ['Not checked yet', 'warn']; return F.goodCopy(d) ? [`All ${k.same} ${k.same === 1 ? 'file matches' : 'files match'}`, 'ok'] : [[k.missing && `${many(k.missing, 'file')} missing`, k.wrong && `${many(k.wrong, 'file')} not the same`].filter(Boolean).join(', ') || 'Nothing to check', 'bad']; }
export const TABS = [['cards', 'Cards'], ['clips', 'Clips'], ['first', 'First cut'], ['davinci', 'Into DaVinci']];
