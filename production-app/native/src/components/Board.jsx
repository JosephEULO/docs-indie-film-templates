// The story board (module 'story_board'): the beats as cards with a row for each story, the timeline under them, and a page for each
// character. It's the same plan as the logline and beats, so a beat moved here has moved there too. On a phone the board is a list
// under a thin timeline, and the full timeline has a tab of its own.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { addBeat, addStory, LETTERS, storiesFit } from '../../../web/src/lib/storyBoard.js';
import { useBoard } from '../lib/board';
import { useLayout } from '../lib/hooks';
import { savedWord } from '../lib/draft';
import { c, f } from '../theme';
import Lanes, { List, PARK } from './BoardLanes';
import Characters from './Characters';
import { Pick } from './forms';
import { Icon } from './icons';
import { Clash, usePlan, WithStory } from './Plan';
import Timeline, { long } from './Timeline';
import { Btn, Choice, ErrorNote, Loading, T } from './ui';

export const ProjectBoard = ({ x }) => <WithStory x={x} title="Story board">{(id) => <OnProject key={id} id={id} x={x} />}</WithStory>;
function OnProject({ id, x }) {
  const p = usePlan(id, x.kept); const router = useRouter(); const open = x.card.open;
  // Coming from a beat beside the script, the board opens on it.
  useEffect(() => { const at = x.kept.boardAt; if (at) { delete x.kept.boardAt; x.card.show({ id: at, plan: id }); } }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  return <Board p={p} sel={open?.id} pick={(o) => x.card.show(o && { ...o, plan: id })} onPlan={x.has('plan') ? () => router.navigate(x.to('plan')) : null} />;
}

const fits = (n) => (n === 1 ? 'one story, the A story' : n === 2 ? 'two stories, A and B' : 'A, B and C, and maybe D');
export default function Board({ p, sel, pick, onPlan }) {
  const b = useBoard(p); const { layout, height } = useLayout(); const [row, setRow] = useState(''); const phone = layout === 'compact'; const small = phone || layout === 'short';
  const inTimeline = b?.view === 'timeline' && !small; useEffect(() => { if (inTimeline) p.d.look({ view: 'board' }); }, [inTimeline]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!b) return p.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={p.error} /><Btn onPress={p.d.reload}>Try again</Btn></View> : <Loading />;
  const { now, lay, canEdit, look } = b; const view = inTimeline ? 'board' : b.view; const pad = phone ? 14 : 16; const { clash } = p.ui; const none = !now.beats.length;
  const fit = storiesFit(now); const crowded = canEdit && fit && now.stories.length > fit && !b.kept; const series = now.type === 'Series' && now.episodes > 0;
  const tight = layout === 'two-pane' && Boolean(sel);   // a card's panel has half the screen, so the board keeps the rest for its rows
  const n = b.beats.length; const count = `${n} ${n === 1 ? 'beat' : 'beats'}`;
  const say = !n ? (b.ep ? `Episode ${b.ep} has no beats yet` : 'No beats yet') : lay.over ? `${count}, running ${long(lay.over)} over` : lay.more ? `${count}, with room for about ${lay.more} more` : count;
  const first = () => { const r = addBeat(now, { ep: b.ep, row: now.stories[0]?.id ?? '' }); b.act(r.change, 'adding the beat'); pick({ id: r.id, fresh: true }); };
  const tab = (id, label) => <Pressable key={id} accessibilityRole="tab" aria-selected={view === id} accessibilityState={{ selected: view === id }} onPress={() => { look({ view: id }); if (id === 'people') pick(null); }} style={({ hovered }) => [s.tab, hovered && { backgroundColor: c.raised }, view === id && { backgroundColor: c.goldWash }]}><Text maxFontSizeMultiplier={1.3} style={[s.tabText, view === id && { color: c.gold }]}>{label}</Text></Pressable>;
  const top = (
    <View style={[s.top, { paddingHorizontal: pad - 8 }]}>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 2 }}>{tab('board', 'Board')}{small && tab('timeline', 'Timeline')}{tab('people', 'Characters')}</View>
      <View style={{ flex: 1 }} />
      {canEdit && <Pressable accessibilityRole="button" accessibilityLabel={b.undoSay ? `Undo ${b.undoSay}` : 'Nothing to undo'} accessibilityState={{ disabled: !b.undoSay }} disabled={!b.undoSay} onPress={() => b.undo()} style={({ hovered }) => [s.undo, hovered && { backgroundColor: c.raised }, !b.undoSay && { opacity: 0.35 }]}><Icon name="undo" size={18} color={c.fg} />{!small && <Text maxFontSizeMultiplier={1.3} style={s.tabText}>Undo</Text>}</Pressable>}
      {canEdit && <T kind="small" accessibilityLiveRegion="polite" style={{ minWidth: 44 }}>{clash ? 'Not saved' : savedWord(p)}</T>}
    </View>
  );
  const order = n > 1 ? <Choice wrap label="Which order" value={b.order} onChange={(x) => look({ order: x })} options={[['seen', 'As we see it'], ['happened', 'As it happened']]} /> : null;
  const which = series ? <Pick bare label="Which part of the series" value={b.ep ?? 0} onChange={(x) => { look({ ep: x || null }); pick(null); }} options={[[0, 'The whole season'], ...Array.from({ length: now.episodes }, (_, i) => [i + 1, `Episode ${i + 1}`])]} style={{ marginTop: 0, width: 190 }} /> : null;
  // On a small screen the cards come first, so this waits under them.
  const crowdNote = crowded && !tight && b.order !== 'happened' ? <View style={s.note}><T kind="small" style={{ flexShrink: 1 }}>At this length there's usually time for {fits(fit)}. You have {now.stories.length}.{height < 760 && !small ? '' : ' Park what can wait, or keep them if it works.'}</T><Btn small onPress={() => look({ kept: true })}>Keep them</Btn></View> : null;
  const notes = (
    <>
      {p.saveError && !clash && <View style={s.note}><T color={c.bad} style={{ flexShrink: 1 }}>{p.saveError.message}</T><Btn small onPress={p.d.save}>Try again</Btn></View>}
      {clash && <Clash clash={clash} settle={p.settle} />}
      {b.bad.slice(0, 2).map((x) => <Pressable key={x.link} accessibilityRole="button" onPress={() => pick({ id: x.beats[0] })} style={s.note}><View style={s.bang}><Text style={s.bangText}>!</Text></View><T style={{ flexShrink: 1 }}>{x.say}{b.bad.length > 2 && x === b.bad[1] ? ` There ${b.bad.length === 3 ? 'is 1 more' : `are ${b.bad.length - 2} more`}.` : ''}</T></Pressable>)}
      {b.order === 'happened' && n > 1 && <T kind="small">Moving a card here changes what happened first, not the script.</T>}
      {!small && crowdNote}
    </>
  );
  const add = canEdit && now.stories.length < 8 ? <Btn small onPress={() => { const r = addStory(now); b.act(r.change, 'adding the story'); pick({ id: r.id, kind: 'story', fresh: true }); }}>{now.stories.length ? `Add a ${LETTERS[now.stories.length]} story` : 'Make this the A story'}</Btn> : null;
  const facts = <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}><T kind="small" style={{ flexGrow: 1, flexShrink: 1 }}>{say}</T>{!phone && !tight && add}{which}{order}</View>;
  const start = (
    <View style={{ gap: 10, alignItems: 'flex-start', maxWidth: 540 }}>
      <T kind="title" accessibilityRole="header">{b.ep ? `Episode ${b.ep}` : 'Story board'}</T><T>Each beat is a card. Give each story its own row and you can see where one goes quiet and where they cross.</T>
      {canEdit && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><Btn main onPress={first}>Write the first beat</Btn>{onPlan && none && <Btn onPress={onPlan}>Start with the logline</Btn>}{!now.people.length && <Btn onPress={() => look({ view: 'people' })}>Start with a character</Btn>}</View>}
    </View>
  );

  if (view === 'people') return <View style={{ flex: 1 }}>{top}<Characters b={b} onBeat={(id) => { look({ view: 'board' }); pick({ id }); }} /></View>;
  if (!n && !b.parked.length) return <View style={{ flex: 1 }}>{top}<ScrollView contentContainerStyle={{ padding: pad, gap: 14 }}>{which}{notes}{start}</ScrollView></View>;
  if (view === 'timeline') return <View style={{ flex: 1 }}>{top}<ScrollView contentContainerStyle={{ paddingBottom: 24 }}><View style={{ padding: pad, gap: 10 }}>{facts}{notes}</View><Timeline b={b} sel={sel} pick={pick} />{crowdNote && <View style={{ padding: pad }}>{crowdNote}</View>}</ScrollView></View>;
  if (phone) {
    const chips = [['', 'All'], ...now.stories.map((x, i) => [x.id, x.name ? `${LETTERS[i]}, ${x.name}` : `${LETTERS[i]} story`]), ...(b.parked.length ? [[PARK, `Parked ${b.parked.length}`]] : [])]; const at = chips.some(([v]) => v === row) ? row : '';
    return (
      <View style={{ flex: 1 }}>
        {top}
        <View style={{ paddingHorizontal: pad, paddingBottom: 6 }}><Timeline thin b={b} sel={sel} pick={pick} /></View>
        <List b={b} sel={sel} pick={pick} row={at}
          head={<View style={{ gap: 10, paddingTop: 4 }}>{facts}{notes}{chips.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -pad }} contentContainerStyle={{ paddingHorizontal: pad, gap: 6 }}>{chips.map(([v, l]) => <Pressable key={v} accessibilityRole="radio" aria-checked={v === at} accessibilityState={{ checked: v === at }} onPress={() => setRow(v)} style={[s.chip, v === at && { backgroundColor: c.goldWash, borderColor: c.gold }]}><Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[s.tabText, v === at && { color: c.gold }]}>{l}</Text></Pressable>)}</ScrollView>}</View>}
          foot={canEdit && at !== PARK ? <View style={{ gap: 14 }}><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><Btn small onPress={() => { const last = b.beats.filter((x) => !at || x.in?.includes(at)).at(-1); const r = addBeat(now, { after: last?.id ?? '', row: at || undefined, ep: b.ep }); b.act(r.change, 'adding the beat'); pick({ id: r.id, fresh: true }); }}>Add a beat</Btn>{add}{at && at !== PARK ? <Btn small onPress={() => pick({ id: at, kind: 'story' })}>About this story</Btn> : null}</View>{crowdNote}</View> : null} />
      </View>
    );
  }
  return (
    <View style={{ flex: 1 }}>
      {top}
      <View style={{ paddingHorizontal: pad, paddingBottom: 8, gap: 8 }}>{layout === 'short' ? null : facts}{notes}</View>
      <View style={{ flex: 1, minHeight: 120 }}><Lanes key={b.ep ?? 0} b={b} sel={sel} pick={pick} /></View>
      {layout !== 'short' && <View style={{ borderTopWidth: 2, borderTopColor: c.desk }}><Timeline b={b} sel={sel} pick={pick} maxHeight={Math.max(120, Math.round(height * (layout === 'wide' ? 0.34 : 0.3)))} /></View>}
    </View>
  );
}
const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, paddingRight: 14 }, tab: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 5 }, tabText: { fontFamily: f.mid, fontSize: 13.5, color: c.fg },
  undo: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, minWidth: 38, justifyContent: 'center', paddingHorizontal: 9, borderRadius: 5 },
  note: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }, bang: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#a3231b', alignItems: 'center', justifyContent: 'center' }, bangText: { fontFamily: f.bold, fontSize: 13, color: '#fff' },
  chip: { minHeight: 38, maxWidth: 220, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 5, borderWidth: 1, borderColor: c.line },
});
