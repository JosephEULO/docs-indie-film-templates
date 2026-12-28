// The beats beside the script: a list in the panel, and a strip to scale above the page. Tap a beat to go to its pages. The one the
// cursor is in is lit, and a beat with no pages yet can start its own.
import { useEffect, useRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as SP from '../../../web/src/lib/screenplay.js';
import { addBeat, editBeat, homeOf } from '../../../web/src/lib/storyBoard.js';
import { LIMITS } from '../../../web/src/lib/storyPlan.js';
import { topOf } from '../../../web/src/lib/storyScript.js';
import { post } from '../lib/api';
import { stepBeat, toPages, useTie } from '../lib/beside';
import { tintOf, wordsOf } from '../lib/board';
import { many } from '../lib/calls';
import { useAction, useKeyboardUp, useLayout } from '../lib/hooks';
import { pagesOf } from '../lib/scenes';
import { c, f, paper } from '../theme';
import { Pick } from './forms';
import { usePlanBeside } from './Plan';
import Timeline, { long } from './Timeline';
import { Btn, ErrorNote, Loading, T } from './ui';

const say = (e) => `${pagesOf(e)} ${e > 8 ? 'pages' : 'page'}`;
/** Goes to a beat's pages, or opens it in the panel when it has none. It looks at the script as it is now: a move from the board may have just shifted the lines. */
export function goToBeat(tie, ed, id, open) { const top = ed.get().els.find((e) => e.beat === id); if (top) { ed.tie.pick(''); ed.goTo(top.id); return true; } ed.tie.pick(id); open?.(); return false; }

/** Above the page. It steps aside for a phone's keyboard, and on a phone held sideways. */
export function Strip({ tie, ed, open }) {
  const { layout, height } = useLayout(); const up = useKeyboardUp(); if (up || layout === 'short' || height < 520 || !tie.beats.length) return null;
  return <View style={s.strip}><Timeline thin b={tie} sel={tie.sel} pick={({ id }) => goToBeat(tie, ed, id, open)} /></View>;
}
/** The board and the script say different things, and nobody here moved anything, so they choose. */
export function TwoOrders({ tie, ed, x }) {
  const spot = `orders:${ed.id}`; const sign = `${tie.order.join()}|${tie.runs.map((r) => r.beat).join()}`; if (tie.agree || tie.moved || !ed.canEdit || !tie.canEdit || x.kept[spot] === sign) return null;
  return (
    <View accessibilityRole="alert" style={s.note}>
      <T kind="strong">The beats and the pages are in different orders.</T>
      <View style={s.wrap}><Btn small onPress={() => ed.tie.arrange(tie.order, tie.known)}>Move the pages to match the beats</Btn><Btn small onPress={() => toPages(tie)}>Move the beats to match the pages</Btn><Btn small quiet onPress={() => { x.kept[spot] = sign; ed.say(''); }}>Leave it for now</Btn></View>
    </View>
  );
}

/** The panel. Without a story to read beats from, it offers to start one. */
export default function Beats({ x, ed, w, away }) {
  const a = useAction(); if (w.story) return <On key={w.story} x={x} ed={ed} w={w} away={away} />;
  return (
    <View style={{ gap: 12 }}>
      <T>This project's story has no beats yet. Start it here, and the beats you write show up beside the script.</T>
      {ed.canEdit && <Btn main disabled={a.busy} onPress={() => a.run(async () => ed.tie.story((await post(`/api/projects/${x.project.id}/plan`)).item.id))}>Start this story</Btn>}<ErrorNote error={a.error} />
    </View>
  );
}
function On({ x, ed, w, away }) {
  const p = usePlanBeside(w.story, x.kept); const tie = useTie(p, w); const router = useRouter(); if (!tie) return p.error ? <ErrorNote error={p.error} /> : <Loading />;
  const { beats, now, sel, act, joins, parked } = tie; const both = ed.canEdit && tie.canEdit; const line = w.els.find((e) => e.id === w.focusId); const top = line && w.els.find((e) => e.id === topOf(w.els, line.id)); const free = both && top && !(top.beat && tie.known.has(top.beat));
  const written = beats.filter((b) => tie.run(b.id)).length; const eps = now.type === 'Series' && now.episodes > 0 && !tie.runs.some((r) => r.beat);
  const add = (after, start) => { const r = addBeat(now, { after, ep: tie.ep }); act(r.change, 'adding the beat'); if (start) ed.tie.start(r.id, line.id, new Set([...tie.known, r.id])); else ed.tie.pick(r.id); };
  return (
    <View style={{ gap: 12 }}>
      {eps && <Pick bare label="Which part of the series this script is" value={tie.ep ?? 0} onChange={(v) => tie.look({ ep: v || null })} options={[[0, 'The whole season'], ...Array.from({ length: now.episodes }, (_, i) => [i + 1, `Episode ${i + 1}`])]} style={{ marginTop: 0 }} />}
      <T kind="small">{!beats.length ? 'No beats yet. A beat is one thing that happens.' : `${written === beats.length ? 'Every beat has pages' : `${written} of ${many(beats.length, 'beat')} ${written === 1 ? 'has' : 'have'} pages`}. Tap one to go to it.`}</T>
      {joins.length > 0 && <View style={s.joins}><T style={{ flex: 1 }}>{many(joins.length, 'new join')} to read across</T><Btn small onPress={() => { const i = joins.findIndex((e) => e.id === w.focusId); ed.goTo(joins[(i + 1) % joins.length].id); away(); }}>{joins.length > 1 ? 'Next one' : 'Go to it'}</Btn></View>}
      <View style={{ marginHorizontal: -8 }}>
        {beats.map((b, i) => { const on = b.id === sel; const e = tie.lens.get(b.id); const has = Boolean(tie.run(b.id)); const home = homeOf(now, b); return (
          <View key={b.id} style={on && s.open}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Beat ${i + 1}, ${wordsOf(b)}, ${has ? say(e) : 'no pages yet'}`} accessibilityState={{ selected: on }} onPress={() => { if (goToBeat(tie, ed, b.id)) away(); }} style={({ hovered }) => [s.row, hovered && !on && { backgroundColor: c.raised }]}>
              <View style={[s.chip, { backgroundColor: has ? (home ? tintOf(now.stories.find((q) => q.id === home)) : '#6d6552') : 'transparent', borderColor: has ? 'transparent' : c.line }]}><Text maxFontSizeMultiplier={1.2} style={[s.chipText, !has && { color: c.muted }]}>{i + 1}</Text></View>
              {!on && <Text numberOfLines={2} style={[s.words, !has && { color: c.muted }]}>{wordsOf(b)}</Text>}{on && <View style={{ flex: 1 }} />}<T kind="small">{has ? say(e) : on ? 'No pages yet' : ''}</T>
            </Pressable>
            {on && <One b={b} i={i} has={has} e={e} tie={tie} ed={ed} both={both} away={away} line={free ? top : null} board={x.has('board') ? () => { x.kept.boardAt = b.id; router.navigate(x.to('board')); } : null} fresh={w.picked === b.id && !b.text} />}
          </View>
        ); })}
      </View>
      {both && <View style={s.wrap}><Btn small disabled={beats.length >= LIMITS.beats} onPress={() => add(sel)}>Add a beat</Btn>{free && beats.length > 0 && <Btn small onPress={() => add(tie.here, true)}>New beat from this line</Btn>}</View>}
      {parked.length > 0 && <View style={{ gap: 4 }}><T kind="strong">Parked, still in the script</T>{parked.map((b) => <Pressable key={b.id} accessibilityRole="button" onPress={() => { goToBeat(tie, ed, b.id); away(); }} style={({ hovered }) => [s.row, { marginHorizontal: -8 }, hovered && { backgroundColor: c.raised }]}><Text numberOfLines={2} style={s.words}>{wordsOf(b)}</Text><T kind="small">{say(tie.lens.get(b.id))}</T></Pressable>)}</View>}
    </View>
  );
}
function One({ b, i, has, e, tie, ed, both, away, line, board, fresh }) {
  const box = useRef(null); useEffect(() => { if (!fresh) return undefined; const t = setTimeout(() => box.current?.focus(), 60); return () => clearTimeout(t); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const set = (text) => tie.change((n) => editBeat(n, b.id, { text })); const last = tie.beats.length - 1; const quote = line && (SP.displayText(line) || 'an empty line');
  return (
    <View style={{ gap: 10, paddingHorizontal: 8, paddingBottom: 12 }}>
      {both ? <TextInput ref={box} accessibilityLabel="What happens in this beat" multiline scrollEnabled={Platform.OS === 'web'} maxLength={LIMITS.beat} value={b.text} onChangeText={set} placeholder={b.hint || 'What happens?'} placeholderTextColor="#7d745f" style={s.box} /> : <Text style={s.box}>{wordsOf(b)}</Text>}
      {has && b.mins ? <T kind="small">Planned for {long(b.mins)}. Its pages run about {long(Math.max(0.5, Math.round(e / 4) / 2))}, at a minute a page.</T> : null}
      {!has && both && <Btn main style={{ alignSelf: 'stretch' }} onPress={() => { ed.tie.write(b.id, tie.order, tie.known); away(); }}>Write its pages</Btn>}
      {!has && line && <View style={{ gap: 6 }}><T kind="small">Or, if it's already written, put your cursor where it starts. You're on:</T><Text numberOfLines={2} style={s.quote}>{quote}</Text><Btn small onPress={() => ed.tie.start(b.id, line.id, tie.known)}>It starts at this line</Btn></View>}
      {both && <View style={s.wrap}><Btn small disabled={!i} onPress={() => stepBeat(tie, b.id, -1)}>Move earlier</Btn><Btn small disabled={i === last} onPress={() => stepBeat(tie, b.id, 1)}>Move later</Btn></View>}
      <View style={[s.wrap, { marginLeft: -12 }]}>{board && <Btn small quiet onPress={board}>Open it on the board</Btn>}{has && both && <Btn small quiet onPress={() => ed.tie.letGo(b.id)}>Untie its pages</Btn>}</View>
    </View>
  );
}
const grow = Platform.OS === 'web' ? { fieldSizing: 'content' } : null;
const s = StyleSheet.create({
  strip: { paddingHorizontal: 12, paddingVertical: 6, backgroundColor: c.head, borderBottomWidth: 1, borderBottomColor: c.desk }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { gap: 8, paddingVertical: 10, paddingHorizontal: 16, backgroundColor: c.raised, borderBottomWidth: 1, borderBottomColor: c.line },
  joins: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 5, backgroundColor: c.goldWash },
  open: { backgroundColor: c.raised, borderRadius: 6 }, row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingHorizontal: 8, paddingVertical: 7, borderRadius: 5 },
  chip: { width: 26, height: 24, borderRadius: 4, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }, chipText: { fontFamily: f.bold, fontSize: 12.5, color: '#fff' }, words: { flex: 1, fontFamily: f.body, fontSize: 14.5, lineHeight: 20, color: c.fg },
  box: { backgroundColor: paper.sheet, color: paper.ink, borderRadius: 4, padding: 10, minHeight: 66, fontFamily: f.body, fontSize: 15.5, lineHeight: 22, textAlignVertical: 'top', outlineColor: c.gold, ...grow },
  quote: { fontFamily: f.script, fontSize: 14, lineHeight: 19, color: c.fg, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: c.gold },
});
