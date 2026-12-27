// The story guide in the preview. Every answer here was written by hand for the sample ideas: no AI service is asked, no key is needed,
// and anything typed into the key box only becomes four dots on this page.
import { remindAt, serviceOf, YOURS } from '../web/src/lib/guide.js';

const R = (x) => ({ methods: [], explain: '', choices: [], report: [], suggestions: [], question: '', ...x });
const FERRY = [
  R({ explain: 'Good, it\'s out of your head. A ferry that only runs at night, and nobody gets off. It helps to know what kind of movie you feel it is, because the same boat could be a ghost story, a sad story or a funny one, and that changes what we look for next.', question: 'What does it feel like to you: a horror film, a drama, something else? "I don\'t know yet" is a fine answer.' }),
  R({ methods: ['save_the_cat'], explain: 'Blake Snyder, in Save the Cat, sorts stories by what they promise the audience instead of by comedy or horror. Here are three ways yours could go. None of them changes your idea. Each one just leans on a different part of it.', choices: [
    { title: 'Monster in the House', method: 'save_the_cat', why: 'Snyder says this kind needs a monster, a place that\'s hard to leave, and a wrong someone did that let it in. A ferry nobody gets off is already the house.' },
    { title: 'The captain\'s bargain', method: 'nutshell', why: 'This one is about the person, not the boat. The captain gets exactly what they wanted, a full ferry every night, and it comes with a catch.' },
    { title: 'Rites of Passage', method: 'save_the_cat', why: 'Snyder\'s word for a story about getting through a hard part of life. The crossing is grief, and getting off means accepting something.' }], question: 'Which one sounds most like the story in your head? You can also mix two, or say none of them.' }),
  R({ methods: ['nutshell'], explain: 'Jill Chamberlain\'s Nutshell Technique looks at one person. They want something, they get it, and it comes with a catch. The catch is trouble because of a flaw they already have. Say your captain wants a full boat again, like the old days. They get it. The catch is that nobody will ever leave.', suggestions: [{ goes: 'angle', text: 'The captain wants a full boat again. Now nobody will ever get off it.' }], question: 'What\'s the flaw in the captain that makes this happen to them and not to anyone else?' }),
  R({ explain: 'You know which story you\'re telling now, so it\'s a good time for a logline: one sentence with the person, what they want and what stands in the way. It guides everything you write after it. Here are two to choose from, or use them to find your own.', suggestions: [{ goes: 'logline', text: 'A lonely ferry captain finally fills every seat, then learns that no passenger can leave until the captain does.' }, { goes: 'logline', text: 'On a night ferry nobody gets off, the captain has until dawn to let the passengers go or keep them company forever.' }], question: 'Does either one sound like your movie?' }),
  R({ explain: 'That\'s as far as this sample goes. With your own key in, your guide keeps going from here: the premise, then the beats, always about what\'s on your page at that moment.' }),
];
const TABLE = [
  R({ explain: 'I read both scenes. A church basement is set for a big meal and nobody has come, while one car sits outside with its engine running. The story is in the distance between that room and that car, so I\'d build the logline there.', suggestions: [{ goes: 'logline', text: 'The host of an empty church supper has to decide whether to go out to the one guest who won\'t come in.' }], question: 'Who is in the car? You know something about them that isn\'t on the page yet.' }),
  R({ methods: ['mckee'], explain: 'Robert McKee, in Story, looks for the gap between what someone expects and what happens. Your host expects a full room. That gap is already your opening picture, so I read the script by it.', report: [
    { part: 'working', points: ['Scene 1 tells us everything with folding tables and no guests. Nobody has to say it.', 'Scene 2 answers a question the audience has just started asking.'] }, { part: 'needs_work', points: ['We don\'t know yet what the host stands to lose if nobody comes.', 'Both scenes stay at the same low point. One of them could turn.'] },
    { part: 'fixes', points: ['In scene 1, let the host do one hopeful thing, like lighting a candle, so the empty room costs them something.'] }], question: 'Do you want to look at the host first, or the person in the car?' }),
  R({ explain: 'Most of this you can shoot with what you\'ve got. A basement, folding tables and one car is a kind script to its producer. I\'d only look at one thing.', report: [{ part: 'hard_to_get', points: ['Scene 2: a car running in a real parking lot needs the lot to yourselves and clean sound. The same moment works from inside the parked car with the engine off, and the engine added in the edit.'] }], question: 'Do you already have a church basement you can use?' }),
  R({ explain: 'That\'s as far as this sample goes. With your own key in, your guide reads your whole script and keeps going from here.' }),
];
const OTHER = [R({ explain: 'This sample conversation was written for the ferry idea and for the script called The Long Table, so open one of those to see it. With your own key in, your guide would read this one and talk about it.' })];

export function makeGuide({ rec, ok }) {
  const me = rec['/api/me'].user; me.guideOn = true; const now = () => new Date().toISOString(); const state = { on: true, connected: true, sample: true, service: 'claude' };
  let keys = [{ service: 'claude', last4: '••••', inUse: true, trouble: '', addedAt: '2026-12-27T17:08:00Z', usedAt: null }]; const all = () => ok({ keys: keys.map((k) => ({ ...k })) });
  return {
    state,
    /** Each idea has its own conversation, and it moves on one answer at a time whatever is said. */
    answer(item, body) {
      const said = (body.talk ?? []).filter((m) => m.me).map((m) => m.text); const n = body.talk ? said.length - 1 : body.turn || 0; const list = item.kind === 'script' && /long table/i.test(item.title) ? TABLE : /ferry/i.test(item.body) ? FERRY : OTHER;
      const jumps = list === TABLE ? [[/working|needs work/i, 1], [/hard to get/i, 2], [/logline/i, 0]] : list === FERRY ? [[/which ways/i, 1], [/missing/i, 2], [/logline/i, 3]] : [];
      const at = (body.talk ? said : Array(n + 1).fill('')).reduce((was, t) => jumps.find(([asked]) => asked.test(t))?.[1] ?? was + 1, -1);
      return ok({ reply: { ...list[Math.min(at, list.length - 1)], ...(remindAt(n) && list !== OTHER ? { reminder: YOURS } : {}) } });
    },
    keys(method, path, b) {
      if (method === 'PUT' && path === '/api/admin/modules/story_guide') { me.guideOn = Boolean(b.enabled); state.on = me.guideOn; return null; }
      const m = /^\/api\/me\/ai(?:\/(\w+)(\/use)?)?$/.exec(path); if (!m) return null; const [, service, use] = m; if (method === 'GET') return all();
      if (method === 'DELETE') { const had = keys.find((k) => k.service === service)?.inUse; keys = keys.filter((k) => k.service !== service); if (had && keys.length) keys.at(-1).inUse = true; }
      else if (use) keys = keys.map((k) => ({ ...k, inUse: k.service === service }));
      else if (serviceOf(service)) keys = [...keys.filter((k) => k.service !== service).map((k) => ({ ...k, inUse: false })), { service, last4: '••••', inUse: true, trouble: '', addedAt: now(), usedAt: null }];
      return all();
    },
  };
}
