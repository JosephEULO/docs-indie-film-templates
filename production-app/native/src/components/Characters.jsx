// The character bible: a page for each person in the story, written before the beats or after. Their traits can be ticked on the beats
// that show them, so the page says where each one is proved and where it's only claimed.
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { addPerson, dropPerson, newId, pageDone } from '../../../web/src/lib/storyBoard.js';
import { LIMITS } from '../../../web/src/lib/storyPlan.js';
import { personName, tintOf } from '../lib/board';
import { useLayout } from '../lib/hooks';
import { c, f } from '../theme';
import { Icon } from './icons';
import { Btn, Field, T } from './ui';

const SIDES = [
  [['about', 'Who they are', 'How they come across, what they do, what we notice first.'], ['want', 'What they want', 'The thing they\'d ask for out loud.'], ['catch', 'The catch', 'What comes with getting it that they didn\'t ask for.']],
  [['flaw', 'Their flaw', 'What gets in their own way.'], ['strength', 'The strength on the other side of it', 'Who they\'d be without the flaw.']],
];
const ARC = [['start', 'Where they start', 'Who they are when we meet them.'], ['turns', 'What changes them', 'The turning points, one to a line.'], ['end', 'Where they end', 'Who they are when we leave them.']];

export default function Characters({ b, onBeat }) {
  const { now, canEdit, act } = b; const { layout, width } = useLayout(); const [at, setAt] = useState(null); const [fresh, setFresh] = useState(false); const p = now.people.find((x) => x.id === at) ?? now.people[0]; const pad = layout === 'compact' ? 14 : 20;
  const add = () => { const r = addPerson(now); act(r.change, 'adding the character'); setAt(r.id); setFresh(true); };
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 6, paddingBottom: 48, gap: 18 }}>
      <View style={s.wrap}>
        {now.people.map((x) => { const on = x === p; const d = pageDone(x); return <Pressable key={x.id} accessibilityRole="tab" aria-selected={on} accessibilityState={{ selected: on }} accessibilityLabel={`${personName(x)}, ${d.done} of ${d.of} parts written`} onPress={() => { setAt(x.id); setFresh(false); }} style={({ hovered }) => [s.who, hovered && { backgroundColor: c.raised }, on && { backgroundColor: c.goldWash, borderColor: c.gold }]}><View style={[s.dot, { backgroundColor: tintOf(x) }]}><Text maxFontSizeMultiplier={1.1} style={s.dotText}>{personName(x)[0].toUpperCase()}</Text></View><Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[s.whoText, on && { color: c.gold }]}>{personName(x)}</Text></Pressable>; })}
        {canEdit && now.people.length > 0 && now.people.length < LIMITS.people && <Btn onPress={add}>Add a character</Btn>}
      </View>
      {p ? <Page key={p.id} b={b} p={p} fresh={fresh} onBeat={onBeat} two={width - (layout === 'desk' ? 570 : layout === 'two-pane' ? 216 : 0) > 640} onGone={() => setAt(null)} />
        : <View style={{ gap: 10, maxWidth: 540, alignItems: 'flex-start' }}><T kind="title" accessibilityRole="header">Characters</T><T>Get to know them before you write the beats. Give each one something they want, a flaw that gets in the way, and somewhere to end up.</T>{canEdit && <Btn main onPress={add}>Add the first character</Btn>}</View>}
    </ScrollView>
  );
}

function Page({ b, p, fresh, onBeat, two, onGone }) {
  const { now, canEdit, act, change } = b; const [sure, setSure] = useState(false); const [last, setLast] = useState(null);
  const set = (f0) => change((n) => ({ people: n.people.map((x) => (x.id === p.id ? { ...x, ...(typeof f0 === 'function' ? f0(x) : f0) } : x)) }));
  const on = b.lay.at.filter((x) => x.beat.who?.includes(p.id)); const where = (list) => list.map((x) => x.n).join(', ');
  const box = ([k, title, hint]) => <View key={k} style={{ gap: 5 }}><T kind="strong">{title}</T>{canEdit ? <TextInput accessibilityLabel={title} multiline scrollEnabled={Platform.OS === 'web'} maxLength={LIMITS.page} value={p[k]} onChangeText={(v) => set({ [k]: v })} placeholder={hint} placeholderTextColor={c.faint} style={s.words} /> : <T color={p[k] ? c.fg : c.muted}>{p[k] || 'Not written yet.'}</T>}</View>;
  const addTrait = () => { const t = { id: newId('t'), text: '' }; setLast(t.id); set((x) => ({ traits: [...x.traits, t] })); };
  return (
    <View style={{ gap: 24, maxWidth: 980 }}>
      {canEdit ? <TextInput accessibilityLabel="Name" autoFocus={fresh} maxLength={LIMITS.name} value={p.name} onChangeText={(name) => set({ name })} placeholder="Their name" placeholderTextColor={c.faint} style={s.name} /> : <Text style={[s.name, { paddingVertical: 8 }]}>{personName(p)}</Text>}
      <View style={[s.cols, !two && { flexDirection: 'column' }]}>
        <View style={[s.col, two && { flexBasis: 0 }]}>{SIDES[0].map(box)}</View>
        <View style={[s.col, two && { flexBasis: 0 }]}>
          {SIDES[1].map(box)}
          <View style={{ gap: 6 }}>
            <T kind="strong">Traits and tells</T><T kind="small">Small things we can see or hear. Open a beat to tick the ones it shows.</T>
            {p.traits.map((t) => { const at = b.lay.at.filter((x) => x.beat.shows?.includes(t.id)); return (
              <View key={t.id} style={{ gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>{canEdit ? <Field bare label="Trait or tell" autoFocus={last === t.id} maxLength={LIMITS.trait} value={t.text} onChangeText={(text) => set((x) => ({ traits: x.traits.map((y) => (y.id === t.id ? { ...y, text } : y)) }))} onSubmitEditing={addTrait} placeholder="Counts under her breath" style={{ marginTop: 0, flex: 1 }} /> : <T style={{ flex: 1 }}>{t.text}</T>}{canEdit && <Pressable accessibilityRole="button" accessibilityLabel={`Take out ${t.text || 'this trait'}`} onPress={() => act({ people: now.people.map((x) => (x.id === p.id ? { ...x, traits: x.traits.filter((y) => y.id !== t.id) } : x)) }, 'taking out the trait')} style={s.x}><Icon name="close" size={16} color={c.muted} /></Pressable>}</View>
                {t.text ? <T kind="small" color={at.length ? c.muted : c.faint}>{at.length ? `Shown in ${at.length === 1 ? 'beat' : 'beats'} ${where(at)}` : 'No beat shows this yet'}</T> : null}
              </View>); })}
            {canEdit && p.traits.length < LIMITS.traits && <Btn small onPress={addTrait}>Add a trait</Btn>}
          </View>
        </View>
      </View>
      <View style={{ gap: 12 }}><T kind="h2" accessibilityRole="header">How they change</T><View style={[s.cols, !two && { flexDirection: 'column' }]}>{ARC.map((x) => <View key={x[0]} style={[s.col, two && { flexBasis: 0 }]}>{box(x)}</View>)}</View></View>
      <View style={{ gap: 8 }}>
        <T kind="h2" accessibilityRole="header">Where we see them</T>
        {on.length ? <View style={s.wrap}>{on.map((x) => <Btn small key={x.beat.id} onPress={() => onBeat(x.beat.id)}>Beat {x.n}</Btn>)}</View> : <T kind="small">Not in a beat yet. Open a beat on the board and tick their name.</T>}
      </View>
      {canEdit && (sure ? <View style={{ gap: 8 }}><T>Take {personName(p)} out of the story? Their page goes too. Undo brings it back until you leave.</T><View style={{ flexDirection: 'row', gap: 8 }}><Btn onPress={() => { act(dropPerson(now, p.id), 'taking out the character'); onGone(); }}>Take them out</Btn><Btn quiet onPress={() => setSure(false)}>Keep them</Btn></View></View> : <Btn small quiet style={{ marginLeft: -12 }} onPress={() => setSure(true)}>Take this character out</Btn>)}
    </View>
  );
}
const grow = Platform.OS === 'web' ? { fieldSizing: 'content' } : null;
const s = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, cols: { flexDirection: 'row', gap: 20 }, col: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, gap: 16 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, maxWidth: 220, paddingLeft: 7, paddingRight: 13, borderRadius: 5, borderWidth: 1, borderColor: c.line }, whoText: { fontFamily: f.bold, fontSize: 14, color: c.fg, flexShrink: 1 },
  dot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, dotText: { fontFamily: f.bold, fontSize: 14, color: '#fff' },
  name: { fontFamily: f.display, fontSize: 34, lineHeight: 42, color: c.fg, paddingVertical: 4, paddingHorizontal: 0, borderBottomWidth: 1, borderBottomColor: c.line, outlineStyle: 'none' },
  words: { minHeight: 74, borderRadius: 5, borderWidth: 1, borderColor: c.line, backgroundColor: c.desk, color: c.fg, paddingHorizontal: 12, paddingVertical: 10, fontFamily: f.body, fontSize: 16, lineHeight: 23, textAlignVertical: 'top', outlineColor: c.gold, ...grow },
  x: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
});
