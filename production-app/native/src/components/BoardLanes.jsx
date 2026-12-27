// The board itself: beats as cards, a row for each story, running left to right. On a phone it's one list, a story at a time. A card
// is dragged with a mouse, or held for a moment and then dragged with a finger, so a finger can still scroll the board.
import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { addBeat, both, homeOf, LETTERS, moveBeats, rowsOf, troubles } from '../../../web/src/lib/storyBoard.js';
import { gridOf, letterOf, lineAt, personName, slotAt, storyName, tintOf, wordsOf } from '../lib/board';
import { c, f, paper } from '../theme';
import { Icon } from './icons';

const W = 172; const H = 108; const G = 8; const STEP = W + G; const ROW = H + G; const BAND = 30;
export const PARK = '~parked';
const web = Platform.OS === 'web';

/**
 * Picks a card up and follows it. `hold(card)` goes on each card, so it's known which one was touched and whether it's been held.
 * `begin` hears which card, `move` how far it's gone, and `drop` whether it was let go or taken away. Near an edge, `edge` scrolls.
 */
export function useDrag({ on, begin, move, drop, edge, setHeld }) {
  const f0 = useRef({}); f0.current = { on, begin, move, drop, edge, setHeld }; const st = useRef({ card: null, armed: false, going: false, ended: 0 }).current; const spot = useRef(null); const timer = useRef(null);
  const pan = useMemo(() => {
    // Once the board takes over, the distance starts again from nothing, so what was already covered is kept in `first`.
    const follow = (g) => { st.g = { dx: st.first.dx + g.dx, dy: st.first.dy + g.dy, x: g.moveX, y: g.moveY }; f0.current.move(st.g); };
    const stop = (land) => { clearInterval(timer.current); if (!st.going) return; st.going = false; st.armed = false; st.card = null; st.ended = Date.now(); f0.current.setHeld(false); f0.current.drop(land); };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (e, g) => { if (!f0.current.on || !st.card) return false; st.first = { dx: g.dx, dy: g.dy }; return String(e.nativeEvent.type ?? '').startsWith('mouse') ? Math.abs(g.dx) + Math.abs(g.dy) > 5 : st.armed; },
      onPanResponderGrant: (_e, g) => { st.going = true; f0.current.begin(st.card); follow(g); timer.current = setInterval(() => f0.current.edge?.(st.g), 30); },
      onPanResponderMove: (_e, g) => follow(g),
      onPanResponderRelease: (_e, g) => { follow(g); stop(true); }, onPanResponderTerminate: () => stop(false), onPanResponderTerminationRequest: () => false, onShouldBlockNativeResponder: () => true,
    });
  }, [st]);
  useEffect(() => {
    // Held with a finger in a browser, the page would scroll instead of the card moving.
    const el = web ? spot.current : null; const still = (e) => { if (st.armed || st.going) e.preventDefault(); }; el?.addEventListener('touchmove', still, { passive: false });
    return () => { el?.removeEventListener('touchmove', still); clearInterval(timer.current); };
  }, [st]);
  return {
    spot, handlers: pan.panHandlers,
    hold: (card) => ({ delayPressIn: 0, onPressIn: () => { st.card = card; st.armed = false; }, delayLongPress: 260, onLongPress: () => { if (f0.current.on) { st.card = card; st.armed = true; f0.current.setHeld(card.id); } }, onPressOut: () => { if (!st.going) { st.armed = false; f0.current.setHeld(false); } } }),
    free: (go) => () => { if (Date.now() - st.ended > 300) go(); },
  };
}

const more = (n) => (n === 1 ? '1 beat' : `${n} beats`);
/** An index card. `beats` holds more than one when a sequence is stacked. */
function Card({ b, beats, name, first, on, held, ghost, style, tall = 3, ...p }) {
  const x = beats[0]; const stack = beats.length > 1 || name !== undefined; const home = homeOf(b.now, x); const tint = home ? tintOf(b.now.stories.find((s) => s.id === home)) : paper.faint; const bad = beats.some((y) => b.badIds.has(y.id));
  const blank = !stack && !x.text.trim(); const who = stack ? [] : b.now.people.filter((y) => x.who?.includes(y.id));
  const words = stack ? name || 'A sequence' : wordsOf(x);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${stack ? `Sequence, ${words}, ${more(beats.length)}` : `${first ? `Beat ${first}` : 'Parked beat'}, ${words}`}${home ? `, ${storyName(b.now.stories, home)}` : ''}${bad ? ', something doesn\'t add up' : ''}`} accessibilityState={{ selected: Boolean(on) }} aria-current={on ? 'true' : undefined} {...p}
      style={[s.card, blank && s.blank, on && s.on, held && { opacity: 0.35 }, ghost && s.ghost, web && { cursor: b.canEdit ? 'grab' : 'pointer', userSelect: 'none' }, style]}>
      {stack && !ghost && <><View pointerEvents="none" style={[s.under, { bottom: -4, left: 5, right: 5 }]} /><View pointerEvents="none" style={[s.under, { bottom: -7, left: 10, right: 10, opacity: 0.5 }]} /></>}
      <View style={[s.edge, { backgroundColor: tint }]} />
      <View style={s.cardIn}>
        <View style={{ flex: 1, overflow: 'hidden' }}><Text numberOfLines={tall} maxFontSizeMultiplier={1.25} style={[s.words, stack && { fontFamily: f.bold }, blank && { color: c.muted }]}>{words}</Text></View>
        <View style={s.foot}>
          <Text maxFontSizeMultiplier={1.25} style={[s.num, blank && { color: c.muted }]}>{first}{stack && beats.length > 1 ? ` to ${first + beats.length - 1}` : ''}</Text>
          <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'flex-end', gap: 3, overflow: 'hidden' }}>
            {who.slice(0, 4).map((y) => <View key={y.id} style={[s.dot, { backgroundColor: tintOf(y) }]}><Text maxFontSizeMultiplier={1} style={s.dotText}>{personName(y)[0].toUpperCase()}</Text></View>)}{who.length > 4 && <Text style={s.num}>+{who.length - 4}</Text>}
          </View>
          {bad && <View style={s.bad}><Text maxFontSizeMultiplier={1} style={s.badText}>!</Text></View>}
        </View>
      </View>
    </Pressable>
  );
}

/** What a card would do if it were let go here, and whether that would break a link between two beats. */
const landing = (b, ids, before, row) => {
  const change = row === PARK ? { beats: b.now.beats.map((x) => (ids.includes(x.id) ? { ...x, parked: true } : x)) } : both(b.now, (n) => (n.beats.some((x) => ids.includes(x.id) && x.parked) ? { beats: n.beats.map((x) => { if (!ids.includes(x.id)) return x; const { parked, ep, ...o } = x; return b.ep ? { ...o, ep: b.ep } : o; }) } : {}), (n) => moveBeats(n, ids, { before, row, order: b.order, ep: b.ep }));
  const next = { ...b.now, ...change }; const old = new Set(b.bad.map((x) => x.link)); return { change, breaks: troubles(next).filter((x) => !old.has(x.link))[0]?.say ?? '' };
};
const said = (ids, row) => (row === PARK ? (ids.length > 1 ? 'parking the sequence' : 'parking the beat') : ids.length > 1 ? 'moving the sequence' : 'moving the beat');

export default function Lanes({ b, sel, pick }) {
  const { now, canEdit } = b; const grid = useMemo(() => gridOf(b), [b.stacks, b.shut, now]);   // eslint-disable-line react-hooks/exhaustive-deps
  const { cols, bands, at, rows } = grid; const top = bands.length ? BAND : 0; const firstAt = new Map(b.beats.map((x, i) => [x.id, i + 1])); const shelf = canEdit && (b.parked.length > 0 || b.beats.length > 0);
  const all = shelf ? [...rows, PARK] : rows; const wide = Math.max(cols.length, b.parked.length) * STEP + 64; const high = top + all.length * ROW;
  const hs = useRef(null); const vs = useRef(null); const view = useRef({ x: 0, w: 0, y: 0, h: 0 }).current; const box = useRef(null); const [held, setHeld] = useState(false); const [go, setGo] = useState(null); const live = useRef(null);
  const put = (n) => { live.current = n; setGo(n); };
  const drag = useDrag({
    on: canEdit, setHeld,
    begin: (card) => { box.current?.measureInWindow?.((x, y, w, h) => { view.wx = x; view.wy = y; view.w = w; view.h = h; }); put({ card, from: { x: view.x, y: view.y }, dx: 0, dy: 0 }); },
    move: ({ dx, dy }) => {
      const g = live.current; if (!g) return; const x = g.card.x + dx + view.x - g.from.x; const y = g.card.y + dy + view.y - g.from.y; const r = Math.max(0, Math.min(all.length - 1, Math.floor((y - top + H / 2) / ROW))); const row = all[r]; const k = row === PARK ? 0 : slotAt(x, STEP, cols.length);
      const same = g.k === k && g.row === row; put({ ...g, x, y, k, row, r, ...(same ? {} : landing(b, g.card.ids, cols[k]?.beats[0].id ?? '', row)) });
    },
    edge: (p) => {
      if (!p || !view.w) return; const by = (at0, a, z) => (at0 < a + 48 ? -12 : at0 > z - 48 ? 12 : 0); const bx = by(p.x, view.wx + HEAD, view.wx + view.w); const dy = by(p.y, view.wy, view.wy + view.h);
      if (bx) hs.current?.scrollTo({ x: Math.max(0, Math.min(Math.max(0, wide - (view.w - HEAD)), view.x + bx)), animated: false }); if (dy) vs.current?.scrollTo({ y: Math.max(0, Math.min(Math.max(0, high - view.h), view.y + dy)), animated: false });
    },
    drop: (land) => { const g = live.current; put(null); if (land && g?.change) b.act(g.change, said(g.card.ids, g.row)); },
  });
  // Picking a beat anywhere brings its card into view, and keeps it there when the panel that opens for it narrows the board.
  const col = at.get(sel); const seen = useRef(() => {});
  seen.current = () => { if (col === undefined || live.current) return; const x = col * STEP; const w = view.w - HEAD; if (w > 0 && (x < view.x || x + W > view.x + w)) hs.current?.scrollTo({ x: Math.max(0, x - w / 2 + W / 2), animated: true }); };
  useEffect(() => seen.current(), [col, sel]);
  const add = (row, after = cols.at(-1)?.beats.at(-1).id ?? '') => { const r = addBeat(now, { after, row, ep: b.ep }); b.act(r.change, 'adding the beat'); pick({ id: r.id, fresh: true }); };
  const card = (beats, x, y, name) => { const first = beats[0]; const ids = beats.map((k) => k.id); return { key: first.id, b, beats, name, first: firstAt.get(first.id) ?? '', on: ids.includes(sel) || (name !== undefined && sel === first.seq), held: go?.card.id === first.id || held === first.id, style: { position: 'absolute', left: x, top: y }, ...drag.hold({ id: first.id, ids, x, y, beats, name }), onPress: drag.free(() => pick(name !== undefined ? { id: first.seq, kind: 'group' } : { id: first.id })) }; };
  return (
    <View ref={box} style={{ flex: 1 }} onLayout={(e) => { const was = view.w; view.w = e.nativeEvent.layout.width; view.h = e.nativeEvent.layout.height; if (was !== view.w) seen.current(); }}>
      <ScrollView ref={vs} scrollEnabled={!held && !go} scrollEventThrottle={16} onScroll={(e) => { view.y = e.nativeEvent.contentOffset.y; }} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ flexDirection: 'row' }}>
          <View style={{ width: HEAD, paddingTop: top, zIndex: 1, backgroundColor: c.panel }}>
            {all.map((r) => { const story = now.stories.find((x) => x.id === r); return (
              <View key={r || 'none'} style={s.head}>
                {story ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`${LETTERS[now.stories.indexOf(story)]} story, ${story.name || 'no name yet'}`} onPress={() => pick({ id: r, kind: 'story' })} style={({ hovered }) => [s.headIn, hovered && { backgroundColor: c.raised }, sel === r && { backgroundColor: c.goldWash }]}>
                    <View style={[s.letter, { backgroundColor: tintOf(story) }]}><Text maxFontSizeMultiplier={1.2} style={s.letterText}>{LETTERS[now.stories.indexOf(story)]}</Text></View><Text numberOfLines={3} maxFontSizeMultiplier={1.25} style={s.headText}>{story.name || 'Name it'}</Text>
                  </Pressable>
                ) : <View style={s.headIn}><Text maxFontSizeMultiplier={1.25} style={[s.headText, { color: c.muted }]}>{r === PARK ? 'Parked, out of the story' : now.stories.length ? 'No story yet' : 'Your beats'}</Text></View>}
              </View>); })}
          </View>
          <ScrollView ref={hs} horizontal scrollEnabled={!held && !go} scrollEventThrottle={16} onScroll={(e) => { view.x = e.nativeEvent.contentOffset.x; }} style={{ flex: 1 }}>
            <View ref={drag.spot} {...drag.handlers} style={{ width: wide, height: high + 8 }}>
              {bands.map((x) => <Band key={x.id} b={b} band={x} on={sel === x.seq} pick={pick} style={{ position: 'absolute', top: 2, left: x.from * STEP, width: x.n * STEP - G }} />)}
              {all.map((r, i) => <View key={r || 'none'} pointerEvents="none" style={[s.lane, { top: top + i * ROW }, r === PARK && { backgroundColor: c.desk }]} />)}
              {now.stories.map((x, i) => { const on = b.beats.filter((y) => rowsOf(now, y).includes(x.id)).map((y) => at.get(y.id)); return on.length > 1 ? <View key={x.id} pointerEvents="none" style={{ position: 'absolute', height: 3, borderRadius: 2, backgroundColor: tintOf(x), opacity: 0.75, left: on[0] * STEP + W / 2, width: (on.at(-1) - on[0]) * STEP, top: top + i * ROW + H / 2 }} /> : null; })}
              {b.beats.flatMap((x) => rowsOf(now, x).slice(1).map((r) => (
                <Pressable key={`${x.id}${r}`} accessibilityRole="button" accessibilityLabel={`Beat ${firstAt.get(x.id)} serves the ${letterOf(now.stories, r)} story too`} onPress={() => pick({ id: x.id })} style={[s.also, { left: at.get(x.id) * STEP + 14, top: top + rows.indexOf(r) * ROW + H / 2 - 17, borderColor: tintOf(now.stories.find((y) => y.id === r)) }]}><Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.alsoText}>Beat {firstAt.get(x.id)} too</Text></Pressable>)))}
              {cols.map((k, i) => { const { key, ...p } = card(k.beats, i * STEP, top + rows.indexOf(homeOf(now, k.beats[0])) * ROW, k.seq ? now.groups.find((g) => g.id === k.seq)?.name ?? '' : undefined); return <Card key={key} {...p} />; })}
              {b.parked.map((x, i) => { const { key, ...p } = card([x], i * STEP, top + rows.length * ROW); return <Card key={key} {...p} />; })}
              {shelf && !b.parked.length && <Text pointerEvents="none" style={[s.hint, { top: top + rows.length * ROW + H / 2 - 10 }]}>Drag a card here to take it out without deleting it.</Text>}
              {canEdit && rows.map((r, i) => <Pressable key={`+${r}`} accessibilityRole="button" accessibilityLabel={`Add a beat to ${r ? storyName(now.stories, r) : 'the end'}`} onPress={() => add(r)} style={({ hovered }) => [s.plus, { left: cols.length * STEP, top: top + i * ROW }, hovered && { backgroundColor: c.raised }]}><Icon name="plus" size={20} color={c.muted} /></Pressable>)}
              {go?.change && go.row !== PARK && <View pointerEvents="none" style={{ position: 'absolute', width: 4, borderRadius: 2, height: H, left: go.k * STEP - G / 2 - 2, top: top + go.r * ROW, backgroundColor: go.breaks ? c.bad : c.gold }} />}
              {go?.row === PARK && <View pointerEvents="none" style={[s.lane, { top: top + go.r * ROW, backgroundColor: c.goldWash, opacity: 0.6 }]} />}
              {go && <View pointerEvents="none" style={{ position: 'absolute', left: go.x ?? go.card.x, top: go.y ?? go.card.y, zIndex: 5 }}><Card b={b} beats={go.card.beats} name={go.card.name} first={firstAt.get(go.card.id) ?? ''} ghost />{go.breaks ? <Text style={s.breaks}>{go.breaks}</Text> : null}</View>}
            </View>
          </ScrollView>
        </View>
      </ScrollView>
    </View>
  );
}
export const HEAD = 108;

function Band({ b, band, on, pick, style }) {
  const name = b.now.groups.find((g) => g.id === band.seq)?.name; const flip = () => b.look({ shut: band.closed ? b.shut.filter((x) => x !== band.seq) : [...b.shut, band.seq] });
  return (
    <View style={[s.band, on && { borderColor: c.gold }, style]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Sequence, ${name || 'no name yet'}, ${more(band.beats.length)}`} onPress={() => pick({ id: band.seq, kind: 'group' })} style={{ flex: 1, justifyContent: 'center', height: 24 }}><Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[s.bandText, on && { color: c.gold }]}>{name || 'Name this sequence'}</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={band.closed ? 'Spread it out' : 'Stack it'} hitSlop={8} onPress={flip} style={{ paddingHorizontal: 8, justifyContent: 'center', height: 24 }}><Text maxFontSizeMultiplier={1.2} style={s.bandText}>{band.closed ? 'Open' : 'Stack'}</Text></Pressable>
    </View>
  );
}

const LH = 92; const LS = LH + G;
/** On a phone: the beats down the screen, all of them or one story at a time. */
export function List({ b, sel, pick, row, foot, head }) {
  const { now, canEdit } = b; const parked = row === PARK; const firstAt = new Map(b.beats.map((x, i) => [x.id, i + 1])); const sv = useRef(null); const view = useRef({ y: 0, h: 0 }).current; const box = useRef(null); const [held, setHeld] = useState(false); const [go, setGo] = useState(null); const live = useRef(null); const [w, setW] = useState(300);
  const put = (n) => { live.current = n; setGo(n); };
  const items = useMemo(() => {
    const out = []; let y = 0; const add = (x, h) => { out.push({ ...x, y }); y += h; };
    if (parked) b.parked.forEach((x) => add({ beats: [x] }, LS));
    else for (const st of b.stacks) { const beats = row ? st.beats.filter((x) => rowsOf(now, x).includes(row)) : st.beats; if (!beats.length) continue; const closed = st.seq && b.shut.includes(st.seq); if (st.seq) add({ band: { ...st, beats, closed } }, BAND); if (!closed) beats.forEach((x) => add({ beats: [x] }, LS)); }
    return { out, high: y };
  }, [b.stacks, b.parked, b.shut, now, row]);   // eslint-disable-line react-hooks/exhaustive-deps
  const cards = items.out.filter((x) => x.beats);
  // Let go below the last card of one story, it lands right after that card, not at the end of the whole film.
  const after = b.beats[b.beats.findIndex((x) => x.id === cards.at(-1)?.beats.at(-1).id) + 1]?.id ?? '';
  const drag = useDrag({
    on: canEdit && !parked, setHeld,
    begin: (card) => { box.current?.measureInWindow?.((_x, y, _w, h) => { view.wy = y; view.h = h; }); put({ card, from: view.y, y: card.y }); },
    move: ({ dy }) => { const g = live.current; if (!g) return; const y = g.card.y + dy + view.y - g.from; const k = lineAt(y, cards.map((x) => x.y), LH); put({ ...g, y, k, ...(g.k === k ? {} : landing(b, g.card.ids, cards[k]?.beats[0].id ?? after, undefined)) }); },
    edge: (p) => { if (!p || !view.h) return; const by = p.y < view.wy + 60 ? -12 : p.y > view.wy + view.h - 60 ? 12 : 0; if (by) sv.current?.scrollTo({ y: Math.max(0, view.y + by), animated: false }); },
    drop: (land) => { const g = live.current; put(null); if (land && g?.change) b.act(g.change, said(g.card.ids)); },
  });
  const mark = go?.change ? (go.k < cards.length ? cards[go.k].y : items.high) - G / 2 - 2 : 0;
  return (
    <View ref={box} style={{ flex: 1 }}>
      <ScrollView ref={sv} scrollEnabled={!held && !go} scrollEventThrottle={16} onScroll={(e) => { view.y = e.nativeEvent.contentOffset.y; }} contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 28, gap: 10 }}>
        {head}
        <View ref={drag.spot} {...drag.handlers} onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: items.high }}>
          {items.out.map((x) => { if (x.band) return <Band key={`~${x.band.id}`} b={b} band={x.band} on={sel === x.band.seq} pick={pick} style={{ position: 'absolute', top: x.y, left: 0, right: 0 }} />; const me = x.beats[0]; return <Card key={me.id} b={b} beats={x.beats} first={firstAt.get(me.id) ?? ''} on={sel === me.id} held={go?.card.id === me.id || held === me.id} tall={2} style={{ position: 'absolute', top: x.y, left: 0, width: w, height: LH }} {...drag.hold({ id: me.id, ids: [me.id], beats: x.beats, y: x.y })} onPress={drag.free(() => pick({ id: me.id }))} />; })}
          {go?.change && <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, height: 4, borderRadius: 2, top: mark, backgroundColor: go.breaks ? c.bad : c.gold }} />}
          {go && <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: go.y, zIndex: 5 }}><Card b={b} beats={go.card.beats} first={firstAt.get(go.card.id) ?? ''} tall={2} ghost style={{ width: w, height: LH }} />{go.breaks ? <Text style={s.breaks}>{go.breaks}</Text> : null}</View>}
        </View>
        {foot}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  card: { width: W, height: H, borderRadius: 4, backgroundColor: paper.sheet, flexDirection: 'row' },
  blank: { backgroundColor: c.head, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.faint },
  on: { outlineWidth: 3, outlineStyle: 'solid', outlineColor: c.gold, outlineOffset: 1 },
  ghost: { shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 10, transform: [{ rotate: '-1.5deg' }] },
  under: { position: 'absolute', height: 8, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: '#cfc7b2', zIndex: -1 },
  edge: { width: 6, borderTopLeftRadius: 4, borderBottomLeftRadius: 4 },
  cardIn: { flex: 1, minWidth: 0, paddingHorizontal: 9, paddingTop: 8, paddingBottom: 6 },
  words: { fontFamily: f.mid, fontSize: 13.5, lineHeight: 18, color: paper.ink },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 22 },
  num: { fontFamily: f.display, fontSize: 15, color: paper.soft },
  dot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, dotText: { fontFamily: f.bold, fontSize: 11, color: '#fff' },
  bad: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#a3231b', alignItems: 'center', justifyContent: 'center' }, badText: { fontFamily: f.bold, fontSize: 13, color: '#fff' },
  head: { height: ROW, paddingRight: 6, paddingLeft: 6 }, headIn: { height: H, borderRadius: 5, padding: 8, gap: 7 }, headText: { fontFamily: f.mid, fontSize: 12.5, lineHeight: 16, color: c.fg },
  letter: { width: 24, height: 24, borderRadius: 5, alignItems: 'center', justifyContent: 'center' }, letterText: { fontFamily: f.display, fontSize: 16, color: '#fff' },
  lane: { position: 'absolute', left: 0, right: 0, height: H, backgroundColor: c.head, borderRadius: 4 },
  also: { position: 'absolute', height: 34, width: W - 28, borderRadius: 17, borderWidth: 2, backgroundColor: c.panel, alignItems: 'center', justifyContent: 'center' }, alsoText: { fontFamily: f.mid, fontSize: 12.5, color: c.fg },
  hint: { position: 'absolute', left: 14, fontFamily: f.body, fontSize: 13, color: c.muted },
  plus: { position: 'absolute', width: 48, height: H, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  band: { flexDirection: 'row', height: 24, borderRadius: 4, borderWidth: 1, borderColor: c.line, backgroundColor: c.raised, paddingLeft: 9 }, bandText: { fontFamily: f.mid, fontSize: 12.5, color: c.muted },
  breaks: { marginTop: 6, maxWidth: 240, fontFamily: f.mid, fontSize: 12.5, lineHeight: 17, color: '#fff', backgroundColor: '#7c1f18', borderRadius: 4, padding: 8 },
});
