// Reading a whole card, clip by clip, while the person carries on with something else. What's found is saved as it goes, so closing the
// laptop half way loses nothing: picking the same folder again reads only what's left.
import { matchCard, newId } from '../../../web/src/lib/footage.js';
import { cardFor, newOnes, plural } from './footage.js';

/** `read` is readClips' readClip, handed in so this can be tested without a browser. Answers with what to say. */
export async function readCard(d, picked, { read, today, every = 20 }) {
  const { card } = cardFor(d.get().all, picked, today); const list = newOnes(d.get().all, card, picked); if (!list.length) { const say = `${card.name} is already here, and nothing on it is new.`; d.look({ said: { card: card.id, say } }); return say; }
  d.change({ cards: [card] }); d.look({ reading: { card: card.id, name: card.name, n: 0, of: list.length }, said: null, stop: false }); const codes = {}; const says = new Map(); let dark = 0; let held = [];
  const put = () => { if (!held.length) return; d.change({ clips: held }); held = []; };
  for (let i = 0; i < list.length && !d.get().ui.stop; i += 1) {
    const r = await read(list[i]).catch(() => null); const id = newId('clip-'); const c = { id, card: card.id, sure: true, how: '', takeId: '', ...(r?.clip ?? { file: list[i].file.name, path: list[i].path, bytes: list[i].file.size, audio: -1 }) };
    if (r?.code) codes[id] = r.code; if (r?.said) says.set(id, r.said); if (r && !r.played) dark += 1; held.push(c); if (held.length >= every) put(); d.look({ reading: { ...d.get().ui.reading, n: i + 1 } });
  }
  put(); const { all, ui } = d.get(); const now = all.cards.find((c) => c.id === card.id) ?? card; const mine = all.clips.filter((c) => c.card === card.id && !c.gone).map((c) => ({ ...c, said: says.get(c.id) })); const found = matchCard(now, mine, all.takes ?? [], codes); const was = new Map(mine.map((c) => [c.id, c])); d.change({ clips: found.filter((c) => c.takeId !== was.get(c.id).takeId || c.sure !== was.get(c.id).sure) });
  const n = (how) => found.filter((c) => c.how === how).length; const loose = found.filter((c) => !c.takeId).length; const parts = [`${plural(found.length, 'clip')} on ${card.name}.`]; if (n('code') + n('name')) parts.push(`${n('code') + n('name')} ${n('code') + n('name') === 1 ? 'has its' : 'have their'} scene and take.`); if (n('clock')) parts.push(`${n('clock')} ${n('clock') === 1 ? 'was' : 'were'} matched by the time, so check ${n('clock') === 1 ? 'it' : 'them'}.`); if (loose) parts.push(`${loose} ${loose === 1 ? 'needs' : 'need'} you to say what ${loose === 1 ? 'it is' : 'they are'}.`);
  if (dark) parts.push(`This browser can't play ${dark === found.length ? 'them' : `${dark} of them`}, so the slate wasn't seen there.`); if (ui.stop) parts.push('You stopped it. Pick the same folder to go on.'); const say = parts.join(' '); d.look({ reading: null, said: { card: card.id, say }, stop: false }); await d.send(); return say;
}
