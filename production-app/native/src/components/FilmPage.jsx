// The film's own page (module 'film_page'): the page itself fills the screen, just as people will get it, and the panel beside it changes how
// it looks, what's on it and where it lives. Nobody outside can see it until a producer puts it up.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as F from '../../../web/src/lib/filmPage.js';
import { get, post, put } from '../lib/api';
import { todayIs } from '../lib/dates';
import { savedWord } from '../lib/draft';
import { useDraft, useLayout } from '../lib/hooks';
import { behind, makeFilmPage } from '../lib/marketing';
import { usePictures } from '../lib/pictures';
import { c, f } from '../theme';
import { Tag } from './CastParts';
import HtmlPage from './HtmlPage';
import { Icon } from './icons';
import { Failed, Trouble, useKit, useKitBeside } from './Marketing';
import { useOpen } from './Plan';
import { Btn, Choice, T } from './ui';

export const pageFor = (x) => (x.kept[`page:${x.project.id}`] ??= makeFilmPage(x.project.id, { get, put, post }));
export const usePageBeside = (x) => { const p = pageFor(x); return { ...useDraft(p.d), ...p }; };
/** What would be on the page right now, and whether that's what is up. */
export function usePageNow(x) {
  const kit = useKitBeside(x); const page = usePageBeside(x);
  const next = useMemo(() => (kit.now && kit.all && page.now ? F.snapshotOf({ now: kit.now, page: page.now, from: kit.all.from, people: kit.all.people, film: kit.all.film, festivals: page.all?.festivals ?? [] }) : null), [kit.now, kit.all, page.now, page.all?.festivals]); const live = page.all?.live ?? null;
  return { kit, page, next, live, old: Boolean(live && next && behind(live.data, next.data)) };
}
const NONE = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
/** The words typed a moment ago, so the page isn't drawn again at every letter. */
function useSettled(v, wait = 450) { const [out, set] = useState(v); const first = useRef(!v); useEffect(() => { if (first.current && v) { first.current = false; set(v); return undefined; } const t = setTimeout(() => set(v), wait); return () => clearTimeout(t); }, [v]); return out; }   // eslint-disable-line react-hooks/exhaustive-deps

const TABS = [['look', 'Look'], ['parts', 'What\'s on it'], ['address', 'Address']];
export default function FilmPage({ x }) {
  const kit = useKit(x); const p = useOpen(pageFor(x)); const { next, live, old } = usePageNow(x); const pics = usePictures(kit); const { layout } = useLayout(); const [size, setSize] = useState('wide'); const [wide, setWide] = useState(0); const open = x.card.open?.id; const phone = layout === 'compact';
  useEffect(() => { if (layout === 'desk' && !x.card.open) x.card.show({ kind: 'page', id: 'look' }); }, [layout]);   // eslint-disable-line react-hooks/exhaustive-deps
  const ids = next ? [next.data.poster, next.data.lead, ...next.data.stills, ...next.data.people].filter(Boolean).map((q) => q.id) : []; const list = ids.join(); useEffect(() => { ids.forEach((id) => kit.pictures.open(id)); }, [list]);   // eslint-disable-line react-hooks/exhaustive-deps
  const html = useMemo(() => (next ? F.pageHtml(next.data, { src: (id) => pics.large[id] ?? pics.small[id] ?? NONE, still: true, today: todayIs() }) : ''), [next, pics]); const shown = useSettled(html);
  if (!kit.now || !p.now || !next) return <Failed p={kit.error ? kit : p} />; const both = wide >= 760;
  return (
    <View key="page" onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ flex: 1 }}>
      <View style={s.top}>
        <View accessibilityRole="toolbar" style={{ flexDirection: 'row', gap: 2 }}>{TABS.map(([id, label]) => <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: open === id }} onPress={() => x.card.show({ kind: 'page', id })} style={({ hovered }) => [s.tab, hovered && { backgroundColor: c.raised }, open === id && { backgroundColor: c.goldWash }]}><Text maxFontSizeMultiplier={1.3} style={[s.tabText, open === id && { color: c.gold }]}>{label}</Text></Pressable>)}</View>
        <View style={{ flex: 1 }} />
        {both && <View style={{ width: 178 }}><Choice label="See it on" options={[['wide', 'Computer'], ['slim', 'Phone']]} value={size} onChange={setSize} /></View>}
        {p.ui.undo ? <Pressable accessibilityRole="button" accessibilityLabel={`Undo ${p.ui.undo}`} onPress={p.undo} style={({ hovered }) => [s.undo, hovered && { backgroundColor: c.raised }]}><Icon name="undo" size={18} color={c.muted} /></Pressable> : null}
        {!phone && <T kind="small" accessibilityLiveRegion="polite">{p.ui.clash ? 'Not saved' : savedWord(p)}</T>}
      </View>
      <View style={s.state}><View style={{ flexShrink: 1 }}>{live ? <Tag tone={old ? 'warn' : 'ok'}>{old ? 'It\'s up, and you\'ve changed things since' : 'It\'s up, and this is what people see'}</Tag> : <Tag>Only your team can see this</Tag>}</View><View style={{ flex: 1 }} /><Btn small main={!live || old} onPress={() => x.card.show({ kind: 'page', id: 'live' })}>{live ? (old ? 'Update it' : 'See it, or take it down') : 'Put it up'}</Btn></View>
      {(p.saveError || p.ui.clash) && <View style={{ padding: 14 }}><Trouble p={p} names={F.NAMES} /></View>}
      <View style={{ flex: 1, alignItems: 'center', backgroundColor: c.desk }}><View style={[{ flex: 1, width: '100%' }, both && size === 'slim' && s.slim]}>{shown ? <HtmlPage html={shown} label={`The page for ${kit.all.film.title}`} /> : null}</View></View>
    </View>
  );
}
const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, paddingHorizontal: 12, paddingVertical: 4 }, tab: { minHeight: 38, paddingHorizontal: 11, borderRadius: 5, justifyContent: 'center' }, tabText: { fontFamily: f.mid, fontSize: 14, color: c.fg }, undo: { width: 36, height: 34, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  state: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingHorizontal: 20, paddingBottom: 8 }, slim: { width: 402, marginVertical: 14, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: c.line },
});
