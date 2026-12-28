// The director's vision book (module 'vision_book'): how the film should feel, the director's statement, the references, the looks, and
// a look for every scene. It can be opened on the first day or the last, and nothing in it has to be filled in.
import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { addLook, giveLook, LIMITS, NAMES, scenesWith, withLooks } from '../../../web/src/lib/visionBook.js';
import { get, patch, post } from '../lib/api';
import { savedWord } from '../lib/draft';
import { useDraft, useLayout } from '../lib/hooks';
import { pagesOf } from '../lib/scenes';
import { lookName, makeVision, stripOf } from '../lib/vision';
import { c, f } from '../theme';
import { Icon } from './icons';
import { Clash, Head, useOpen, WithStory, Words } from './Plan';
import { Bars, LookMark, LookStrip } from './VisionParts';
import Wall, { AddRefs } from './VisionWall';
import { Btn, ErrorNote, Loading, T } from './ui';

/** Kept where the project keeps things, so the screen and the panel beside it hold the same book. */
const bookFor = (itemId, kept = {}) => (kept[`vision:${itemId}`] ??= Object.assign(makeVision(itemId, { get, patch, post }), { itemId }));
export function useBook(itemId, kept) { const hold = useRef(null); hold.current ??= bookFor(itemId, kept); const had = useRef(false); if (!had.current) { had.current = true; hold.current.pictures.wall(); } return useOpen(hold.current); }
export function useBookBeside(itemId, kept) { const v = bookFor(itemId, kept); return { ...useDraft(v.d), ...v }; }

export const ProjectVision = ({ x }) => <WithStory x={x} title="Director's vision book" part="vision">{(id) => <OnProject key={id} id={id} x={x} />}</WithStory>;
function OnProject({ id, x }) {
  const p = useBook(id, x.kept); const router = useRouter();
  return <Vision p={p} sel={x.card.open?.id} pick={(o) => x.card.show(o && { ...o, book: id })} onScript={x.has('script') ? () => router.navigate(x.to('script')) : null} />;
}

const TABS = [['book', 'Book'], ['refs', 'References'], ['scenes', 'Scenes']];
export default function Vision({ p, sel, pick, onScript }) {
  const { layout } = useLayout(); const [wide, setWide] = useState(0); const scroll = useRef(null); const spots = useRef({}); const { now, all, ui } = p;
  if (!now) return p.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={p.error} /><Btn onPress={p.d.reload}>Try again</Btn></View> : <Loading />;
  const { canEdit } = all; const { clash, tab = 'book' } = ui; const phone = layout === 'compact'; const pad = phone ? 14 : 20; const scenes = withLooks(now, all.scenes ?? []); const inner = Math.min(wide, tab === 'refs' ? 1500 : 940) - pad * 2;
  const go = (id) => { p.d.look({ tab: id }); scroll.current?.scrollTo({ y: 0, animated: false }); };
  const toScene = (n) => { const el = spots.current[n]; const inside = scroll.current?.getInnerViewRef?.(); if (el && inside) el.measureLayout(inside, (_x, y) => scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: true }), () => {}); };
  const parts = { p, now, canEdit, scenes, sel, pick, go, width: inner, phone };
  return (
    <View key="vision" onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ flex: 1 }}>
      <View style={[s.top, { paddingHorizontal: pad - 8 }]}>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 2 }}>{TABS.map(([id, label]) => <Pressable key={id} accessibilityRole="tab" aria-selected={tab === id} accessibilityState={{ selected: tab === id }} onPress={() => go(id)} style={({ hovered }) => [s.tab, hovered && { backgroundColor: c.raised }, tab === id && { backgroundColor: c.goldWash }]}><Text maxFontSizeMultiplier={1.3} style={[s.tabText, tab === id && { color: c.gold }]}>{label}</Text></Pressable>)}</View>
        <View style={{ flex: 1 }} />
        {canEdit && ui.undo ? <Pressable accessibilityRole="button" accessibilityLabel={`Undo ${ui.undo}`} onPress={p.undo} style={({ hovered }) => [s.undo, hovered && { backgroundColor: c.raised }]}><Icon name="undo" size={18} color={c.muted} />{!phone && <Text style={[s.tabText, { color: c.muted }]}>Undo</Text>}</Pressable> : null}
        {canEdit && <T kind="small" accessibilityLiveRegion="polite" style={{ minWidth: 44 }}>{clash ? 'Not saved' : savedWord(p)}</T>}
      </View>
      {tab === 'scenes' && scenes.length > 0 && <View style={{ paddingHorizontal: pad, paddingBottom: 10 }}><Strip scenes={scenes} height={layout === 'short' ? 30 : phone ? 44 : 60} onPress={toScene} />{canEdit && now.looks.length > 0 && <Brush now={now} at={brushOf(p)} set={(brush) => p.d.look({ brush })} />}</View>}
      {wide > 0 && (
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 6, paddingBottom: 48 }}>
          <View style={{ width: inner, alignSelf: 'center', gap: 18 }}>
            {p.saveError && !clash && <View style={s.row}><T color={c.bad} style={{ flexShrink: 1 }}>{p.saveError.message}</T><Btn small onPress={p.d.save}>Try again</Btn></View>}
            {clash && <Clash clash={clash} settle={p.settle} names={NAMES} own={['feel', 'statement']} />}
            {tab === 'refs' ? <Wall {...parts} /> : tab === 'scenes' ? <Scenes {...parts} project={all.project} has={all.scenes !== null} onScript={onScript} spots={spots} /> : <Book {...parts} />}
          </View>
        </ScrollView>
      )}
    </View>
  );
}
const brushOf = (p) => (p.ui.brush === '' || p.now.looks.some((l) => l.id === p.ui.brush) ? p.ui.brush : p.now.looks[0]?.id ?? '');

function Book({ p, now, canEdit, scenes, sel, pick, go, width, phone }) {
  const { change } = p.d; const blank = !now.refs.length && !now.looks.length; const given = scenes.filter((x) => x.look).length;
  const make = () => { const r = addLook(now); p.act(r.change, 'adding the look'); pick({ id: r.id, kind: 'look', fresh: true }); };
  return (
    <View style={{ gap: 30, paddingTop: 6 }}>
      {given > 0 && <Strip scenes={scenes} height={phone ? 34 : 46} onPress={() => go('scenes')} />}
      {blank && canEdit && !now.statement.trim() && (
        <View style={s.ask}><T kind="h2" accessibilityRole="header">Do you have any visual references?</T><T>Stills, photos, paintings, a street you walked past. They're a good place to start, and a book can start without them.</T><AddRefs p={p} pick={pick} main onAdded={() => go('refs')} /></View>
      )}
      <View style={{ gap: 8 }}>
        <T kind="small">How should it feel?</T>
        {canEdit ? <TextInput accessibilityLabel="How should it feel?" multiline scrollEnabled={Platform.OS === 'web'} maxLength={LIMITS.feel} maxFontSizeMultiplier={1.4} value={now.feel} onChangeText={(feel) => change({ feel: feel.replace(/\n/g, ' ') })} placeholder="Like being the only one awake." placeholderTextColor={c.faint} style={[s.feel, phone && { fontSize: 27, lineHeight: 34 }, grow]} /> : <Text style={[s.feel, !now.feel && { color: c.muted }]}>{now.feel || 'Not said yet.'}</Text>}
      </View>
      <View style={{ gap: 12 }}><Head title="Director's statement" say="Why this story, why you, and what you want people to leave with. Your crew reads this first." /><Words label="Director's statement" value={now.statement} max={LIMITS.statement} canEdit={canEdit} onChange={(statement) => change({ statement })} hint="I want to make this because" min={130} /></View>
      <View style={{ gap: 12 }}>
        <Head title="Looks" say="A look is how part of the film is seen: its colors, its light, and the pictures it comes from. Most films have two or three." />
        {now.looks.map((l) => <LookStrip key={l.id} v={p} book={now} look={l} on={sel === l.id} height={width > 560 ? 148 : 104} scenes={scenesWith(now, scenes, l.id).length} onPress={() => pick({ id: l.id, kind: 'look' })} />)}
        {!now.looks.length && !canEdit && <T kind="small">No looks yet.</T>}
        {canEdit && now.looks.length < LIMITS.looks && <View style={s.row}><Btn onPress={make}>{now.looks.length ? 'Add a look' : 'Make the first look'}</Btn>{now.refs.length > 0 && !now.looks.length && <T kind="small" style={{ flexShrink: 1 }}>Or open a reference and make one from its colors.</T>}</View>}
      </View>
    </View>
  );
}

/** The film from first scene to last, each as wide as it is long, in the colors of its look. */
function Strip({ scenes, height, onPress }) {
  const given = scenes.filter((x) => x.look).length;
  return (
    <View accessibilityLabel={`The film in color: ${given} of ${scenes.length} scenes have a look`} style={[s.strip, { height }]}>
      {stripOf(scenes).map((x, i) => <Pressable key={`${x.number}${i}`} accessible={false} tabIndex={-1} onPress={() => onPress(i)} style={{ flexGrow: x.share, flexShrink: 1, flexBasis: 0, minWidth: 1 }}>{x.look ? <Bars colors={x.look.colors.length ? x.look.colors : [c.faint]} style={{ flex: 1 }} /> : <View style={{ flex: 1, backgroundColor: c.head, borderBottomWidth: 2, borderBottomColor: c.line }} />}</Pressable>)}
    </View>
  );
}
/** The look in hand. Tap scenes to give it to them. */
function Brush({ now, at, set }) {
  const one = (id, body, label) => <Pressable key={id || 'none'} accessibilityRole="radio" accessibilityLabel={label} aria-checked={at === id} accessibilityState={{ checked: at === id }} onPress={() => set(id)} style={({ hovered }) => [s.brush, hovered && { backgroundColor: c.raised }, at === id && { backgroundColor: c.goldWash, borderColor: c.gold }]}>{body}</Pressable>;
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, marginTop: 10 }}><View accessibilityRole="radiogroup" accessibilityLabel="The look to give" style={{ flexDirection: 'row', gap: 6 }}>{now.looks.map((l) => one(l.id, <LookMark look={l} looks={now.looks} />, lookName(l, now.looks)))}{one('', <Text style={[s.tabText, { color: c.muted }]}>No look</Text>, 'No look')}</View></ScrollView>;
}
function Scenes({ p, now, canEdit, scenes, project, has, onScript, spots, go }) {
  const brush = brushOf(p); const left = scenes.filter((x) => !x.look).length; const moved = scenes.filter((x) => x.moved); const lost = now.scenes.length - scenes.filter((x) => x.look).length;
  if (!scenes.length) {
    return (
      <View style={{ gap: 10, maxWidth: 540, alignItems: 'flex-start', paddingTop: 8 }}><T kind="title" accessibilityRole="header">A look for every scene</T>
        <T>{!project ? 'Once this is a project with a script, its scenes show up here and you can give each one a look.' : has ? 'Once the script is in Script & Breakdown, its scenes show up here and you can give each one a look.' : 'The scenes come from Script & Breakdown. Switch that on and bring the script in, and they show up here.'}</T>
        {onScript && has && project && <Btn onPress={onScript}>Open Script & Breakdown</Btn>}</View>
    );
  }
  const give = (x) => p.act(giveLook(now, x, x.look?.id === brush && !x.moved ? '' : brush), brush ? 'giving the look' : 'taking the look away');
  return (
    <View style={{ gap: 14 }}>
      {!now.looks.length ? <View style={{ gap: 8, alignItems: 'flex-start' }}><T>Make a look first, then come back and give it to the scenes it belongs to.</T>{canEdit && <Btn main onPress={() => go('book')}>Go to the looks</Btn>}</View>
        : <T kind="small">{canEdit ? 'Pick a look above, then tap its scenes. ' : ''}{left ? `${left} of ${scenes.length} still ${left === 1 ? 'needs' : 'need'} one.` : 'Every scene has a look.'}</T>}
      {moved.length > 0 && <T kind="small" color={c.gold}>{moved.length === 1 ? `Scene ${moved[0].number} isn't` : `${moved.length} scenes aren't`} the same as when {moved.length === 1 ? 'it' : 'they'} got a look. Check {moved.length === 1 ? 'it' : 'the ones marked below'}, then tap to confirm.</T>}
      {lost > 0 && <T kind="small">{lost === 1 ? 'One look was given to a scene' : `${lost} looks were given to scenes`} that {lost === 1 ? 'isn\'t' : 'aren\'t'} in this draft. {lost === 1 ? 'It comes' : 'They come'} back if the {lost === 1 ? 'scene does' : 'scenes do'}.</T>}
      <View>
        {scenes.map((x, i) => (
          <View key={`${x.number}${i}`} collapsable={false} ref={(el) => { spots.current[i] = el; }}>
            <Pressable accessibilityRole="checkbox" accessibilityLabel={`Scene ${x.number}, ${x.heading}. ${x.look ? lookName(x.look, now.looks) : 'No look'}`} aria-checked={Boolean(x.look && x.look.id === brush)} accessibilityState={{ checked: Boolean(x.look && x.look.id === brush), disabled: !canEdit || !now.looks.length }} disabled={!canEdit || !now.looks.length} onPress={() => give(x)} style={({ hovered }) => [s.scene, hovered && { backgroundColor: c.raised }]}>
              <View style={{ width: 8, alignSelf: 'stretch', borderRadius: 2, overflow: 'hidden', backgroundColor: x.look ? undefined : c.head }}>{x.look && (x.look.colors.length ? x.look.colors : [c.faint]).map((k) => <View key={k} style={{ flex: 1, backgroundColor: k }} />)}</View>
              <Text style={s.num}>{x.number}</Text><View style={{ flex: 1, minWidth: 0 }}><T numberOfLines={2}>{x.heading}</T><T kind="small">{pagesOf(x.eighths)} {x.eighths > 8 ? 'pages' : 'page'}{x.moved ? '. Changed since' : ''}</T></View>
              <View style={{ width: '34%', maxWidth: 220 }}>{x.look ? <LookMark look={x.look} looks={now.looks} /> : <T kind="small" color={c.faint}>No look yet</T>}</View>
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}
const grow = Platform.OS === 'web' ? { fieldSizing: 'content' } : null;
const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, paddingRight: 14 }, tab: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 5 }, tabText: { fontFamily: f.mid, fontSize: 13.5, color: c.fg },
  undo: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, minWidth: 38, justifyContent: 'center', paddingHorizontal: 9, borderRadius: 5 }, row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  ask: { gap: 10, padding: 18, borderRadius: 6, backgroundColor: c.head }, feel: { fontFamily: f.display, fontSize: 36, lineHeight: 44, color: c.fg, paddingVertical: 4, paddingHorizontal: 0, borderBottomWidth: 1, borderBottomColor: c.line, outlineStyle: 'none', textAlignVertical: 'top' },
  strip: { flexDirection: 'row', gap: 1, borderRadius: 3, overflow: 'hidden', backgroundColor: c.desk }, brush: { minHeight: 40, maxWidth: 230, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 5, borderWidth: 1, borderColor: c.line },
  scene: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 7, paddingRight: 8, borderBottomWidth: 1, borderBottomColor: c.soft }, num: { fontFamily: f.display, fontSize: 18, color: c.fg, minWidth: 30 },
});
