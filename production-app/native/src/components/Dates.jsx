// The dates board (module 'dates_board'): every date the film has, in lanes that a card moves along by itself as its day gets closer,
// or by how far along it is, or as a timeline with post-production on top. A tap opens the panel. On a Mac or iPad a card can be
// dragged; held for a moment first, with a finger. Days the app reads from somewhere else are shown here and changed where they live.
import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PAGES } from '../../../web/src/lib/pages.js';
import { patch } from '../lib/api';
import { countdown, dropOn, isDone, lanesOf, leadOf, monthsOf, postOf, titleOf } from '../lib/datesBoard';
import { todayIs, MONTHS } from '../lib/dates';
import { useAction, useLayout } from '../lib/hooks';
import { day, scheduleRows } from '../lib/schedule';
import { c, f } from '../theme';
import { useDrag } from './BoardLanes';
import { Pick } from './forms';
import { Icon } from './icons';
import { Lanes as Strip } from './Schedule';
import { Avatar, Btn, Choice, ErrorNote, Loading, T } from './ui';

const TONE = { bad: c.bad, warn: '#f2b66a', soon: c.gold, ok: c.ok, quiet: c.muted }; const web = Platform.OS === 'web';
const VIEWS = [['day', 'By day'], ['progress', 'By progress'], ['timeline', 'Timeline']]; const GAP = 10;

export default function Dates({ x }) {
  const { project, card, work, kept, changed } = x; const spot = `dates:${project.id}`; const { layout } = useLayout(); const a = useAction(); const [room, setRoom] = useState(0); const [look, setLook] = useState(kept[spot] ?? { view: 'day', page: '' }); const today = todayIs();
  if (!work.data) return work.error ? <><ErrorNote error={work.error} /><Btn onPress={work.reload}>Try again</Btn></> : <Loading />;
  const d = work.data; const set = (p) => { const n = { ...look, ...p }; kept[spot] = n; setLook(n); }; const cards = d.cards.filter((k) => !look.page || k.page === look.page); const wide = room >= 640;
  const save = (k, change) => a.run(async () => { await patch(`/api/dates/${k.id}`, change); changed(); }); const show = (k, more) => card.show({ id: k.id, ...more });
  const b = { x, d, by: look.view, today, wide, room, show, on: card.open?.id, canEdit: d.canEdit, busy: a.busy, save, finish: (k) => save(k, { state: isDone(k, today) ? 'todo' : 'done' }) };
  const steps = cards.some((k) => k.step); const post = !look.page || look.page === 'post';
  return (
    <View key="dates" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ gap: 16 }}>
      <View style={{ gap: 4 }}><T kind="title" accessibilityRole="header">Dates board</T><T>{leadOf(d.cards, today) || 'Nothing here yet. Add the first date, or set the days you shoot.'}</T></View>
      <View style={[s.bar, !wide && { gap: 10 }]}>
        <View style={wide ? { width: 330 } : { width: '100%' }}><Choice label="Show the dates" options={VIEWS} value={look.view} onChange={(view) => set({ view })} /></View>
        <Pick bare label="Part of the film" value={look.page} options={[['', 'The whole film'], ...PAGES.map((p) => [p.id, p.label])]} onChange={(page) => set({ page })} style={{ marginTop: 0, width: 168 }} />
        {d.canEdit && <Btn main onPress={() => card.show({ id: 'new', page: look.page })}>Add a date</Btn>}
      </View>
      {(d.canEdit || d.canSetDays) && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: -6, marginLeft: -12 }}>
        {d.canEdit && post && <Btn small quiet onPress={() => card.show({ id: 'post' })}>{!steps ? 'Plan post-production' : room >= 480 ? 'Change the post-production plan' : 'Post-production'}</Btn>}
        {d.canSetDays && <Btn small quiet onPress={() => card.show({ id: 'days' })}>{!d.days.shootStart ? 'Set the film\'s days' : room >= 480 ? 'Change the film\'s days' : 'The film\'s days'}</Btn>}
      </View>}
      <ErrorNote error={a.error ?? work.error} />
      {look.view === 'timeline' ? <Timeline b={b} cards={cards} post={post} narrow={layout === 'compact'} /> : room ? <Board key={look.view} b={b} by={look.view} lanes={lanesOf(cards, look.view, today)} /> : null}
    </View>
  );
}

/** One date. The edge is the colour of its page; the big words are how long is left. */
function DateCard({ b, d, ghost, held, hold, onPress }) {
  const [left, tone] = countdown(d, b.today); const done = isDone(d, b.today); const title = titleOf(d); const own = !d.auto; const tick = own && b.canEdit && !ghost;
  return (
    <View style={[s.card, b.on === d.id && s.on, held && { opacity: 0.35 }, ghost && s.ghost]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${left}${d.due ? `, ${day(d.due)}` : ''}`} accessibilityState={{ selected: b.on === d.id }} {...hold} onPress={onPress}
        style={({ hovered }) => [s.cardIn, { borderLeftColor: c[d.page] ?? c.line }, hovered && { backgroundColor: '#353129' }, web && { userSelect: 'none', cursor: hold && b.canEdit ? 'grab' : 'pointer' }]}>
        <Text maxFontSizeMultiplier={1.4} style={[s.left, tick && s.clear, { color: TONE[tone] }, (tone === 'quiet' || tone === 'ok') && { fontSize: 14.5, lineHeight: 19 }]}>{left}</Text>
        <Text numberOfLines={3} maxFontSizeMultiplier={1.4} style={[s.name, tick && s.clear, done && { color: c.muted }]}>{title}</Text>
        {(d.due || d.whoName || d.state === 'doing') && <View style={s.foot}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={s.on1}>{[d.due && (d.due.slice(0, 4) - b.today.slice(0, 4) <= 1 ? day(d.due).replace(/, \d+$/, '') : day(d.due)), b.by !== 'progress' && d.state === 'doing' && !done && 'under way'].filter(Boolean).join(', ')}</Text>{d.whoName ? <Avatar name={d.whoName} size={22} /> : null}
        </View>}
      </Pressable>
      {tick && <Pressable accessibilityRole="checkbox" accessibilityLabel={`${title} is done`} aria-checked={done} accessibilityState={{ checked: done, disabled: b.busy }} disabled={b.busy} onPress={() => b.finish(d)} style={s.tick}><View style={[s.ring, done && { backgroundColor: c.ok, borderColor: c.ok }]}>{done && <Icon name="done" size={15} color={c.desk} />}</View></Pressable>}
    </View>
  );
}

const EMPTY = { week: 'Nothing due this week.', month: 'Nothing due this month.', later: 'Nothing further out.', todo: 'Nothing waiting to start.', doing: 'Nothing under way.', done: 'Finished dates land here.' };
function Board({ b, by, lanes }) {
  const w = Math.max(208, (b.room - GAP * (lanes.length - 1)) / lanes.length); const step = w + GAP; const full = step * lanes.length - GAP; const box = useRef(null); const bar = useRef(null); const at = useRef({ x: 0, y: 0, sx: 0 }).current;
  const [held, setHeld] = useState(false); const [go, setGo] = useState(null); const live = useRef(null); const put = (n) => { live.current = n; setGo(n); }; const [all, setAll] = useState(false);
  const drag = useDrag({
    on: b.canEdit && b.wide, setHeld,
    begin: ({ d }) => { box.current?.measureInWindow?.((x, y) => { at.x = x; at.y = y; }); put({ d }); },
    move: (g) => { const n = live.current; if (!n) return; const x = g.x - at.x + at.sx; const i = Math.max(0, Math.min(lanes.length - 1, Math.floor(x / step))); put({ ...n, x: x - w / 2, y: g.y - at.y - 26, i, to: dropOn(n.d, lanes[i].id, b.today) }); },
    edge: (g) => { if (!g || full <= b.room) return; const by1 = g.x < at.x + 40 ? -12 : g.x > at.x + b.room - 40 ? 12 : 0; if (by1) bar.current?.scrollTo({ x: Math.max(0, Math.min(full - b.room, at.sx + by1)), animated: false }); },
    drop: (land) => { const n = live.current; put(null); if (!land || !n?.to) return; if (n.to.open) b.show(n.d, { pick: true }); else b.save(n.d, n.to); },
  });
  const cardsIn = (l) => { const some = l.id === 'done' && !all ? l.cards.slice(0, 6) : l.cards; return (
    <>
      {some.map((d) => <DateCard key={d.id} b={b} d={d} held={go?.d.id === d.id || held === d.id} hold={b.wide && !d.auto ? drag.hold({ id: d.id, d }) : undefined} onPress={b.wide ? drag.free(() => b.show(d)) : () => b.show(d)} />)}
      {some.length < l.cards.length && <Btn small quiet onPress={() => setAll(true)}>Show all {l.cards.length}</Btn>}
    </>); };
  if (!b.wide) return <View style={{ gap: 20 }}>{lanes.filter((l) => l.cards.length).map((l) => <View key={l.id} style={{ gap: 8 }}><Head l={l} />{cardsIn(l)}</View>)}</View>;
  return (
    <ScrollView ref={bar} horizontal scrollEnabled={!held && !go && full > b.room + 1} scrollEventThrottle={16} onScroll={(e) => { at.sx = e.nativeEvent.contentOffset.x; }} contentContainerStyle={{ flexGrow: 1 }}>
      <View ref={(n) => { box.current = n; drag.spot.current = n; }} {...drag.handlers} style={{ flexDirection: 'row', gap: GAP, minHeight: 320, width: full }}>
        {lanes.map((l, i) => (
          <View key={l.id} style={[s.lane, { width: w }, go && go.i === i && go.to && { backgroundColor: c.goldWash }]}>
            <Head l={l} />{cardsIn(l)}{!l.cards.length && <T kind="small" style={{ paddingHorizontal: 4 }}>{EMPTY[l.id]}</T>}
          </View>
        ))}
        {go?.x !== undefined && <View pointerEvents="none" style={{ position: 'absolute', left: go.x, top: go.y, width: w - 16, zIndex: 5 }}><DateCard b={b} d={go.d} ghost />{go.to?.open && <Text style={s.hint}>Let go to pick a new day</Text>}</View>}
      </View>
    </ScrollView>
  );
}
const Head = ({ l }) => <View style={s.head}><Text accessibilityRole="header" style={[s.headText, l.id === 'late' && { color: c.bad }]}>{l.name}</Text><Text style={s.count}>{l.cards.length}</Text></View>;

function Timeline({ b, cards, post, narrow }) {
  const plan = post ? postOf(b.d.cards, b.d.days) : null; const strip = plan?.set ? scheduleRows(plan.rows.map((r) => ({ key: r.id, name: r.name, color: r.card?.state === 'done' ? c.ok : c.post, press: r.card ? () => b.show(r.card) : undefined, clips: r.clip ? [{ ...r.clip, track: 'post', label: day(r.due).replace(/, \d+$/, '') }] : [] }))) : null;
  const months = monthsOf(cards, b.today); const none = cards.filter((d) => !d.due && !isDone(d, b.today));
  return (
    <View style={{ gap: 24 }}>
      {plan && (strip
        ? <View style={{ gap: 8 }}><T kind="h2" accessibilityRole="header">Post-production</T><View style={s.strip}><Strip rows={strip.rows} ticks={strip.ticks} today={strip.today} names={narrow ? 108 : 150} most={7} /></View>{plan.mixed.length > 0 && <T kind="small" color={TONE.warn}>{plan.mixed.join('. ')}. Check the order.</T>}</View>
        : <View style={{ gap: 4, maxWidth: 560 }}><T kind="h2" accessibilityRole="header">Post-production</T><T>Give the assembly cut, the edit, effects, color, sound and the final lock their days, and they line up here as a timeline.</T></View>)}
      <View style={{ maxWidth: 760, gap: 18 }}>
        {months.map((m) => (
          <View key={m.key}><T kind="h2" accessibilityRole="header" style={{ marginBottom: 2 }}>{MONTHS[Number(m.key.slice(5)) - 1]} {m.key.slice(0, 4)}</T>
            {m.rows.map(({ d, on, today }) => <View key={d.id}>{today && <Now day1={b.today} />}<Line b={b} d={d} on={on} /></View>)}</View>
        ))}
        {none.length > 0 && <View><T kind="h2" accessibilityRole="header" style={{ marginBottom: 2 }}>No day yet</T>{none.map((d) => <Line key={d.id} b={b} d={d} />)}</View>}
      </View>
    </View>
  );
}
const Now = ({ day1 }) => <View style={s.now}><View style={s.flag} /><Text style={s.nowText}>Today, {day(day1)}</Text><View style={{ flex: 1, height: 2, backgroundColor: c.gold }} /></View>;
function Line({ b, d, on }) {
  const [left, tone] = countdown(d, b.today); const done = isDone(d, b.today); const roomy = b.room >= 480;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${titleOf(d)}, ${on ? `${day(on)}, ` : ''}${left}`} onPress={() => b.show(d)} style={({ hovered }) => [s.line, b.on === d.id ? { backgroundColor: c.goldWash } : hovered && { backgroundColor: c.head }]}>
      <Text maxFontSizeMultiplier={1.3} style={s.num}>{on ? Number(on.slice(8)) : ''}</Text><View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: c[d.page] ?? c.line }} />
      <View style={{ flex: 1, minWidth: 0 }}><T kind="strong" color={done ? c.muted : undefined}>{titleOf(d)}</T>{!roomy && <T kind="small" color={TONE[tone]}>{left}</T>}</View>
      {roomy && <T color={TONE[tone]}>{left}</T>}{d.whoName ? <Avatar name={d.whoName} size={24} /> : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  lane: { backgroundColor: c.head, borderRadius: 6, padding: 8, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, paddingHorizontal: 4, paddingTop: 2 }, headText: { fontFamily: f.display, fontSize: 17, lineHeight: 22, color: c.fg }, count: { fontFamily: f.mid, fontSize: 13, color: c.muted },
  card: { borderRadius: 4, overflow: 'hidden' }, cardIn: { backgroundColor: c.raised, borderLeftWidth: 5, paddingLeft: 10, paddingRight: 10, paddingVertical: 9, gap: 2 },
  on: { outlineWidth: 2, outlineStyle: 'solid', outlineColor: c.gold }, ghost: { shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 10, overflow: 'visible' },
  clear: { marginRight: 36 }, left: { fontFamily: f.display, fontSize: 19, lineHeight: 23 }, name: { fontFamily: f.mid, fontSize: 14, lineHeight: 19, color: c.fg }, foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 22 }, on1: { fontFamily: f.body, fontSize: 12.5, color: c.muted, flex: 1 },
  tick: { position: 'absolute', right: 0, top: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, ring: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: c.faint, alignItems: 'center', justifyContent: 'center' },
  hint: { marginTop: 6, alignSelf: 'flex-start', fontFamily: f.mid, fontSize: 12.5, color: c.goldInk, backgroundColor: c.gold, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 4 },
  strip: { borderRadius: 4, overflow: 'hidden', borderWidth: 1, borderColor: c.line },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingVertical: 8, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: c.soft }, num: { width: 28, textAlign: 'right', fontFamily: f.display, fontSize: 20, color: c.fg },
  now: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }, flag: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.gold }, nowText: { fontFamily: f.bold, fontSize: 13, color: c.gold },
});
