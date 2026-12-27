// The panel beside the story board: everything about one beat, one story, or one sequence.
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { addPerson, clock, dropBeat, dropStory, editBeat, homeOf, inPlay, LETTERS, link, moveBeats, orderOf, park, rowsOf, showTrait, stack, unstack, unstackAll } from '../../../web/src/lib/storyBoard.js';
import { LIMITS } from '../../../web/src/lib/storyPlan.js';
import { letterOf, personName, storyName, tintOf, TURNS, useBoard, wordsOf } from '../lib/board';
import { pagesOf } from '../lib/scenes';
import { joinWords } from '../lib/story';
import { c, f, paper } from '../theme';
import { Check, Pick } from './forms';
import { usePlanBeside } from './Plan';
import Talk from './Talk';
import { long } from './Timeline';
import { Btn, Choice, Field, Loading, T } from './ui';

export const boardTitle = (o) => (o.kind === 'story' ? 'Story' : o.kind === 'group' ? 'Sequence' : 'Beat');
/** In a project, the plan is the one its board is already holding. */
export default function BoardCard({ x, open }) {
  const p = usePlanBeside(open.plan, x.kept); const router = useRouter(); const scripts = x.has('editor') ? p.all?.scripts : null;
  return <BoardPanel p={p} open={open} show={(o) => x.card.show(o && { ...o, plan: open.plan })} scripts={scripts} toScript={(doc, beat, write) => router.navigate(`${x.to('editor')}${doc ? `?doc=${doc}&beat=${beat}${write ? '&write=1' : ''}` : ''}`)} />;
}

export function BoardPanel({ p, open, show, scripts, toScript }) {
  const b = useBoard(p); if (!b) return <Loading />;
  if (open.kind === 'story') { const story = b.now.stories.find((x) => x.id === open.id); return story ? <Story b={b} story={story} open={open} show={show} /> : <Gone />; }
  if (open.kind === 'group') { const g = b.now.groups.find((x) => x.id === open.id); return g ? <Group b={b} g={g} show={show} /> : <Gone />; }
  const beat = b.now.beats.find((x) => x.id === open.id); return beat ? <Beat b={b} beat={beat} open={open} show={show} scripts={scripts} toScript={toScript} /> : <Gone />;
}
const Gone = () => <T kind="small">This isn't on the board any more.</T>;
const Part = ({ title, children }) => <View style={s.part}><T kind="strong">{title}</T>{children}</View>;
export function Chip({ on, label, tint, onPress, disabled, small }) {
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={label} aria-checked={Boolean(on)} accessibilityState={{ checked: Boolean(on), disabled: Boolean(disabled) }} disabled={disabled} onPress={onPress} style={({ hovered }) => [s.chip, small && { minHeight: 34 }, hovered && { backgroundColor: c.raised }, on && { backgroundColor: c.goldWash, borderColor: c.gold }]}>{tint && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tint }} />}<Text maxFontSizeMultiplier={1.4} style={[s.chipText, on && { color: c.gold }]}>{label}</Text></Pressable>;
}
/** Minutes, in halves. What's typed stays as typed until it's a number. */
function Minutes({ value, usual, onChange, disabled }) {
  const [t, setT] = useState(value ? String(value) : ''); useEffect(() => { setT((x) => ((Number(x) || null) === (value ?? null) ? x : value ? String(value) : '')); }, [value]);
  return <Field bare label="How long it runs, in minutes" inputMode="decimal" editable={!disabled} maxLength={5} placeholder={usual ? String(usual) : ''} value={t} onChangeText={(v) => { const d = v.replace(/[^\d.]/g, ''); setT(d); const n = Math.round(Number(d) * 2) / 2; onChange(n > 0 ? Math.min(600, n) : null); }} style={{ marginTop: 0, width: 84 }} />;
}

/** The pages this beat has in the project's scripts (module 'beat_script'). */
function Pages({ beat, scripts, toScript, canEdit }) {
  const has = scripts.map((d) => ({ ...d, e: d.beats.find((x) => x.id === beat.id)?.eighths })).filter((d) => d.e !== undefined);
  return (
    <Part title="Its pages">
      {has.map((d) => <View key={d.id} style={{ gap: 6 }}><T kind="small">{pagesOf(d.e)} {d.e > 8 ? 'pages' : 'page'} in {d.title}</T><Btn small onPress={() => toScript(d.id, beat.id)}>Open its pages</Btn></View>)}
      {!has.length && canEdit && scripts.map((d) => <Btn small key={d.id} onPress={() => toScript(d.id, beat.id, true)}>{scripts.length > 1 ? `Write them in ${d.title}` : 'Write its pages'}</Btn>)}
      {!has.length && !scripts.length && canEdit && <Btn small onPress={() => toScript()}>Start a script</Btn>}{!has.length && !canEdit && <T kind="small">No pages yet.</T>}
    </Part>
  );
}
function Beat({ b, beat, open, show, scripts, toScript }) {
  const { now, canEdit, act, change } = b; const box = useRef(null); const [link1, setLink] = useState(null); const [sure, setSure] = useState(false); const ep = beat.ep ?? null; const list = orderOf(now, b.order, ep); const i = list.indexOf(beat); const lay = b.lay.at.find((x) => x.beat.id === beat.id);
  const set = (more, say) => (say ? act(editBeat(now, beat.id, more), say) : change((n) => editBeat(n, beat.id, more))); const seen = orderOf(now, 'seen', ep); const num = (id) => seen.findIndex((x) => x.id === id) + 1; const inOrder = b.order === 'seen';
  useEffect(() => { if (!open.fresh) return undefined; const t = setTimeout(() => box.current?.focus(), 60); return () => clearTimeout(t); }, [open.fresh]);
  const rows = rowsOf(now, beat); const flip = (id) => set({ in: rows.includes(id) ? rows.filter((x) => x !== id) : [...rows, id] }, 'changing its story');
  const mine = now.links.filter((l) => l.from === beat.id || l.to === beat.id); const seq = now.groups.find((g) => g.id === beat.seq); const before = seen[num(beat.id) - 2];
  const step = (by) => { const t = by < 0 ? list[i - 1]?.id : list[i + 2]?.id ?? ''; act(moveBeats(now, [beat.id], { before: t, order: b.order, ep }), 'moving the beat'); };
  if (beat.parked) {
    return (
      <View style={{ gap: 14 }}>
        <T>{wordsOf(beat)}</T><T kind="small">Parked. It's out of the story but nothing is lost.</T>
        {canEdit && <><Btn main onPress={() => act(park(now, beat.id, false), 'putting the beat back')}>Put it back in the story</Btn>
          {sure ? <View style={{ gap: 8 }}><T>Delete this beat for good?</T><View style={{ flexDirection: 'row', gap: 8 }}><Btn onPress={() => { act(dropBeat(now, beat.id), 'deleting the beat'); show(null); }}>Delete it</Btn><Btn quiet onPress={() => setSure(false)}>Keep it</Btn></View></View> : <Btn quiet style={{ marginLeft: -16 }} onPress={() => setSure(true)}>Delete it</Btn>}</>}
      </View>
    );
  }
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 8 }}>
        <T kind="small">{lay ? `Beat ${lay.n}` : `Beat ${num(beat.id)}`}{lay && b.lay.said ? `, ${clock(lay.start)} to ${clock(lay.end)}` : ''}{beat.hint && beat.text.trim() ? `, ${beat.hint.toLowerCase()}` : ''}</T>
        {canEdit ? <TextInput ref={box} accessibilityLabel="What happens in this beat" multiline scrollEnabled={Platform.OS === 'web'} maxLength={LIMITS.beat} value={beat.text} onChangeText={(text) => set({ text })} placeholder={beat.hint || 'What happens?'} placeholderTextColor="#7d745f" style={s.words} /> : <Text style={s.words}>{wordsOf(beat)}</Text>}
        {canEdit && <View style={{ flexDirection: 'row' }}><Talk color={c.fg} line={c.line} onText={(t) => change((n) => editBeat(n, beat.id, { text: joinWords(n.beats.find((x) => x.id === beat.id).text, t).slice(0, LIMITS.beat) }))} /></View>}
      </View>
      {canEdit && list.length > 1 && <View style={s.wrap}><Btn small disabled={i <= 0} onPress={() => step(-1)}>Move earlier</Btn><Btn small disabled={i >= list.length - 1} onPress={() => step(1)}>Move later</Btn></View>}

      {scripts && <Pages beat={beat} scripts={scripts} toScript={toScript} canEdit={canEdit} />}
      <Part title="What it does">
        <View><Check label="Moves the story" on={beat.moves} disabled={!canEdit} onChange={(moves) => set({ moves })} /><Check label="Shows who someone is" on={beat.reveals} disabled={!canEdit} onChange={(reveals) => set({ reveals })} /></View>
      </Part>

      {now.stories.length > 0 && <Part title="Which story it serves"><View style={s.wrap}>{now.stories.map((x) => <Chip key={x.id} on={rows.includes(x.id)} disabled={!canEdit} tint={tintOf(x)} label={x.name ? `${letterOf(now.stories, x.id)}, ${x.name}` : storyName(now.stories, x.id)} onPress={() => flip(x.id)} />)}</View>{rows.length > 1 && <T kind="small">Its card sits in the {letterOf(now.stories, homeOf(now, beat))} story, and the others show where they meet.</T>}</Part>}

      <Part title="Who's in it">
        {now.people.length > 0 && <View style={s.wrap}>{now.people.map((x) => { const on = beat.who?.includes(x.id); return <Chip key={x.id} on={on} disabled={!canEdit} tint={tintOf(x)} label={personName(x)} onPress={() => { const mineToo = new Set(x.traits.map((t) => t.id)); set(on ? { who: beat.who.filter((y) => y !== x.id), shows: (beat.shows ?? []).filter((t) => !mineToo.has(t)) } : { who: [...(beat.who ?? []), x.id] }, 'changing who\'s in it'); }} />; })}</View>}
        {now.people.filter((x) => beat.who?.includes(x.id) && x.traits.some((t) => t.text)).map((x) => <View key={x.id} style={{ gap: 6 }}><T kind="small">What it shows about {personName(x)}</T><View style={s.wrap}>{x.traits.filter((t) => t.text).map((t) => { const on = beat.shows?.includes(t.id); return <Chip small key={t.id} on={on} disabled={!canEdit} label={t.text} onPress={() => act(showTrait(now, beat.id, x.id, t.id, !on), 'changing what it shows')} />; })}</View></View>)}
        {canEdit && <NewName label="Add a character" onAdd={(name) => act((() => { const r = addPerson(now, name); return { ...r.change, ...editBeat(now, beat.id, { who: [...(beat.who ?? []), r.id] }) }; })(), 'adding the character')} />}
      </Part>

      <Part title="How long it runs">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Minutes value={beat.mins} usual={lay && b.lay.said ? Math.max(0.5, Math.round((lay.end - lay.start) * 2) / 2) : null} disabled={!canEdit} onChange={(mins) => set({ mins })} /><T kind="small" style={{ flex: 1 }}>{beat.mins ? `${beat.mins >= 60 ? long(beat.mins) : beat.mins === 1 ? 'Minute' : 'Minutes'}. One beat can cover several scenes.` : 'Minutes. Leave it blank and it gets a usual length.'}</T></View>
      </Part>

      {now.type === 'Series' && now.episodes > 0 && <Part title="Where it belongs"><Pick bare label="Season or episode" value={ep ?? 0} disabled={!canEdit} onChange={(x) => set({ ep: x || null, seq: null }, 'moving it to another part')} options={[[0, 'The whole season'], ...Array.from({ length: now.episodes }, (_, k) => [k + 1, `Episode ${k + 1}`])]} style={{ marginTop: 0 }} /></Part>}

      {!b.hide.includes(TURNS) && <Part title="Do things get better or worse?"><Choice label="Better or worse" value={beat.turn ?? ''} onChange={(turn) => canEdit && set({ turn: turn || null }, 'changing the turn')} options={[['', 'Neither'], ['+', 'Better'], ['-', 'Worse']]} /></Part>}

      {(mine.length > 0 || inPlay(now, ep).length > 1) && <Part title="Tied to other beats">
        {mine.map((l) => { const out = l.from === beat.id; const other = now.beats.find((x) => x.id === (out ? l.to : l.from)); if (!other) return null; const word = l.kind === 'cause' ? (out ? 'Causes' : 'Caused by') : out ? 'Sets up' : 'Pays off'; const bad = b.bad.find((x) => x.link === l.id); return (
          <View key={l.id} style={s.tie}><Pressable accessibilityRole="button" onPress={() => show({ id: other.id })} style={{ flex: 1, gap: 2 }}><T kind="small">{word}{other.parked ? ', parked' : ` beat ${num(other.id)}`}</T><T numberOfLines={2}>{wordsOf(other)}</T>{bad && <T kind="small" color={c.bad}>{bad.say}</T>}</Pressable>{canEdit && <Btn small quiet onPress={() => act({ links: now.links.filter((x) => x.id !== l.id) }, 'untying the beats')}>Untie</Btn>}</View>); })}
        {canEdit && inPlay(now, ep).length > 1 && (link1 ? (
          <View style={{ gap: 8 }}>
            <Choice wrap label="How they're tied" value={link1} onChange={setLink} options={[['setup', 'Sets up'], ['payoff', 'Pays off'], ['cause', 'Causes'], ['effect', 'Caused by']]} />
            <Pick bare label="Which beat" value="" empty="Which beat?" onChange={(id) => { const kind = link1 === 'setup' || link1 === 'payoff' ? 'setup' : 'cause'; const out = link1 === 'setup' || link1 === 'cause'; act(link(now, out ? beat.id : id, out ? id : beat.id, kind), 'tying the beats'); setLink(null); }} options={seen.filter((x) => x.id !== beat.id).map((x) => [x.id, `${num(x.id)}. ${wordsOf(x)}`])} style={{ marginTop: 0 }} />
            <Btn small quiet onPress={() => setLink(null)}>Never mind</Btn>
          </View>
        ) : <Btn small onPress={() => setLink('setup')}>Tie it to another beat</Btn>)}
        {!mine.length && !canEdit && <T kind="small">Nothing yet.</T>}
      </Part>}

      {(seq || (canEdit && inOrder && before)) && (
        <Part title="Sequence">
          {seq ? <><Pressable accessibilityRole="button" onPress={() => show({ id: seq.id, kind: 'group' })}><T color={c.gold}>{seq.name || 'Name this sequence'}</T></Pressable>{canEdit && <Btn small onPress={() => act(unstack(now, beat.id, ep), 'taking it out of the sequence')}>Take it out</Btn>}</>
            : <><T kind="small">Beats that belong together move as one piece.</T><Btn small onPress={() => act(stack(now, beat.id, ep), 'stacking the beats')}>Stack it with beat {num(beat.id) - 1}</Btn></>}
        </Part>
      )}
      {canEdit && <Btn onPress={() => { act(park(now, beat.id), 'parking the beat'); show(null); }}>Park this beat</Btn>}
    </View>
  );
}

function NewName({ label, onAdd }) {
  const [t, setT] = useState(''); const go = () => { if (t.trim()) { onAdd(t.trim()); setT(''); } };
  return <View style={{ flexDirection: 'row', gap: 8 }}><Field bare label={label} placeholder={label} maxLength={LIMITS.name} value={t} onChangeText={setT} onSubmitEditing={go} style={{ marginTop: 0, flex: 1 }} /><Btn disabled={!t.trim()} onPress={go}>Add</Btn></View>;
}

function Story({ b, story, open, show }) {
  const { now, canEdit, act, change } = b; const i = now.stories.indexOf(story); const [sure, setSure] = useState(false); const on = b.beats.filter((x) => rowsOf(now, x).includes(story.id)); const box = b.lay.at.filter((x) => on.includes(x.beat));
  const swap = (by) => { const l = [...now.stories]; [l[i], l[i + by]] = [l[i + by], l[i]]; act({ stories: l }, 'reordering the stories'); };
  return (
    <View style={{ gap: 16 }}>
      <T kind="h2">{LETTERS[i]} story</T>
      {canEdit ? <Field label="What it's about, in a few words" autoFocus={Boolean(open.fresh)} maxLength={LIMITS.name} value={story.name} onChangeText={(name) => change((n) => ({ stories: n.stories.map((x) => (x.id === story.id ? { ...x, name } : x)) }))} placeholder={i ? 'Rhea and June' : 'Rhea and the lights'} style={{ marginTop: 0 }} /> : <T>{story.name}</T>}
      <T kind="small">{on.length ? `${on.length} ${on.length === 1 ? 'beat' : 'beats'}: ${box.map((x) => x.n).join(', ')}.` : 'No beats in it yet.'}</T>
      {canEdit && now.stories.length > 1 && <View style={s.wrap}><Btn small disabled={!i} onPress={() => swap(-1)}>Move up to {LETTERS[Math.max(0, i - 1)]}</Btn><Btn small disabled={i === now.stories.length - 1} onPress={() => swap(1)}>Move down to {LETTERS[Math.min(i + 1, now.stories.length - 1)]}</Btn></View>}
      {canEdit && on.length > 0 && <View style={{ gap: 6 }}><Btn small onPress={() => { const ids = new Set(on.filter((x) => rowsOf(now, x).length === 1).map((x) => x.id)); act({ beats: now.beats.map((x) => (ids.has(x.id) ? { ...x, parked: true } : x)) }, 'parking the story'); }}>Park its beats</Btn><T kind="small">Beats that serve another story too stay where they are.</T></View>}
      {canEdit && (sure ? <View style={{ gap: 8 }}><T>Take this row away? Its beats stay on the board.</T><View style={{ flexDirection: 'row', gap: 8 }}><Btn onPress={() => { act(dropStory(now, story.id), 'removing the story'); show(null); }}>Take it away</Btn><Btn quiet onPress={() => setSure(false)}>Keep it</Btn></View></View> : <Btn small quiet style={{ marginLeft: -12 }} onPress={() => setSure(true)}>Take this story away</Btn>)}
    </View>
  );
}

function Group({ b, g, show }) {
  const { now, canEdit, act, change } = b; const run = b.beats.filter((x) => x.seq === g.id); const lay = b.lay.at.filter((x) => run.includes(x.beat)); const ids = run.map((x) => x.id); const i = b.beats.indexOf(run[0]); const z = b.beats.indexOf(run.at(-1)); const step = (t) => act(moveBeats(now, ids, { before: t, order: 'seen', ep: b.ep }), 'moving the sequence');
  // Stepping past a neighbour that is itself a sequence goes past all of it.
  const past = (at, by) => { const x = b.beats[at]; if (!x?.seq) return at; let k = at; while (b.beats[k + by]?.seq === x.seq) k += by; return k; };
  return (
    <View style={{ gap: 16 }}>
      {canEdit ? <Field label="Name" maxLength={LIMITS.name} value={g.name} onChangeText={(name) => change((n) => ({ groups: n.groups.map((x) => (x.id === g.id ? { ...x, name } : x)) }))} placeholder="The bank robbery" style={{ marginTop: 0 }} /> : <T kind="h2">{g.name}</T>}
      <View>{lay.map((x) => <Pressable key={x.beat.id} accessibilityRole="button" onPress={() => show({ id: x.beat.id })} style={({ hovered }) => [s.tie, hovered && { backgroundColor: c.raised }]}><T kind="strong" style={{ width: 22 }}>{x.n}</T><T numberOfLines={2} style={{ flex: 1 }}>{wordsOf(x.beat)}</T></Pressable>)}</View>
      {canEdit && b.order === 'seen' && <View style={s.wrap}><Btn small disabled={i <= 0} onPress={() => step(b.beats[past(i - 1, -1)].id)}>Move it all earlier</Btn><Btn small disabled={z < 0 || z >= b.beats.length - 1} onPress={() => step(b.beats[past(z + 1, 1) + 1]?.id ?? '')}>Move it all later</Btn></View>}
      {canEdit && <Btn small quiet style={{ marginLeft: -12 }} onPress={() => { act(unstackAll(now, g.id), 'taking the sequence apart'); show(null); }}>Take the sequence apart</Btn>}
    </View>
  );
}
const grow = Platform.OS === 'web' ? { fieldSizing: 'content' } : null;
const s = StyleSheet.create({
  words: { backgroundColor: paper.sheet, color: paper.ink, borderRadius: 4, padding: 12, minHeight: 92, fontFamily: f.body, fontSize: 16, lineHeight: 24, textAlignVertical: 'top', outlineColor: c.gold, ...grow },
  part: { gap: 8, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 14 }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 40, maxWidth: '100%', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 5, borderWidth: 1, borderColor: c.line }, chipText: { fontFamily: f.mid, fontSize: 13.5, color: c.fg, flexShrink: 1 },
  tie: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.soft },
});
