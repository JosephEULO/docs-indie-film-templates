// The page itself, and the bar under it that says what kind of line you're on. Enter, Tab and the arrow keys work on a keyboard; on a
// phone the bar does what Tab would.
import { memo, useEffect, useRef, useState } from 'react';
import { FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as SP from '../../../web/src/lib/screenplay.js';
import { many } from '../lib/calls';
import { boxFor, caps, FULL, HINT, openOn, rowOf, SHORT, SIZE } from '../lib/editor';
import { c, f, paper } from '../theme';
import { T } from './ui';

const WEB = Platform.OS === 'web';

export default function EditorPage({ ed, w, tie, onBeat, onComments }) {
  const [room, setRoom] = useState(0); const list = useRef(null); const done = useRef(0); const seen = useRef(new Set()); const retry = useRef(null);
  const old = w.looking; const els = old?.els ?? w.els; const info = old?.info ?? w.info; const open = old ? new Map() : openOn(w.comments); const { want } = w;
  const sheet = Math.min(room >= 700 ? room - 40 : room, 720); const pad = sheet >= 664 ? (sheet - FULL) / 2 : sheet >= 480 ? 40 : 28; const col = Math.min(FULL, sheet - pad * 2);
  // A line far off the screen isn't drawn yet, so the list goes there first and the line takes the cursor once it's there.
  useEffect(() => { if (!want || old || !room) return; const index = els.findIndex((e) => e.id === want.id); if (index < 0) return; if (done.current < want.n || (!WEB && !seen.current.has(want.id))) list.current?.scrollToIndex({ index, viewPosition: 0.3, animated: false }); }, [want?.n, Boolean(room)]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const only = w.els.length === 1 && !w.els[0].text; if (only && ed.canEdit) ed.spot(w.els[0].id, 0); return () => clearTimeout(retry.current); }, [ed]);   // eslint-disable-line react-hooks/exhaustive-deps
  const watch = useRef(({ viewableItems }) => { seen.current = new Set(viewableItems.map((v) => v.key)); }).current;
  return (
    <View style={{ flex: 1, backgroundColor: c.desk }} key="page">
      <View style={{ flex: 1 }} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
        {room > 0 && (
          <FlatList ref={list} data={els} keyExtractor={(e) => e.id} keyboardShouldPersistTaps="always" keyboardDismissMode="interactive" initialNumToRender={30} windowSize={9} maxToRenderPerBatch={24} style={{ flex: 1 }} contentContainerStyle={{ alignItems: 'center', paddingVertical: room >= 700 ? 20 : 0 }}
            onViewableItemsChanged={watch} onScrollToIndexFailed={({ index, averageItemLength }) => { list.current?.scrollToOffset({ offset: averageItemLength * index, animated: false }); clearTimeout(retry.current); retry.current = setTimeout(() => list.current?.scrollToIndex({ index, viewPosition: 0.3, animated: false }), 60); }}
            ListHeaderComponent={<View style={[s.edge, { width: sheet, height: room >= 700 ? 56 : 24 }]} />}
            ListFooterComponent={<View style={{ width: sheet }}><Pressable accessible={false} onPress={() => { const z = els.at(-1); if (z && ed.canEdit && !old) ed.spot(z.id, 'end'); }} style={[s.edge, { height: 160 }]} /><T kind="small" style={{ textAlign: 'center', padding: 14 }}>{many(info.scenes.length, 'scene')}, about {many(info.pageCount, 'page')}</T></View>}
            renderItem={({ item: e, index }) => <Line ed={ed} el={e} top={index === 0} sheet={sheet} pad={pad} col={col} label={e.type === 'scene' ? info.numbers.get(e.id) || '' : ''} page={info.pageStarts.get(e.id)} notes={open.get(e.id) || 0} want={!old && want?.id === e.id ? want : null} done={done} lit={!old && w.focusId === e.id} still={Boolean(old) || !ed.canEdit || Boolean(e.omitted)} onComments={onComments} {...tie?.lines.get(e.id)} joined={Boolean(tie && e.join)} onBeat={onBeat} />} />
        )}
      </View>
      {ed.canEdit && !old && <Bar ed={ed} w={w} />}
    </View>
  );
}

const Line = memo(function Line({ ed, el, top, sheet, pad, col, label, page, notes, want, done, lit, still, onComments, rail, beat, name, joined, onBeat }) {
  const ref = useRef(null); const box = boxFor(el.type, col); const big = caps(el.type); const wide = col - box.left - box.right;
  useEffect(() => {
    const n = ref.current; if (!want || !n || want.n <= done.current) return; done.current = want.n; const at = want.at === 'end' ? el.text.length : Math.min(want.at, el.text.length); ed.focus(el.id); ed.caret(el.id, at, at);
    if (WEB) { if (!still) { n.focus({ preventScroll: true }); n.setSelectionRange(at, at); } n.scrollIntoView({ block: want.center ? 'center' : 'nearest' }); }
    else if (!still && !want.center) { n.focus(); requestAnimationFrame(() => n.setSelection?.(at, at)); }
  });
  const text = [s.text, el.type === 'transition' && { textAlign: 'right' }]; const key = (e) => (WEB ? webKey(e, ed, el, wide) : phoneKey(e, ed, el));
  return (
    <View style={[s.row, { width: sheet, paddingHorizontal: pad, paddingTop: top ? 0 : SP.LAYOUT[el.type].before * 19 }]}>
      {page ? <View style={[s.turn, { marginHorizontal: -pad, paddingRight: 12 }]}><Text style={s.pageNo}>{page}.</Text></View> : null}
      {rail ? <View pointerEvents="none" style={[s.rail, { backgroundColor: rail }]} /> : null}
      {beat ? <Pressable accessibilityRole="button" accessibilityLabel={`Beat ${name}`} onPress={() => onBeat(beat)} style={[s.beat, { marginHorizontal: -pad, paddingHorizontal: Math.max(12, pad - 18) }]}><View style={[StyleSheet.absoluteFill, { backgroundColor: rail, opacity: 0.16 }]} /><Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={s.beatText}>{name}</Text></Pressable> : null}
      {joined ? <View style={[s.join, { marginHorizontal: -pad + 12 }]}><Text maxFontSizeMultiplier={1.3} style={[s.beatText, { flex: 1 }]}>{el.added ? 'This heading was added for the move. Read across the join.' : 'This join is new. Read across it.'}</Text>{ed.canEdit && <Pressable accessibilityRole="button" hitSlop={8} onPress={() => ed.tie.smooth(el.id)} style={({ hovered }) => [s.ok, hovered && { backgroundColor: '#e4d6ae' }]}><Text maxFontSizeMultiplier={1.3} style={[s.beatText, { fontFamily: f.bold }]}>It reads well</Text></Pressable>}</View> : null}
      <View>
        {lit && !still && <View style={[s.lit, { left: -pad + (rail ? 5 : 0) }]} />}
        {label ? <><Text accessible={false} style={[s.no, { left: -pad + 5, width: pad - (pad >= 40 ? 17 : 10), textAlign: 'right' }]}>{label}</Text>{pad >= 40 && <Text accessible={false} style={[s.no, { right: -pad + 5, width: pad - 10 }]}>{label}</Text>}</> : null}
        <View style={{ marginLeft: box.left, marginRight: box.right }}>
          {still ? <Text ref={ref} onPress={ed.canEdit ? () => ed.focus(el.id) : undefined} maxFontSizeMultiplier={1.3} style={[text, el.omitted && { color: paper.soft }]}>{SP.displayText(el) || ' '}</Text> : (
            <>
              {/* In a browser a text box doesn't grow with its words, so the same words behind it hold the space open. */}
              {WEB && <Text aria-hidden style={[text, big && s.big, { opacity: 0 }]}>{el.text || HINT[el.type]}</Text>}
              <TextInput ref={ref} multiline scrollEnabled={false} submitBehavior="submit" maxFontSizeMultiplier={1.3} accessibilityLabel={SP.TYPE_LABELS[el.type]} placeholder={lit ? HINT[el.type] : ''} placeholderTextColor={paper.faint} selectionColor={WEB ? undefined : '#b98500'} cursorColor={WEB ? undefined : paper.ink}
                autoCapitalize={big ? 'characters' : 'sentences'} autoCorrect={!big} spellCheck={!big} value={!WEB && big ? el.text.toUpperCase() : el.text} onChangeText={(t) => ed.type(el.id, t)} onFocus={() => ed.focus(el.id)} onSelectionChange={(e) => ed.caret(el.id, e.nativeEvent.selection.start, e.nativeEvent.selection.end)}
                onSubmitEditing={WEB ? undefined : () => ed.enter(el.id)} onKeyPress={key} style={[text, s.input, WEB && s.over, WEB && big && s.big]} />
            </>
          )}
        </View>
        {el.revision ? <Text accessibilityLabel={`${el.revision} revision`} style={[s.star, { right: -pad + (label && pad >= 40 ? 26 : 8) }]}>*</Text> : null}
        {notes > 0 && <Pressable accessibilityRole="button" accessibilityLabel={many(notes, 'open comment')} hitSlop={8} onPress={() => onComments(el.id)} style={[s.badge, { right: -pad + 4, top: label && pad >= 40 ? 21 : 0 }]}><Text style={s.badgeText}>{notes}</Text></Pressable>}
      </View>
    </View>
  );
});

function phoneKey(e, ed, el) { if (e.nativeEvent.key === 'Backspace') { const { start, end } = ed.where(); if (start === 0 && end === 0) ed.joinUp(el.id); } }
function webKey(e, ed, el, wide) {
  const k = e.key; const mod = e.metaKey || e.ctrlKey; const { selectionStart: start, selectionEnd: end, value } = e.target; const stop = () => e.preventDefault(); const { names } = ed.get(); if (e.nativeEvent.isComposing) return; ed.caret(el.id, start, end);
  if (names?.id === el.id) { if (k === 'ArrowDown' || k === 'ArrowUp') { stop(); ed.turnNames(k === 'ArrowDown' ? 1 : -1); return; } if (k === 'Escape') { stop(); ed.dropNames(); return; } if (k === 'Tab' || (k === 'Enter' && !e.shiftKey)) { stop(); ed.pickName(names.items[names.on], k === 'Enter'); return; } }
  if (mod && k.toLowerCase() === 's') { stop(); ed.save({ manual: true }); return; } if (mod && k.toLowerCase() === 'z') { stop(); if (e.shiftKey) ed.redo(); else ed.undo(); return; } if (mod && k.toLowerCase() === 'y') { stop(); ed.redo(); return; }
  const n = /^Digit([1-8])$/.exec(e.code); if (n && (e.ctrlKey || e.altKey)) { stop(); ed.setType(el.id, SP.TYPES[n[1] - 1]); return; }
  if (k === 'Enter') { stop(); ed.enter(el.id, { shift: e.shiftKey }); return; } if (k === 'Tab') { stop(); ed.setType(el.id, SP.tabType(el.type, e.shiftKey)); return; }
  if (k === 'Backspace' && start === 0 && end === 0) { stop(); ed.joinUp(el.id); return; } if (k === 'Delete' && start === end && end === value.length) { stop(); ed.joinDown(el.id); return; }
  if ((k === 'ArrowUp' || k === 'ArrowDown') && !e.shiftKey && !mod) { const up = k === 'ArrowUp'; const row = rowOf(value, start, wide); if (up ? row.first : row.last) { stop(); ed.next(el.id, up ? -1 : 1); } }
}

function Bar({ ed, w }) {
  const el = w.els.find((e) => e.id === w.focusId); const { names } = w;
  const chip = (key, word, on, go, off) => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: Boolean(on), disabled: Boolean(off) }} aria-pressed={Boolean(on)} disabled={off} onPress={go} style={({ hovered }) => [s.chip, hovered && { backgroundColor: c.raised }, on && { backgroundColor: c.goldWash }, off && { opacity: 0.4 }]}><Text maxFontSizeMultiplier={1.4} style={[s.chipText, on && { color: c.gold, fontFamily: f.bold }]}>{word}</Text></Pressable>;
  return (
    <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} accessibilityLabel={names ? 'Names in this script' : 'Kind of line'} style={s.bar} contentContainerStyle={s.chips}>
      {names ? names.items.map((n, i) => chip(n, n, i === names.on, () => ed.pickName(n))) : <>{SP.TYPES.map((t) => chip(t, SHORT[t], el?.type === t, () => ed.setType(el.id, t), !el || el.omitted))}<View style={s.gap} />{chip('cut', 'Delete line', false, () => ed.cut(el.id), !el || el.omitted)}</>}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  rail: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 }, beat: { minHeight: 30, justifyContent: 'center', marginTop: 10, marginBottom: 8 }, beatText: { fontFamily: f.mid, fontSize: 13, lineHeight: 18, color: paper.ink },
  join: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8, paddingLeft: 10, borderWidth: 1, borderColor: '#c9a13b', borderRadius: 4, backgroundColor: '#f6ecd0' }, ok: { minHeight: 36, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 4 },
  edge: { backgroundColor: paper.sheet }, row: { backgroundColor: paper.sheet },
  text: { fontFamily: f.script, fontSize: SIZE.font, lineHeight: SIZE.line, color: paper.ink }, big: { textTransform: 'uppercase' },
  input: { padding: 0, margin: 0, borderWidth: 0, backgroundColor: 'transparent', textAlignVertical: 'top' }, over: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%', outlineStyle: 'none', overflow: 'hidden', resize: 'none', caretColor: paper.ink, colorScheme: 'light' },
  lit: { position: 'absolute', top: 1, bottom: 1, width: 3, backgroundColor: '#d9a000' }, no: { position: 'absolute', top: 0, fontFamily: f.script, fontSize: 13, lineHeight: SIZE.line, color: paper.soft },
  star: { position: 'absolute', top: 0, fontFamily: f.script, fontSize: SIZE.font, lineHeight: SIZE.line, color: paper.ink },
  badge: { position: 'absolute', minWidth: 20, height: 20, borderRadius: 4, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: c.gold }, badgeText: { fontFamily: f.bold, fontSize: 12, color: c.goldInk },
  turn: { borderTopWidth: 1, borderStyle: 'dashed', borderTopColor: paper.line, alignItems: 'flex-end', paddingTop: 4, marginBottom: 6 }, pageNo: { fontFamily: f.script, fontSize: 13, color: paper.soft },
  bar: { flexGrow: 0, backgroundColor: c.head, borderTopWidth: 1, borderTopColor: c.desk }, chips: { alignItems: 'center', paddingHorizontal: 6, gap: 2, minHeight: 46 }, chip: { minHeight: 40, paddingHorizontal: 11, borderRadius: 5, justifyContent: 'center' }, chipText: { fontFamily: f.mid, fontSize: 13.5, color: c.fg }, gap: { width: 1, height: 22, marginHorizontal: 6, backgroundColor: c.line },
});
