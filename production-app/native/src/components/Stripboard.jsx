// The shooting schedule (module 'schedule'): the scenes as colored strips, a group for each shoot day, running down the page on every
// screen size. A strip is dragged to another day, or moved from its panel. The other view says who works on which day.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { datesFrom, moveScene, NAMES, planDays, redate, spanOf, WEEK, whoWorks } from '../../../web/src/lib/shootPlan.js';
import { get, post, put } from '../lib/api';
import { many } from '../lib/calls';
import { savedWord } from '../lib/draft';
import { useAction, useDraft, useLayout } from '../lib/hooks';
import { pagesOf } from '../lib/scenes';
import { span } from '../lib/schedule';
import { boardOf, dateOf, dropAt, lengthOf, lineOf, makeShoot, newDayId, rowsFor } from '../lib/shoot';
import { c, f, paper } from '../theme';
import { useDrag } from './BoardLanes';
import { DayField, Pick } from './forms';
import { Icon } from './icons';
import { Clash, useOpen } from './Plan';
import { Btn, ErrorNote, Loading, T } from './ui';

const web = Platform.OS === 'web'; const PACE = Array.from({ length: 12 }, (_, i) => [(i + 1) * 8, `${i + 1} page${i ? 's' : ''}`]);
/** Kept where the project keeps things, so the board and the panel beside it hold the same schedule. */
const shootFor = (x) => (x.kept[`shoot:${x.project.id}`] ??= makeShoot(x.project.id, { get, put }));
export const useShootBeside = (x) => { const p = shootFor(x); return { ...useDraft(p.d), ...p }; };
export const useBoardOf = (p) => useMemo(() => (p.now ? boardOf(p.now, p.all.scenes) : null), [p.now, p.all]);

export default function Stripboard({ x }) {
  const p = useOpen(shootFor(x)); const { layout } = useLayout(); const [room, setRoom] = useState(0); const b = useBoardOf(p); const { now, all, ui } = p; const phone = layout === 'compact'; const pad = phone ? 12 : 20;
  if (!now) return p.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={p.error} /><Btn onPress={p.d.reload}>Try again</Btn></View> : <Loading />;
  const { tab = 'strips', clash } = ui; const { canEdit } = all; const go = (id) => p.d.look({ tab: id }); const has = now.days.length > 0;
  const head = <Head p={p} b={b} x={x} phone={phone} />;
  return (
    <View key="shoot" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ flex: 1 }}>
      <View style={[s.top, { paddingHorizontal: pad - 8 }]}>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 2 }}>{[['strips', 'Strips'], ['who', 'Who works when']].map(([id, label]) => <Pressable key={id} accessibilityRole="tab" aria-selected={tab === id} accessibilityState={{ selected: tab === id }} onPress={() => go(id)} style={({ hovered }) => [s.tab, hovered && { backgroundColor: c.raised }, tab === id && { backgroundColor: c.goldWash }]}><Text maxFontSizeMultiplier={1.3} style={[s.tabText, tab === id && { color: c.gold }]}>{label}</Text></Pressable>)}</View>
        <View style={{ flex: 1 }} />
        {canEdit && ui.undo ? <Pressable accessibilityRole="button" accessibilityLabel={`Undo ${ui.undo}`} onPress={p.undo} style={({ hovered }) => [s.undo, hovered && { backgroundColor: c.raised }]}><Icon name="undo" size={18} color={c.muted} />{!phone && <Text style={[s.tabText, { color: c.muted }]}>Undo</Text>}</Pressable> : null}
        {canEdit && has && <T kind="small" accessibilityLiveRegion="polite" style={{ minWidth: 44 }}>{clash ? 'Not saved' : savedWord(p)}</T>}
      </View>
      {room > 0 && (tab === 'who'
        ? <ScrollView contentContainerStyle={{ padding: pad, paddingTop: 8, paddingBottom: 48 }}><Who b={b} canPick={(n) => x.card.show({ id: n, kind: 'day' })} /></ScrollView>
        : <Strips p={p} b={b} canEdit={canEdit} width={Math.min(room, 1100) - pad * 2} pad={pad} sel={x.card.open?.id} pick={x.card.show} head={head} />)}
    </View>
  );
}

function Head({ p, b, x, phone }) {
  const { now, all, ui } = p; const { canEdit, scenes } = all; const has = now.days.length > 0; const a = useAction(); const [open, setOpen] = useState(false); const [first, setFirst] = useState(now.days[0]?.date || all.dates.start || ''); const real = b.days.reduce((n, d) => n + d.list.length, 0) + b.loose.length;
  const start = now.days[0]?.date || first; const span1 = spanOf(now.days.filter((d) => d.scenes.length));
  const suggest = () => { const days = redate(planDays(scenes, now).map((list) => ({ id: newDayId(), date: '', note: '', scenes: list })), start, now.off); p.act({ days }, 'suggesting an order'); x.card.show(null); setOpen(false); };
  const setStart = (d) => { setFirst(d); if (has) p.act({ days: redate(now.days, d, now.off) }, 'changing the first day'); };
  const setOff = (n) => { const off = now.off.includes(n) ? now.off.filter((k) => k !== n) : [...now.off, n].sort(); if (off.length > 6) return; p.act({ off, ...(has && now.days[0].date ? { days: redate(now.days, datesFrom(now.days[0].date, 1, off)[0], off) } : {}) }, 'changing the days off'); };
  const addDay = () => { const id = newDayId(); const last = now.days.at(-1)?.date; p.act({ days: [...now.days, { id, date: last ? datesFrom(last, 2, now.off.filter((d) => d !== new Date(`${last}T00:00:00Z`).getUTCDay()))[1] : has ? '' : start, note: '', scenes: [] }] }, 'adding a shoot day'); x.card.show({ id, kind: 'day' }); };
  if (!real) return <View style={{ gap: 10, maxWidth: 560 }}><T kind="title" accessibilityRole="header">Schedule</T><T>The schedule is made from your script's scenes, so bring the script in first.</T><Btn main onPress={() => x.go('script', null)}>Open Script & Breakdown</Btn></View>;
  const pace = canEdit && (
    <View style={[s.pace, !phone && { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' }]}>
      <Pick label="Pages a day" value={now.perDay} options={PACE.some(([v]) => v === now.perDay) ? PACE : [[now.perDay, `${pagesOf(now.perDay)} pages`], ...PACE]} onChange={(perDay) => p.act({ perDay }, 'changing the pages a day')} style={{ marginTop: 0, minWidth: 150 }} />
      <DayField label="First shoot day" value={start} onChange={setStart} style={{ marginTop: 0, minWidth: 180 }} />
      <View><Text style={s.label}>Days off</Text><View style={{ flexDirection: 'row', gap: 4 }}>{WEEK.map((w, i) => { const on = now.off.includes(i); return <Pressable key={w} accessibilityRole="checkbox" accessibilityLabel={`${w} off`} aria-checked={on} accessibilityState={{ checked: on }} onPress={() => setOff(i)} style={({ hovered }) => [s.week, hovered && { borderColor: c.faint }, on && { backgroundColor: c.goldWash, borderColor: c.gold }]}><Text maxFontSizeMultiplier={1.2} style={[s.weekText, on && { color: c.gold }]}>{w}</Text></Pressable>; })}</View></View>
    </View>);
  const other = has && span1 && (span1.start !== all.dates.start || span1.end !== (all.dates.end || all.dates.start));
  return (
    <View style={{ gap: 12, paddingBottom: 14 }}>
      <View style={s.line}><T kind="title" accessibilityRole="header">Schedule</T>{has && canEdit && <View style={s.row}><Btn small onPress={suggest}>Suggest an order</Btn><Btn small onPress={addDay}>Add a day</Btn><Btn small quiet accessibilityState={{ expanded: open }} aria-expanded={open} onPress={() => setOpen(!open)}>Pace and dates</Btn></View>}</View>
      {has ? <T>{lineOf(b)}</T> : <T style={{ maxWidth: 600 }}>{canEdit ? `Give your ${many(real, 'scene')} a day before you cast or hire anyone, so you can tell people the dates you need them. Set your pace and first day, and the app suggests an order. Then move anything you like.` : 'Nobody has made the schedule yet.'}</T>}
      {(open || !has) && pace}
      {!has && canEdit && <View style={s.row}><Btn main onPress={suggest}>Suggest an order</Btn><Btn quiet onPress={addDay}>Start with an empty day</Btn></View>}
      {has && canEdit && open && <T kind="small" style={{ maxWidth: 620 }}>The order keeps each place together, puts outside scenes first in case of rain, and keeps the night scenes together at the end. It's worked out by the app, with no AI.</T>}
      {ui.clash && <Clash clash={ui.clash} settle={p.settle} names={NAMES} own={[]} />}
      {p.saveError && !ui.clash && <View style={s.row}><T color={c.bad} style={{ flexShrink: 1 }}>{p.saveError.message}</T><Btn small onPress={p.d.save}>Try again</Btn></View>}
      {other && !ui.clash && (
        <View style={s.note}><T style={{ flexShrink: 1 }}>{all.dates.start ? `The project says it shoots ${span(all.dates.start, all.dates.end)}. ` : ''}This schedule runs {span(span1.start, span1.end)}.{all.canSetDays ? '' : ' A producer can change the project\'s dates.'}</T>
          {all.canSetDays && <Btn small disabled={a.busy} onPress={() => a.run(async () => { await p.d.save(); await post(`/api/projects/${x.project.id}/schedule/dates`); await Promise.all([p.d.reload(), x.reload()]); })}>Use these dates</Btn>}</View>)}
      <ErrorNote error={a.error} />
    </View>
  );
}

const KEY = [['EXT', 'day', 'Outside, day'], ['INT', 'day', 'Inside, day'], ['EXT', 'night', 'Outside, night'], ['INT', 'night', 'Inside, night'], ['INT', 'dusk', 'Dawn or dusk']];
function Strips({ p, b, canEdit, width, pad, sel, pick, head }) {
  const roomy = width >= 640; const size = { bar: 48, strip: roomy ? 42 : 58, gap: 14 }; const { rows, high } = useMemo(() => rowsFor(b, size), [b, roomy]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [top, setTop] = useState(0); const sv = useRef(null); const box = useRef(null); const view = useRef({ y: 0, h: 0, wy: 0 }).current; const [held, setHeld] = useState(false); const [go, setGo] = useState(null); const live = useRef(null); const put1 = (n) => { live.current = n; setGo(n); };
  const drag = useDrag({
    on: canEdit, setHeld,
    begin: (card) => { box.current?.measureInWindow?.((_x, y, _w, h) => { view.wy = y; view.h = h; }); put1({ card, from: view.y, y: card.y }); },
    move: ({ dy }) => { const g = live.current; if (!g) return; const y = g.card.y + dy + view.y - g.from; put1({ ...g, y, to: dropAt(rows, y + size.strip / 2) }); },
    edge: (q) => { if (!q || !view.h) return; const by = q.y < view.wy + 60 ? -12 : q.y > view.wy + view.h - 60 ? 12 : 0; if (by) sv.current?.scrollTo({ y: Math.max(0, view.y + by), animated: false }); },
    drop: (land) => { const g = live.current; put1(null); if (land && g?.to) p.act({ days: moveScene(p.d.get().now.days, g.card.s.number, g.to.day, g.to.at) }, `moving scene ${g.card.s.number}`); },
  });
  // Opening a scene or a day from somewhere else brings it into view.
  const mine = rows.find((r) => r.id === sel); useEffect(() => { if (mine && !live.current && view.h && (mine.y + top < view.y || mine.y + top + mine.h > view.y + view.h)) sv.current?.scrollTo({ y: Math.max(0, mine.y + top - 90), animated: true }); }, [sel]);   // eslint-disable-line react-hooks/exhaustive-deps
  const strip = (r, more) => <Strip key={r.id} r={r} tint={b.tint(r.s)} roomy={roomy} on={sel === r.id} held={go?.card.id === r.id || held === r.id} canEdit={canEdit} {...more} />;
  return (
    <View ref={box} style={{ flex: 1 }} onLayout={(e) => { view.h = e.nativeEvent.layout.height; }}>
      <ScrollView ref={sv} keyboardShouldPersistTaps="handled" scrollEnabled={!held && !go} scrollEventThrottle={16} onScroll={(e) => { view.y = e.nativeEvent.contentOffset.y; }} contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 8, paddingBottom: 48 }}>
        <View style={{ maxWidth: width }}>
          {head}
          {b.days.length > 0 && (
            <View ref={drag.spot} {...drag.handlers} onLayout={(e) => setTop(e.nativeEvent.layout.y)} style={{ height: high }}>
              {rows.map((r) => {
                const at = { position: 'absolute', left: 0, right: 0, top: r.y, height: r.h };
                if (r.kind === 'strip') return strip(r, { style: at, ...drag.hold({ id: r.id, s: r.s, y: r.y, r }), onPress: drag.free(() => pick({ id: r.s.id, kind: 'scene', number: r.s.number })) });
                if (r.kind === 'day') return <DayBar key={r.id} d={r.day} watch={b.watch.get(r.id)} roomy={roomy} on={sel === r.id} onPress={drag.free(() => pick({ id: r.id, kind: 'day' }))} style={at} />;
                if (r.kind === 'tray') return <View key={r.id} style={[at, s.tray]}><T kind="strong">Not on the schedule</T><T kind="small">{b.loose.length ? many(b.loose.length, 'scene') : ''}</T></View>;
                return <View key={r.id} style={[at, s.empty]}><T kind="small">{r.kind === 'none' ? 'Every scene has a day.' : canEdit ? 'Nothing on this day yet. Drag a scene here.' : 'Nothing on this day yet.'}</T></View>;
              })}
              {go?.to && <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, height: 4, borderRadius: 2, top: go.to.y - 2, backgroundColor: c.gold }} />}
              {go && <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: go.y, height: size.strip, zIndex: 5 }}>{strip(go.card.r, { held: false, ghost: true, style: { height: size.strip } })}</View>}
            </View>)}
          {b.days.length > 0 && <View style={s.key}>{KEY.map(([w, t, name]) => <View key={name} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><View style={[s.dot, { backgroundColor: COLORS(w, t) }]} /><T kind="small">{name}</T></View>)}</View>}
        </View>
      </ScrollView>
    </View>
  );
}
const COLORS = (w, t) => boardOf({ days: [] }, [{ number: '1', heading: 'X', int_ext: w, time_of_day: t }]).tint({ int_ext: w, time_of_day: t });

function Strip({ r, tint, roomy, on, held, ghost, canEdit, style, ...q }) {
  const { s: z } = r; const cast = z.cast.join(', ');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Scene ${z.number}, ${z.heading}, ${lengthOf(z.eighths)}${r.day ? `, day ${r.day.n}` : ', not on the schedule'}`} accessibilityState={{ selected: on }} {...q}
      style={[s.strip, { backgroundColor: tint }, held && { opacity: 0.35 }, on && s.on, ghost && s.ghost, web && { cursor: canEdit ? 'grab' : 'pointer', userSelect: 'none' }, style]}>
      <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={s.no}>{z.number}</Text>
      <View style={{ flex: 1.7, minWidth: 0 }}><Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={s.where}>{z.heading}</Text>{!roomy && cast ? <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={s.who}>{cast}</Text> : null}</View>
      {roomy && <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={[s.who, { flex: 1 }]}>{cast}</Text>}
      <Text maxFontSizeMultiplier={1.2} style={s.pages}>{pagesOf(z.eighths)}</Text>
    </Pressable>
  );
}
function DayBar({ d, watch, roomy, on, style, onPress }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Day ${d.n}, ${dateOf(d.date)}, ${d.list.length ? lengthOf(d.eighths) : 'no scenes yet'}${watch.length ? `. ${watch.join('. ')}` : ''}`} accessibilityState={{ selected: on }} onPress={onPress} style={({ hovered }) => [s.day, hovered && { backgroundColor: c.raised }, on && { backgroundColor: c.goldWash }, style]}>
      <Text maxFontSizeMultiplier={1.2} style={[s.dayNo, on && { color: c.gold }]}>Day {d.n}</Text><Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.date}>{dateOf(d.date)}</Text>
      {watch.length > 0 && (roomy ? <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.watch}>{watch[0]}{watch.length > 1 ? `, and ${watch.length - 1} more` : ''}</Text> : <View style={{ flex: 1 }}><View style={s.bang}><Text maxFontSizeMultiplier={1} style={s.bangText}>!</Text></View></View>)}
      {!watch.length && <View style={{ flex: 1 }} />}<Text maxFontSizeMultiplier={1.2} style={s.date}>{d.list.length ? lengthOf(d.eighths) : 'No scenes yet'}</Text>
    </Pressable>
  );
}

const MEANS = [['S', 'their first day'], ['W', 'working'], ['H', 'on hold between two of their days'], ['F', 'their last day']];
/** A row for each character and a column for each shoot day, the way a production reads it. */
function Who({ b, canPick }) {
  const days = b.days.filter((d) => d.list.length); const rows = whoWorks(days);
  return (
    <View style={{ gap: 14 }}>
      <T kind="title" accessibilityRole="header">Who works when</T>
      {!rows.length ? <T>Give your scenes a day first, and this fills itself in.</T> : (
        <>
          <T style={{ maxWidth: 600 }}>Tell people these dates before you cast. Fewer days on hold means it's easier to say yes.</T>
          <View style={{ flexDirection: 'row', maxWidth: '100%', alignSelf: 'flex-start' }}>
            <View style={{ maxWidth: 150 }}><View style={s.gridHead} />{rows.map((r) => <View key={r.name} style={s.gridName}><Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.gridText}>{r.name}</Text></View>)}</View>
            <ScrollView horizontal style={{ flexShrink: 1 }}>
              <View>
                <View style={{ flexDirection: 'row' }}>{days.map((d) => <Pressable key={d.id} accessibilityRole="button" accessibilityLabel={`Day ${d.n}, ${dateOf(d.date)}`} onPress={() => canPick(d.id)} style={({ hovered }) => [s.gridHead, { width: 58 }, hovered && { backgroundColor: c.raised }]}><Text maxFontSizeMultiplier={1.1} style={s.dayNo}>{d.n}</Text><Text numberOfLines={1} maxFontSizeMultiplier={1.1} style={s.tiny}>{d.date ? dateOf(d.date).split(', ')[1] : ''}</Text></Pressable>)}<View style={[s.gridHead, { width: 96, alignItems: 'flex-start', paddingLeft: 4 }]}><Text style={s.tiny}>In all</Text></View></View>
                {rows.map((r) => (
                  <View key={r.name} style={{ flexDirection: 'row' }} accessible accessibilityLabel={`${r.name}: ${days.map((d, i) => (r.cells[i] ? `day ${d.n} ${r.cells[i] === 'H' ? 'on hold' : 'working'}` : '')).filter(Boolean).join(', ')}`}>
                    {r.cells.map((k, i) => <View key={days[i].id} style={s.cell}><View style={[s.cellIn, k.includes('W') && { backgroundColor: c.gold }, k === 'H' && { borderWidth: 1.5, borderColor: c.faint, borderStyle: 'dashed' }]}><Text maxFontSizeMultiplier={1.1} style={[s.cellText, k.includes('W') && { color: c.goldInk }]}>{k}</Text></View></View>)}
                    <View style={[s.cell, { width: 96 }]}><Text maxFontSizeMultiplier={1.1} style={s.tiny}>{many(r.work, 'day')}{r.hold ? `, ${r.hold} held` : ''}</Text></View>
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
          <View style={s.key}>{MEANS.map(([k, v]) => <T key={k} kind="small"><Text style={{ fontFamily: f.bold, color: c.fg }}>{k}</Text> {v}</T>)}</View>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  top: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6 }, tab: { minHeight: 40, paddingHorizontal: 12, borderRadius: 5, justifyContent: 'center' }, tabText: { fontFamily: f.mid, fontSize: 14, color: c.fg }, undo: { minHeight: 40, paddingHorizontal: 9, borderRadius: 5, flexDirection: 'row', alignItems: 'center', gap: 6 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  pace: { gap: 14, padding: 14, borderRadius: 6, backgroundColor: c.head }, label: { fontFamily: f.mid, fontSize: 12.5, color: c.muted, marginBottom: 5 }, note: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: 12, borderRadius: 6, borderWidth: 1, borderColor: c.line },
  week: { width: 42, height: 44, borderRadius: 5, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }, weekText: { fontFamily: f.mid, fontSize: 12.5, color: c.muted },
  day: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: c.head }, dayNo: { fontFamily: f.display, fontSize: 18, color: c.fg }, date: { fontFamily: f.mid, fontSize: 13, color: c.muted }, watch: { flex: 1, fontFamily: f.mid, fontSize: 12.5, color: '#f2b66a' },
  bang: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#f2b66a', alignItems: 'center', justifyContent: 'center' }, bangText: { fontFamily: f.bold, fontSize: 13, color: '#2a1a05' },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, borderBottomWidth: 2, borderBottomColor: c.panel }, no: { fontFamily: f.display, fontSize: 17, color: paper.ink, minWidth: 30 }, where: { fontFamily: f.bold, fontSize: 13.5, lineHeight: 19, color: paper.ink }, who: { fontFamily: f.mid, fontSize: 12.5, lineHeight: 17, color: '#2f2918' }, pages: { fontFamily: f.display, fontSize: 15, color: paper.ink, minWidth: 34, textAlign: 'right' },
  on: { outlineWidth: 3, outlineStyle: 'solid', outlineColor: c.gold, outlineOffset: -1, zIndex: 2 }, ghost: { shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 10, borderBottomWidth: 0, borderRadius: 3 },
  tray: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10 }, empty: { justifyContent: 'center', paddingHorizontal: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line }, key: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 6, paddingTop: 16 }, dot: { width: 14, height: 14, borderRadius: 2 },
  gridHead: { height: 50, alignItems: 'center', justifyContent: 'center' }, gridName: { height: 42, justifyContent: 'center', paddingRight: 12, borderTopWidth: 1, borderTopColor: c.soft }, gridText: { fontFamily: f.bold, fontSize: 13.5, color: c.fg }, tiny: { fontFamily: f.mid, fontSize: 12, color: c.muted },
  cell: { width: 58, height: 42, padding: 3, borderTopWidth: 1, borderTopColor: c.soft, alignItems: 'stretch', justifyContent: 'center' }, cellIn: { flex: 1, borderRadius: 3, alignItems: 'center', justifyContent: 'center' }, cellText: { fontFamily: f.bold, fontSize: 13, color: c.muted },
});
