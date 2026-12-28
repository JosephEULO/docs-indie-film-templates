// The timeline under the board, drawn to scale: acts, beats, a row for each story and a row for each character. Where there's still
// time and no beat, it lights up and says about how many more would fit. Tap a row's name to put it away.
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { actsOf, addBeat, clock, episodesOf, homeOf, LETTERS, missing, rowsOf, ticksOf } from '../../../web/src/lib/storyBoard.js';
import { personName, tintOf, TURNS, wordsOf } from '../lib/board';
import { c, f } from '../theme';
import { Icon } from './icons';

const ZOOMS = [1, 1.6, 2.5, 4, 7, 12];
const about = (n) => (n === 1 ? 'about 1 more beat' : `about ${n} more beats`);
export const long = (m) => (m < 1 ? `${Math.round(m * 60)} seconds` : m >= 60 ? `${Math.floor(m / 60)} h${Math.round(m % 60) ? ` ${Math.round(m % 60)} min` : ''}` : `${m < 10 ? Math.round(m * 2) / 2 : Math.round(m)} min`);

/** `thin` is the one line above the list on a phone: just the beats. */
export default function Timeline({ b, sel, pick, thin, maxHeight }) {
  const { now, lay, hide, canEdit } = b; const [w, setW] = useState(0); const [z, setZ] = useState(0); const hs = useRef(null); const x0 = useRef(0); const NAME = thin ? 0 : 108; const room = Math.max(0, w - NAME); const wide = Math.max(room, room * ZOOMS[z] - 1); const px = (t) => (t / lay.total) * wide;
  const at = lay.at.find((x) => x.beat.id === sel); const clocked = Boolean(lay.said); const seen = (id) => !hide.includes(id); const flip = (id) => b.look({ hide: hide.includes(id) ? hide.filter((x) => x !== id) : [...hide, id] });
  useEffect(() => { if (!at || !room) return; const x = px(at.start); if (x < x0.current || x > x0.current + room - 20) hs.current?.scrollTo({ x: Math.max(0, x - room / 3), animated: true }); }, [sel, z, room]);   // eslint-disable-line react-hooks/exhaustive-deps
  const acts = actsOf(lay); const eps = b.ep === null ? episodesOf(now, lay) : []; const links = seen('links') ? now.links.map((l) => ({ ...l, a: lay.at.find((x) => x.beat.id === l.from), z: lay.at.find((x) => x.beat.id === l.to) })).filter((l) => l.a && l.z) : []; const bad = new Set(b.bad.map((x) => x.link));
  const rows = [
    ...(eps.length ? [['episodes', 'Episodes', 24]] : []), ...(acts.length ? [['acts', 'Acts', 24]] : []), ['beats', 'Beats', 36],
    ...now.stories.map((x, i) => [x.id, x.name || `${LETTERS[i]} story`, 24, x, 'story']), ...now.people.map((x) => [x.id, personName(x), 24, x, 'person']), ...(now.links.length ? [['links', 'Links', 26]] : []), [TURNS, 'Better or worse', 34],
  ];
  const shown = thin ? rows.filter(([id]) => id === 'beats') : rows.filter(([id]) => id === 'beats' || seen(id)); const away = rows.filter(([id]) => id !== 'beats' && !seen(id));
  const fill = (g) => { const r = addBeat(now, { after: g.after, ep: b.ep }); b.act(r.change, 'adding the beat'); pick({ id: r.id, fresh: true }); };
  const bar = (key, a, z1, style, kids) => <View key={key} style={[s.bar, { left: px(a), width: Math.max(2, px(z1) - px(a) - 1) }, style]}>{kids}</View>;
  const draw = ([id, , high, x, kind]) => {
    if (id === 'episodes') return eps.map((e) => <Pressable key={e.n} accessibilityRole="button" accessibilityLabel={`Episode ${e.n}, ${e.beats} beats of its own. Open it`} onPress={() => b.look({ ep: e.n })} style={({ hovered }) => [s.bar, { left: px(e.start), width: px(e.end) - px(e.start) - 1, backgroundColor: hovered ? c.line : c.raised }]}><Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.barText}>{px(e.end) - px(e.start) > 84 ? `Episode ${e.n}` : e.n}{e.beats && px(e.end) - px(e.start) > 130 ? `, ${e.beats} beats` : ''}</Text></Pressable>);
    if (id === 'acts') return acts.map((a) => bar(a.name, a.start, a.end, { backgroundColor: c.raised }, <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.barText}>{a.name}{a.more && px(a.end) - px(a.start) > 190 ? `, room for ${about(a.more)}` : a.more && px(a.end) - px(a.start) > 104 ? `, ${a.more} more` : ''}</Text>));
    if (id === 'beats') return (<>
      {lay.gaps.map((g) => { const n = Math.round((g.end - g.start) / lay.pace); const wd = px(g.end) - px(g.start) - 1; return <Pressable key={`~${g.after}`} disabled={!canEdit} accessibilityRole="button" accessibilityLabel={`${long(g.end - g.start)} open after beat ${g.n}${n ? `, room for ${about(n)}` : ''}. Add a beat here`} onPress={() => fill(g)} style={({ hovered }) => [s.gap, { left: px(g.start), width: wd }, hovered && { backgroundColor: '#5a4a14' }]}><Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.gapText}>{n && wd > 20 ? `+${n}` : ''}</Text></Pressable>; })}
      {lay.at.map((y) => { const home = homeOf(now, y.beat); const on = y.beat.id === sel; const wd = Math.max(3, px(y.end) - px(y.start) - 1); const blank = !y.beat.text.trim(); return (
        <Pressable key={y.beat.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Beat ${y.n}, ${wordsOf(y.beat)}${clocked ? `, from ${clock(y.start)} to ${clock(y.end)}` : ''}`} onPress={() => pick({ id: y.beat.id })} style={[s.bar, { left: px(y.start), width: wd, backgroundColor: home ? tintOf(now.stories.find((q) => q.id === home)) : '#6d6552' }, blank && s.blankBar, b.badIds.has(y.beat.id) && { borderBottomWidth: 4, borderBottomColor: c.bad }, on && { borderWidth: 2, borderColor: c.gold }]}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[s.barText, { color: '#fff' }]}>{wd > 15 ? y.n : ''}{wd > 96 ? `  ${wordsOf(y.beat)}` : ''}</Text>
        </Pressable>); })}
    </>);
    if (kind === 'story') return (<>
      {missing(lay, (y) => rowsOf(now, y).includes(id)).map((g) => <View key={g.start} pointerEvents="none" style={[s.away, { left: px(g.start), width: px(g.end) - px(g.start) }]}><Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.awayText}>{px(g.end) - px(g.start) > 96 ? (clocked ? `gone ${long(g.end - g.start)}` : 'gone a while') : ''}</Text></View>)}
      {lay.at.filter((y) => rowsOf(now, y.beat).includes(id)).map((y) => bar(y.beat.id, y.start, y.end, { backgroundColor: tintOf(x), top: 5, bottom: 5, opacity: homeOf(now, y.beat) === id ? 1 : 0.55 }))}
    </>);
    if (kind === 'person') { const on = lay.at.filter((y) => y.beat.who?.includes(id)); const mid = (y) => px((y.start + y.end) / 2); return (<>
      {on.length > 1 && <View pointerEvents="none" style={{ position: 'absolute', height: 1.5, top: high / 2 - 1, left: mid(on[0]), width: mid(on.at(-1)) - mid(on[0]), backgroundColor: c.line }} />}
      {missing(lay, (y) => y.who?.includes(id)).map((g) => <View key={g.start} pointerEvents="none" style={[s.away, { left: px(g.start), width: px(g.end) - px(g.start) }]}><Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.awayText}>{px(g.end) - px(g.start) > 96 ? (clocked ? `gone ${long(g.end - g.start)}` : 'gone a while') : ''}</Text></View>)}
      {on.map((y) => <View key={y.beat.id} pointerEvents="none" style={{ position: 'absolute', width: 12, height: 12, borderRadius: 6, top: high / 2 - 6, left: mid(y) - 6, backgroundColor: tintOf(x), borderWidth: y.beat.shows?.some((t) => x.traits.some((q) => q.id === t)) ? 2 : 0, borderColor: c.fg }} />)}
    </>); }
    if (id === 'links') return links.map((l, i) => { const [a, z1] = [px((l.a.start + l.a.end) / 2), px((l.z.start + l.z.end) / 2)]; const k = bad.has(l.id) ? c.bad : l.kind === 'cause' ? '#8fb7c4' : c.gold; return <View key={l.id} pointerEvents="none" style={{ position: 'absolute', left: Math.min(a, z1), width: Math.abs(z1 - a), top: 5 + (i % 3) * 7, height: 2, backgroundColor: k }}><View style={[s.end, { [a <= z1 ? 'right' : 'left']: -3, backgroundColor: k }]} /></View>; });
    return lay.at.filter((y) => y.beat.turn).map((y) => <View key={y.beat.id} pointerEvents="none" style={{ position: 'absolute', left: px((y.start + y.end) / 2) - 8, top: y.beat.turn === '+' ? 1 : 16, width: 16, height: 16, borderRadius: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: y.beat.turn === '+' ? '#2d5c42' : '#6d2f29' }}><Text maxFontSizeMultiplier={1} style={[s.barText, { color: '#fff' }]}>{y.beat.turn === '+' ? '+' : '\u2212'}</Text></View>);
  };
  const ruler = (e) => { const t = ((e.nativeEvent.locationX ?? 0) / wide) * lay.total; const hit = lay.at.find((x) => t >= x.start && t <= x.until); if (hit) pick({ id: hit.beat.id }); };
  const name = ([id, label, high]) => (id === 'beats' ? <View key={id} style={[s.name, { height: high }]}><Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.nameText}>{label}</Text></View> : <Pressable key={id} accessibilityRole="button" accessibilityLabel={`Hide ${label}`} onPress={() => flip(id)} style={({ hovered }) => [s.name, { height: high }, hovered && { backgroundColor: c.raised }]}><Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.nameText}>{label}</Text></Pressable>);
  return (
    <View key={thin ? 'thin' : 'full'} onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ backgroundColor: thin ? 'transparent' : c.panel }}>
      {!thin && (
        <View style={s.tools}>
          <Text maxFontSizeMultiplier={1.3} style={s.title}>Timeline</Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[s.nameText, { flex: 1 }]}>{clocked ? `${long(lay.said)}${lay.sure ? '' : ', a usual length until you set one'}` : 'In order. Set a length to see it to scale.'}</Text>
          {[['Zoom out', '\u2212', z > 0, () => setZ(z - 1)], ['Zoom in', '+', z < ZOOMS.length - 1, () => setZ(z + 1)]].map(([l, t, ok, go]) => <Pressable key={l} accessibilityRole="button" accessibilityLabel={l} accessibilityState={{ disabled: !ok }} disabled={!ok} onPress={go} style={({ hovered }) => [s.zoom, hovered && { backgroundColor: c.raised }, !ok && { opacity: 0.35 }]}><Text maxFontSizeMultiplier={1.2} style={s.zoomText}>{t}</Text></Pressable>)}
        </View>
      )}
      <ScrollView style={maxHeight ? { maxHeight } : null} nestedScrollEnabled>
        <View style={{ flexDirection: 'row' }}>
          {!thin && <View style={{ width: NAME, paddingTop: 20 }}>{shown.map(name)}</View>}
          <ScrollView ref={hs} horizontal nestedScrollEnabled scrollEventThrottle={16} onScroll={(e) => { x0.current = e.nativeEvent.contentOffset.x; }} style={{ flex: 1 }}>
            {w > 0 && (
              <View style={{ width: wide }}>
                <Pressable accessible={false} tabIndex={-1} onPress={ruler} style={{ height: 20 }}>{clocked && ticksOf(lay.total, wide).map((t) => <View key={t} pointerEvents="none" style={[s.tick, { left: px(t) }]}><Text maxFontSizeMultiplier={1.1} style={s.tickText}>{clock(t)}</Text></View>)}</Pressable>
                {shown.map((r) => <View key={r[0]} style={[s.track, { height: r[2] }]}>{draw(r)}</View>)}
                {at && <View pointerEvents="none" style={[s.head, { left: px(at.start) - 1 }]}><View style={s.headTop} /></View>}
              </View>
            )}
          </ScrollView>
        </View>
        {!thin && away.length > 0 && <View style={s.back}><Text maxFontSizeMultiplier={1.3} style={s.nameText}>Show</Text>{away.map(([id, label]) => <Pressable key={id} accessibilityRole="button" accessibilityLabel={`Show ${label}`} onPress={() => flip(id)} style={({ hovered }) => [s.chip, hovered && { backgroundColor: c.raised }]}><Icon name="plus" size={13} color={c.muted} /><Text maxFontSizeMultiplier={1.3} style={s.nameText}>{label}</Text></Pressable>)}</View>}
      </ScrollView>
    </View>
  );
}
const s = StyleSheet.create({
  tools: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 36, paddingLeft: 12, paddingRight: 6, backgroundColor: c.head }, title: { fontFamily: f.bold, fontSize: 13, color: c.fg },
  zoom: { width: 36, height: 32, borderRadius: 5, alignItems: 'center', justifyContent: 'center' }, zoomText: { fontFamily: f.mid, fontSize: 20, lineHeight: 24, color: c.fg },
  name: { justifyContent: 'center', paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: c.soft }, nameText: { fontFamily: f.mid, fontSize: 12.5, color: c.muted },
  track: { borderBottomWidth: 1, borderBottomColor: c.soft }, tick: { position: 'absolute', top: 0, bottom: 0, borderLeftWidth: 1, borderLeftColor: c.line, paddingLeft: 4 }, tickText: { fontFamily: f.body, fontSize: 11, color: c.muted, fontVariant: ['tabular-nums'] },
  bar: { position: 'absolute', top: 2, bottom: 2, borderRadius: 3, justifyContent: 'center', paddingHorizontal: 5, overflow: 'hidden' }, barText: { fontFamily: f.mid, fontSize: 12, color: c.fg },
  blankBar: { backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.muted },
  gap: { position: 'absolute', top: 2, bottom: 2, borderRadius: 3, backgroundColor: c.goldWash, alignItems: 'center', justifyContent: 'center' }, gapText: { fontFamily: f.bold, fontSize: 12, color: c.gold },
  away: { position: 'absolute', top: 4, bottom: 4, alignItems: 'center', justifyContent: 'center', borderTopWidth: 0 }, awayText: { fontFamily: f.mid, fontSize: 11.5, color: c.bad, backgroundColor: c.panel, paddingHorizontal: 6 },
  end: { position: 'absolute', top: -3, width: 8, height: 8, borderRadius: 4 },
  head: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: c.gold }, headTop: { position: 'absolute', top: 0, left: -4, width: 10, height: 10, borderRadius: 2, backgroundColor: c.gold, transform: [{ rotate: '45deg' }] },
  back: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6 }, chip: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 30, paddingHorizontal: 9, borderRadius: 5, borderWidth: 1, borderColor: c.line },
});
