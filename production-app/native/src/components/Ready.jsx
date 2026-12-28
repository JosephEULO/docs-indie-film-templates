// Get ready to shoot (module 'ready'): what's still open before the first day, then a tab for each part of it. What the film needs comes
// from the script, the schedule and the lists the studio already keeps. A job, a place or a prop opens in the panel beside this.
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as R from '../../../web/src/lib/ready.js';
import { get, put } from '../lib/api';
import { clock } from '../lib/calls';
import { todayIs } from '../lib/dates';
import { savedWord } from '../lib/draft';
import { useDraft, useLayout } from '../lib/hooks';
import { countdown, headsLine, makeReady, needLine, paperWord, placeLine, sceneWord, short, spotWord, standing, TABS, thingLine } from '../lib/ready';
import { span } from '../lib/schedule';
import { c, f } from '../theme';
import { Fold, Tag } from './CastParts';
import { Check } from './forms';
import { Icon } from './icons';
import { Clash, useOpen } from './Plan';
import { Avatar, Btn, ErrorNote, Field, Loading, T } from './ui';

/** Kept where the project keeps things, so the screen and the panel beside it hold the same sheet. */
export const readyFor = (x) => (x.kept[`ready:${x.project.id}`] ??= makeReady(x.project.id, { get, put }));
export const useReadyBeside = (x) => { const p = readyFor(x); return { ...useDraft(p.d), ...p }; };

export default function Ready({ x }) {
  const p = useOpen(readyFor(x)); const { layout } = useLayout(); const [wide, setWide] = useState(0); const scroll = useRef(null); const strip = useRef(null); const ats = useRef({}); const { now, all, ui } = p;
  const at = ui.tab ?? 'left'; useEffect(() => { strip.current?.scrollTo({ x: Math.max((ats.current[at] ?? 0) - 60, 0), animated: true }); }, [at, wide]);   // the tab you're on stays in view when they don't all fit
  if (!now || !all) return p.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={p.error} /><Btn onPress={p.d.reload}>Try again</Btn></View> : <Loading />;
  const phone = layout === 'compact'; const pad = phone ? 16 : 20; const tab = at; const go = (id) => { x.card.show(null); p.d.look({ tab: id }); scroll.current?.scrollTo({ y: 0, animated: false }); }; const parts = { x, p, now, all, go, roomy: Math.min(wide, 980) - pad * 2 >= 560 };
  const Tab = { left: Left, crew: Crew, rehearsals: Rehearsals, places: Places, things: Things, papers: Papers, food: Food }[tab];
  return (
    <View key="ready" onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ flex: 1 }}>
      <View style={[s.bar, { paddingHorizontal: pad - 12 }]}>
        <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: 2, alignItems: 'center' }}><View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 2 }}>{TABS.map(([id, label]) => <Pressable key={id} onLayout={(e) => { ats.current[id] = e.nativeEvent.layout.x; }} accessibilityRole="tab" aria-selected={tab === id} accessibilityState={{ selected: tab === id }} onPress={() => go(id)} style={({ hovered }) => [s.tab, hovered && { backgroundColor: c.raised }, tab === id && { backgroundColor: c.goldWash }]}><Text maxFontSizeMultiplier={1.3} style={[s.tabText, tab === id && { color: c.gold }]}>{label}</Text></Pressable>)}</View></ScrollView>
        {ui.undo ? <Pressable accessibilityRole="button" accessibilityLabel={`Undo ${ui.undo}`} onPress={p.undo} style={({ hovered }) => [s.undo, hovered && { backgroundColor: c.raised }]}><Icon name="undo" size={18} color={c.muted} /></Pressable> : null}
        {(wide >= 640 || ui.clash) && <T kind="small" accessibilityLiveRegion="polite" style={{ minWidth: 48 }}>{ui.clash ? 'Not saved' : savedWord(p)}</T>}
      </View>
      {wide > 0 && (
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 8, paddingBottom: 48 }}>
          <View style={{ width: '100%', maxWidth: 940, gap: 20 }}>
            {p.saveError && !ui.clash && <View style={s.line}><T color={c.bad} style={{ flexShrink: 1 }}>{p.saveError.message}</T><Btn small onPress={p.d.save}>Try again</Btn></View>}
            {ui.clash && <Clash clash={ui.clash} settle={p.settle} names={R.NAMES} own={['diets']} />}
            <Tab {...parts} />
          </View>
        </ScrollView>
      )}
    </View>
  );
}
const Top = ({ title, say, children }) => <View style={s.top}><View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260, gap: 2 }}><T kind="title" accessibilityRole="header">{title}</T>{say ? <T kind="small" style={{ maxWidth: 600 }}>{say}</T> : null}</View>{children}</View>;
/** One line that opens something: what it is, what's known, and where it stands. */
function Row({ x, open, face, title, say, more, tag, roomy, label }) {
  const { card } = x; const on = card.open?.kind === open.kind && card.open.id === open.id;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label && [label, tag?.[0]].filter(Boolean).join('. ')} onPress={() => card.show(open)} style={({ hovered }) => [s.row, on ? { backgroundColor: c.goldWash } : hovered && { backgroundColor: c.head }]}>
      {face}<View style={{ flex: 1.2, minWidth: 0 }}><T kind="strong">{title}</T>{say ? <T kind="small">{say}</T> : null}{!roomy && more ? <T kind="small" color={c.fg}>{more}</T> : null}{!roomy && tag ? <View style={{ marginTop: 3 }}><Tag tone={tag[1]}>{tag[0]}</Tag></View> : null}</View>
      {roomy && <View style={{ flex: 1, minWidth: 0 }}>{more ? <T numberOfLines={2}>{more}</T> : null}{tag ? <Tag tone={tag[1]}>{tag[0]}</Tag> : null}</View>}
    </Pressable>
  );
}

function Left({ x, all, now, go }) {
  const { dates, rows } = R.leftOf(now, all); const today = todayIs(); const done = rows.filter((r) => r.done).length;
  return (
    <>
      <View style={{ gap: 4 }}><T kind="title" accessibilityRole="header">{countdown(dates.start, today) || 'Pick your shoot dates first'}</T><T style={{ maxWidth: 600 }}>{dates.start ? `The shoot is ${span(dates.start, dates.end)}. ${done === rows.length ? 'Everything here is done.' : 'Nothing here stops you. It\'s what\'s still open.'}` : 'Your crew, your actors and the owners of your places all need to know when. Then come back here.'}</T>
        {!dates.start && (x.has('schedule') || x.has('settings')) ? <Btn main style={{ marginTop: 8 }} onPress={() => x.go(x.has('schedule') ? 'schedule' : 'settings')}>{x.has('schedule') ? 'Open the schedule' : 'Set the dates'}</Btn> : null}</View>
      <View>{rows.map((r) => (
        <Pressable key={r.id} accessibilityRole="button" accessibilityLabel={`${r.name}. ${r.of ? `${r.n} of ${r.of} done. ` : ''}${r.say}`} onPress={() => (r.tab === 'cast' ? x.go('cast') : go(r.tab))} style={({ hovered }) => [s.part, hovered && { backgroundColor: c.head }]}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}><T kind="h2" style={{ flex: 1 }}>{r.name}</T>{r.of > 0 && <Text maxFontSizeMultiplier={1.4} style={[s.count, r.done && { color: c.ok }]}>{r.done ? 'Done' : `${r.n} of ${r.of}`}</Text>}</View>
          {r.of > 0 && <View accessible={false} style={s.track}><View style={{ width: `${(r.n / r.of) * 100}%`, backgroundColor: r.done ? c.ok : c.gold }} /></View>}
          <T kind="small">{r.say}</T>
        </Pressable>))}</View>
    </>
  );
}

const Empty = ({ size = 40 }) => <View style={[s.empty, { width: size, height: size }]}><Icon name="plus" size={16} color={c.faint} /></View>;
function Crew({ x, p, now, all, roomy }) {
  const jobs = R.jobsOf(now, all); const { start, end } = R.datesOf(all); const skipped = jobs.filter((j) => j.skip); const add = () => { const j = R.blank('crew', { job: 'New job' }); p.act({ crew: [...now.crew, j] }, 'adding a job'); x.card.show({ kind: 'job', id: j.id }); };
  return (
    <>
      <Top title="Crew" say={`One person can do several of these, and an empty one never holds you up.${start ? ` You're asking for ${span(start, end)}.` : ' Set the shoot dates before you ask anyone, so they can say if they\'re free.'}`}><Btn onPress={add}>Add a job</Btn></Top>
      {R.GROUPS.map(([id, label]) => { const list = jobs.filter((j) => j.group === id && !j.skip); return list.length > 0 && (
        <View key={id}><T kind="h2" accessibilityRole="header" style={{ marginBottom: 4 }}>{label}</T>
          {list.map((j) => <Row key={j.id} x={x} roomy={roomy} open={{ kind: 'job', id: j.id }} label={[j.name, j.person?.name].filter(Boolean).join('. ')} face={j.person ? <Avatar name={j.person.name || '?'} size={40} /> : <Empty />} title={j.name} say={j.why} more={j.person ? j.person.name || 'No name yet' : ''} tag={j.person ? standing(j) : ['Nobody yet', '']} />)}</View>); })}
      {skipped.length > 0 && <Fold title="Not on this film" lead={skipped.map((j) => j.name).join(', ')}>{skipped.map((j) => <View key={j.id} style={s.skip}><T style={{ flex: 1 }}>{j.name}</T><Btn small quiet accessibilityLabel={`Bring back ${j.name}`} onPress={() => p.act(j.group === 'own' ? R.setIn(now, 'crew', j.id, { skip: false }) : R.dropIn(now, 'crew', j.id), `bringing back ${j.name.toLowerCase()}`)}>Bring it back</Btn></View>)}</Fold>}
    </>
  );
}

function Rehearsals({ x, p, now, all, roomy }) {
  const list = R.inOrder(now.rehearsals); const add = (more) => { const r = R.blank('rehearsals', more); p.act({ rehearsals: [...now.rehearsals, r] }, 'planning a rehearsal'); x.card.show({ kind: 'rehearsal', id: r.id }); };
  const face = (r) => <View style={s.date}>{r.on ? <><T kind="small" style={{ lineHeight: 14 }}>{short(r.on).split(' ')[0]}</T><T kind="h2" style={{ lineHeight: 22 }}>{short(r.on).split(' ')[1]}</T></> : <Icon name="plus" size={16} color={c.faint} />}</View>;
  return (
    <>
      <Top title="Rehearsals" say="Face to face is best. A video call works for the director and one actor going through a scene.">{list.length > 0 && <Btn main onPress={() => add()}>Plan a rehearsal</Btn>}</Top>
      {list.length ? <View>{list.map((r) => { const w = R.watchRehearsal(r, all).filter((t) => t.startsWith('This is')); return <Row key={r.id} x={x} roomy={roomy} open={{ kind: 'rehearsal', id: r.id }} face={face(r)} title={r.who.length ? r.who.join(', ') : 'Nobody picked yet'} say={[r.at !== null && clock(r.at), r.online ? 'Video call' : r.where].filter(Boolean).join(', ')} more={sceneWord(r.scenes)} tag={r.done ? ['Held', 'ok'] : w.length ? [w[0], 'warn'] : null} />; })}</View>
        : <View style={s.line}><Btn main onPress={() => add()}>Meet in person</Btn><Btn onPress={() => add({ online: true })}>One on one, by video</Btn></View>}
    </>
  );
}

function Places({ x, p, now, all, roomy }) {
  const list = R.placesOf(now, all); const add = () => { const n = R.blank('spots'); p.act({ spots: [...now.spots, n] }, 'adding a place'); x.card.show({ kind: 'spot', id: n.id }); };
  return (
    <>
      <Top title="Places" say={list.some((q) => q.id) ? 'Every place in the script. Find one or two for each, ask, then lock the one you\'ll use.' : 'Places come from the script\'s scene headings, once it\'s in Script & Breakdown. You can add your own too.'}><Btn onPress={add}>Add a place</Btn></Top>
      <View>{list.map((q) => { const best = q.locked ?? q.spots.find((n) => n.state === 'asked') ?? q.spots[0]; return q.id ? <Row key={q.id} x={x} roomy={roomy} open={{ kind: 'place', id: q.id }} face={<Pin state={best?.state} />} title={q.name} say={placeLine(q)} more={best ? `${best.name || 'No name yet'}${q.spots.length > 1 ? ` and ${q.spots.length - 1} more` : ''}` : ''} tag={best ? spotWord(best) : ['Nothing found yet', '']} />
        : <View key="own" style={{ marginTop: 16 }}><T kind="h2" accessibilityRole="header">{q.name}</T>{q.spots.map((n) => <Row key={n.id} x={x} roomy={roomy} open={{ kind: 'spot', id: n.id }} face={<Pin state={n.state} />} title={n.name || 'No name yet'} say={n.address} tag={spotWord(n)} />)}</View>; })}</View>
    </>
  );
}
const Pin = ({ state }) => <View style={[s.pin, state === 'locked' && { borderColor: c.ok, backgroundColor: 'rgba(123,211,160,.14)' }, state === 'asked' && { borderColor: '#f2b66a' }]}>{state === 'locked' ? <Icon name="done" size={18} color={c.ok} /> : <View style={[s.dot, { backgroundColor: state === 'asked' ? '#f2b66a' : c.faint }]} />}</View>;

function Things({ x, p, now, all, roomy }) {
  const list = R.thingsOf(now, all); const open = list.filter((t) => !t.settled).length; const add = () => { const t = R.blank('things', { kind: 'props' }); p.act({ things: [...now.things, t] }, 'adding something'); x.card.show({ kind: 'thing', id: t.id }); };
  const tick = (t) => p.act(R.setIn(p.d.get().now, 'things', t.id, { got: !t.a.got, name: t.name, kind: t.kind }), t.a.got ? `unticking ${t.name || 'something'}` : `ticking off ${t.name || 'something'}`);
  return (
    <>
      <Top title="Things" say={`From the breakdown, with a basic set of equipment. ${open ? `Say where ${open === 1 ? 'the last one comes' : `${open} of them come`} from, then` : 'Every one has somewhere to come from. Now'} tick each one off when it's in your hands.`}><Btn onPress={add}>Add something</Btn></Top>
      {R.KINDS.map(([kind, label]) => { const group = list.filter((t) => t.kind === kind); return group.length > 0 && (
        <View key={kind}><T kind="h2" accessibilityRole="header" style={{ marginBottom: 4 }}>{label}</T>
          {group.map((t) => (
            <View key={t.id} style={{ flexDirection: 'row', alignItems: 'stretch', borderTopWidth: 1, borderTopColor: c.soft }}>
              <Pressable accessibilityRole="checkbox" aria-checked={t.a.got} accessibilityState={{ checked: t.a.got }} accessibilityLabel={`${t.name || 'This'}, in your hands`} onPress={() => tick(t)} style={s.tickBox}><View style={[s.tick, t.a.got && { backgroundColor: c.gold, borderColor: c.gold }]}>{t.a.got && <Icon name="done" size={16} color={c.goldInk} />}</View></Pressable>
              <View style={{ flex: 1 }}><Row x={x} roomy={roomy} open={{ kind: 'thing', id: t.id }} title={t.name || 'No name yet'} say={needLine(t)} more={thingLine(t)} tag={!t.settled && !t.a.got ? [t.have.length ? 'Could do' : 'To find', t.have.length ? 'info' : 'warn'] : null} /></View>
            </View>))}</View>); })}
    </>
  );
}

function Papers({ x, p, now, all, roomy }) {
  const list = R.papersOf(now, all); const add = () => { const n = R.blank('papers', { name: 'New paper' }); p.act({ papers: [...now.papers, n] }, 'adding a paper'); x.card.show({ kind: 'paper', id: n.id }); };
  return (
    <>
      <Top title="Paperwork" say="What to have before the first day. The app keeps track of it. It doesn't write releases, so use the ones your lawyer approved."><Btn onPress={add}>Add a paper</Btn></Top>
      <View>{list.map((q) => <Row key={q.id} x={x} roomy={roomy} open={{ kind: 'paper', id: q.id }} title={q.name} say={q.why} more={[q.cot && 'In Chain of Title', q.a.until && `Good until ${short(q.a.until)}`].filter(Boolean).join('. ')} tag={q.later && !q.state ? ['Can wait', ''] : paperWord(q)} />)}</View>
      {!list.some((q) => q.id.startsWith('rel|')) && <T kind="small">A location release shows up here for each place you lock.</T>}
    </>
  );
}

function Food({ x, p, now, all }) {
  const meals = R.mealsOf(now, all); const set = (id, more) => p.d.change((n) => R.setIn(n, 'food', id, more));
  return (
    <>
      <Top title="Food" say="It can be the last thing you set up. Plan a hot meal no more than six hours after everyone's call time." />
      <Field label="What people can't eat" value={now.diets} maxLength={R.LIMITS.diets} multiline placeholder="2 vegetarian, 1 no nuts" hint="Numbers, not names." onChangeText={(diets) => p.d.change({ diets })} style={{ marginTop: 0, maxWidth: 560 }} />
      {!meals.length && <View style={{ gap: 10 }}><T style={{ maxWidth: 560 }}>Once the scenes are on shoot days, each day shows here with how many people eat.</T>{x.has('schedule') && <Btn onPress={() => x.go('schedule')}>Open the schedule</Btn>}</View>}
      {meals.map((m) => (
        <View key={m.id} style={s.meal}><View style={{ gap: 1 }}><T kind="h2">{m.date ? short(m.date) : `Day ${m.n}`}</T><T kind="small">{headsLine(m)}</T></View>
          <Field label="Who's bringing what" value={m.a.plan} maxLength={300} placeholder="Coffee at call, sandwiches at one" onChangeText={(plan) => set(m.id, { plan })} style={{ marginTop: 0 }} />
          <Check label="It's set" on={m.a.ok} onChange={(ok) => p.act(R.setIn(p.d.get().now, 'food', m.id, { ok }), ok ? 'setting a meal' : 'opening a meal again')} /></View>))}
    </>
  );
}

const s = StyleSheet.create({
  bar: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 12 }, tab: { minHeight: 40, paddingHorizontal: 12, borderRadius: 5, justifyContent: 'center' }, tabText: { fontFamily: f.mid, fontSize: 14, color: c.fg }, undo: { width: 36, height: 44, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }, top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 9, paddingHorizontal: 8, borderTopWidth: 1, borderTopColor: c.soft }, empty: { borderRadius: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line, alignItems: 'center', justifyContent: 'center' },
  part: { gap: 6, paddingVertical: 13, paddingHorizontal: 8, borderTopWidth: 1, borderTopColor: c.soft }, count: { fontFamily: f.mid, fontSize: 14, color: c.muted, fontVariant: ['tabular-nums'] }, track: { height: 4, flexDirection: 'row', backgroundColor: c.soft },
  skip: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }, date: { width: 44, height: 44, borderRadius: 5, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' },
  pin: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }, dot: { width: 8, height: 8, borderRadius: 4 },
  tickBox: { width: 40, minHeight: 64, alignItems: 'center', justifyContent: 'center' }, tick: { width: 22, height: 22, borderRadius: 5, borderWidth: 1, borderColor: c.faint, alignItems: 'center', justifyContent: 'center' }, meal: { gap: 10, paddingTop: 14, borderTopWidth: 1, borderTopColor: c.soft, maxWidth: 560 },
});
