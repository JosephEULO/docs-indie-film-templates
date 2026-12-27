// Reviewing and locking in the preview. Every word of these reviews was written by hand for the sample script "Static Bloom": no AI
// service is asked. The first is of an "earlier draft", so the page can show how a new score stands beside the last one.
import * as SP from '../web/src/lib/screenplay.js';
import { totalOf } from '../web/src/lib/review.js';

const p = (scene, text) => ({ scene, text }); const part = (id, ...points) => ({ part: id, points });
const EARLIER = {
  method: 'nutshell', sum: 'A quiet story about a woman who trusts patterns more than people. The pictures are strong. What it needs most is a reason she has to act tonight.', since: '',
  scores: {
    story: { score: 48, why: 'The lights are a lovely question in scene 1, and then the story stops asking it.' }, characters: { score: 55, why: 'Rhea is clear from her first line. June is only talked about, so we can\'t miss her.' },
    dialogue: { score: 66, why: 'Short and true. "Every night, the same order" tells us who she is in five words.' }, pacing: { score: 51, why: 'Scenes 1 and 2 move well. After that nothing forces the next step.' },
  },
  notes: [
    part('working', p('1', 'The lights coming on in order. It\'s a picture and a clue at once.'), p('2', 'The matchbook. You never explain it, and we want to know.')),
    part('strengths', p('', 'You trust the audience. Nobody says what they feel.')),
    part('weaknesses', p('', 'June never appears, so the story is about someone we haven\'t met.')),
    part('needs_work', p('1', 'Your logline says the lights came on wrong tonight. The scene shows them coming on right.'), p('4', 'Rhea leaves, but we don\'t know what it costs her.')),
    part('fixes', p('1', 'Let one block come on out of turn and let Rhea notice. Then the whole night has a question in it.'), p('', 'Give June a scene of her own, even a short one.')),
  ],
  tropes: [{ scene: '4', trope: 'Packing a bag to show that somebody is leaving', yours: 'She counts things under her breath in your notes. Let her count what she packs, and stop one short.' }],
};
const NOW = {
  method: 'nutshell', sum: 'June is on the page now, and the story is better for it. What it still needs is the wrong light: the thing that makes tonight different from every other night.', since: 'You gave June the bus stop, so there are two people in this story now. Scene 1 is as it was, and that\'s the note I\'d take next.',
  scores: {
    story: { score: 61, why: 'Two people are waiting for each other and only we know it. The question in scene 1 is still not asked out loud.' }, characters: { score: 68, why: 'June\'s one line in scene 3 changes how we read scene 2. We still don\'t know what Rhea wants from her.' },
    dialogue: { score: 70, why: '"Nobody\'s coming" and "The bus leaves at six" speak to each other across two scenes.' }, pacing: { score: 58, why: 'Scene 3 is a good stop. Scene 4 ends before Rhea has decided anything we can see.' },
  },
  notes: [
    part('working', p('3', 'June alone under the shelter. We know where Rhea is, June doesn\'t, and that does the work for you.'), p('2', 'The cook\'s "More coffee?" is funny and lonely at the same time.')),
    part('strengths', p('', 'You can shoot this. Four places, two people and a cook.'), p('', 'In the Nutshell Technique, the person\'s own flaw is what gets them in trouble. Rhea watches when she should ask, and scenes 1 and 2 both show it.')),
    part('weaknesses', p('1', 'Every light comes on as it should, so nothing is wrong yet.'), p('4', 'We see her pack and not why, so the ending could mean three different things.')),
    part('needs_work', p('1', 'The night needs its catch. Right now Rhea could go home and nothing would change.'), p('4', 'Leaving the matchbook is a big choice, and it goes by in one line.')),
    part('fixes', p('1', 'One block out of turn, and Rhea stops counting. That\'s the start of your story.'), p('4', 'Let her pick the matchbook up, look out at the lights, and only then put it down.')),
  ],
  tropes: [{ scene: '2', trope: 'A stranger in an all-night diner who knows something', yours: 'Your cook doesn\'t look up. Keep that, and let what he noticed be about the lights and not about Rhea.' }],
};
const SCENES = {
  1: { fits: 'partly', story: 'Rhea and the lights', beat: 'Rhea counts the lights from the roof, and one block comes on out of turn', why: 'It shows us Rhea and her pattern, which is half of the beat. The other half is the block that comes on out of turn, and that isn\'t here yet.', fixes: ['Let one block come on early, and let her see it.'], tropes: [] },
  2: { fits: 'yes', story: 'Rhea and the lights', beat: 'She trades a matchbook for a name', why: 'The matchbook crosses the table and the bus gives the night a clock. If you want it closer to your beat, we\'d hear the name she gets for it.', fixes: [], tropes: [] },
  3: { fits: 'yes', story: 'Rhea and June', beat: 'June waits at the bus stop', why: 'June is waiting to be found and says that nobody\'s coming. That\'s your second story in one line.', fixes: [], tropes: [] },
  4: { fits: 'partly', story: 'Rhea and June', beat: 'Rhea packs a single bag', why: 'It does what the beat says. What\'s missing is the cost, because we can\'t see that she\'s giving something up.', fixes: ['Hold on the matchbook before she leaves it.'], tropes: [{ trope: 'Packing a bag to show that somebody is leaving', yours: 'She counts under her breath in your notes. Let her count what she packs.' }] },
};

/** Works on the editor's own sample scripts (preview/editor.js), so a lock here is a lock there. */
export function makeReviews({ rec, ok, copy, docs, isOn, write, keep, me }) {
  let n = 0; let asks = true; const of = new Map(); const now = () => new Date().toISOString(); const old = () => new Date(Date.now() - 2 * 864e5).toISOString();
  const seen = (d) => { if (!of.has(d.id)) of.set(d.id, d.title === 'Static Bloom' ? [{ ...copy(EARLIER), id: 'r0', version: 0, score: totalOf(EARLIER.scores), askedAt: old(), askedByName: me().name, mine: true }] : []); return of.get(d.id); };
  const writer = (d) => d.writer ?? { id: me().id, name: me().name };
  const team = (d) => { const s = rec[`/api/projects/${d.project}`]?.studio?.id; const list = (rec[`/api/studios/${s}`]?.team ?? []).filter((m) => m.role !== 'viewer').map((m) => ({ id: m.user_id ?? m.id, name: m.name })); return list.length ? list : [{ id: me().id, name: me().name }]; };
  const view = (d) => ok({ reviews: copy(seen(d)), canReview: true, guide: { on: isOn(d.project, 'story_guide'), connected: true, sample: true, service: 'claude' }, asks, storyOn: isOn(d.project, 'story_plan'), writer: writer(d), isWriter: writer(d).id === me().id, canName: !d.lockedAt, people: d.lockedAt ? [] : team(d), lockedAt: d.lockedAt ?? null, lockedByName: d.lockedByName ?? '', canColor: Boolean(d.lockedAt) });
  return (method, path, b) => {
    const m = /^\/api\/editor\/([^/]+)\/(review|writer|lock)(?:\/([^/]+))?$/.exec(path); const d = m && docs.get(m[1]); if (!d || (m[2] === 'lock' && method !== 'POST')) return null; const [, , what, more] = m;
    if (what === 'writer') { const who = team(d).find((x) => x.id === b.userId); if (!who) return ok({ error: 'Pick someone on the team who can write in this script.' }, 400); d.writer = who; return view(d); }
    if (what === 'lock') {
      if (writer(d).id !== me().id) return ok({ error: `Only the writer locks a script, and that's ${writer(d).name}.` }, 403); if (b.version !== d.version) return ok({ error: 'Someone saved a change since you opened this. Look it over, then lock it.', code: 'moved_on' }, 409);
      keep(d, 'Before the lock', 'lock'); const list = SP.numberScenes(d.scenesLocked ? d.content.elements : d.content.elements.filter((e) => !e.omitted), d.scenesLocked).map((e) => { const c = { ...e }; delete c.revision; return c; });
      Object.assign(d, { scenesLocked: true, revision: { active: false, sets: [], current: null }, lockedAt: now(), lockedByName: me().name }); write(d, { ...d.content, elements: list }); keep(d, 'White: the locked draft', 'lock');
      const s = rec[`/api/projects/${d.project}/business`]?.setup; if (s && isOn(d.project, 'biz_setup') && !s.scriptDoneAt) Object.assign(s, { scriptDoneAt: now(), scriptDoneBy: me().name }); return view(d);
    }
    if (method === 'GET') return view(d); if (more === 'asks') { asks = Boolean(b.scenes); return view(d); }
    if (method === 'DELETE') { of.set(d.id, seen(d).filter((r) => r.id !== more)); return view(d); }
    if (d.title !== 'Static Bloom') return ok({ error: 'The sample reviews were written for Static Bloom, so open that script to see one. With your own key in, your guide reads this one.' }, 409);
    if (more === 'scene') { const s = SP.outline(d.content.elements, d.scenesLocked).scenes.find((x) => x.id === b.scene); const c = SCENES[s?.number]; return c ? ok({ check: { ...copy(c), scene: s.id, number: s.number } }) : ok({ error: 'The sample only has notes for scenes 1 to 4. With your own key in, your guide reads the scene you just wrote.' }, 409); }
    const again = seen(d).some((r) => r.version > 0); const r = { ...copy(NOW), ...(again ? { since: 'This sample always gives the same answer from here. With your own key in, each review reads what you changed.' } : {}) };
    of.get(d.id).unshift({ ...r, method: b.method || r.method, id: `r${++n}`, version: d.version, score: totalOf(r.scores), askedAt: now(), askedByName: me().name, mine: true }); return view(d);
  };
}
