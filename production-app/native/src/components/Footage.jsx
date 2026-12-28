// Footage (module 'footage'), DaVinci's Media page: the cards and their copies, every clip with its take, the first cut, and what's handed to
// DaVinci. Clips are read on the computer the drive is plugged into and never leave it. A card or a clip opens in the panel beside this.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { clipsCsv, cutXml, fileName, forAssistant, fullPath, luaScript } from '../../../web/src/lib/davinci.js';
import * as F from '../../../web/src/lib/footage.js';
import { get, put } from '../lib/api';
import { todayIs } from '../lib/dates';
import { savedWord } from '../lib/draft';
import { copyWord, lengthWord, makeFootage, plural, sheetOf, sizeWord, TABS } from '../lib/footage';
import { useDraft, useLayout } from '../lib/hooks';
import { CAN_READ, pickFiles, readClip } from '../lib/readClips';
import { readCard } from '../lib/readCard';
import { saveFile } from '../lib/saveFile';
import { day } from '../lib/schedule';
import { c, f } from '../theme';
import { Fold, passOn, Tag } from './CastParts';
import { Pick } from './forms';
import { Icon } from './icons';
import { Chip, Chips } from './PrevisParts';
import { Btn, ErrorNote, Loading, T } from './ui';

export const footageFor = (x) => (x.kept[`footage:${x.project.id}`] ??= makeFootage(x.project.id, { get, put }));
export function useFootageBeside(x) { const d = footageFor(x); const s = useDraft(d); const { all } = s; const sheet = useMemo(() => all && sheetOf(all), [all]); return { ...s, d, sheet }; }
function useFootage(x) {
  const d = footageFor(x); useEffect(() => { d.load(); const go = () => { d.send(); }; const sub = AppState.addEventListener('change', (now) => { if (now !== 'active') go(); }); if (Platform.OS === 'web') window.addEventListener('pagehide', go); return () => { sub.remove(); if (Platform.OS === 'web') window.removeEventListener('pagehide', go); go(); }; }, [d]); return useFootageBeside(x);
}

export default function Footage({ x }) {
  const p = useFootage(x); const { layout } = useLayout(); const [wide, setWide] = useState(0); const scroll = useRef(null); const { all, sheet, ui, d } = p;
  if (!all) return p.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={p.error} /><Btn onPress={d.load}>Try again</Btn></View> : <Loading />;
  const pad = layout === 'compact' ? 16 : 20; const tab = ui.tab ?? 'cards'; const go = (id, more) => { x.card.show(null); d.look({ tab: id, ...more }); scroll.current?.scrollTo({ y: 0, animated: false }); }; const parts = { x, p, d, all, sheet, ui, go, roomy: Math.min(wide, 980) - pad * 2 >= 560 }; const Tab = { cards: Cards, clips: Clips, first: First, davinci: Davinci }[tab];
  return (
    <View key="footage" onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ flex: 1 }}>
      <View style={[s.bar, { paddingHorizontal: pad - 12 }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ alignItems: 'center' }}><View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 2 }}>{TABS.map(([id, label]) => <Pressable key={id} accessibilityRole="tab" aria-selected={tab === id} accessibilityState={{ selected: tab === id }} onPress={() => go(id)} style={({ hovered }) => [s.tab, wide < 420 && { paddingHorizontal: 9 }, hovered && { backgroundColor: c.raised }, tab === id && { backgroundColor: c.goldWash }]}><Text maxFontSizeMultiplier={1.3} style={[s.tabText, tab === id && { color: c.gold }]}>{label}</Text></Pressable>)}</View></ScrollView>
        {ui.undo ? <Pressable accessibilityRole="button" accessibilityLabel={`Undo ${ui.undo}`} onPress={d.undo} style={({ hovered }) => [s.undo, hovered && { backgroundColor: c.raised }]}><Icon name="undo" size={18} color={c.muted} /></Pressable> : null}
        {wide >= 640 && <T kind="small" accessibilityLiveRegion="polite" style={{ minWidth: 48 }}>{savedWord(p)}</T>}
      </View>
      {wide > 0 && <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 8, paddingBottom: 48 }}><View style={{ width: '100%', maxWidth: 940, gap: 20 }}>
        {p.saveError && <View style={s.line}><T color={c.bad} style={{ flexShrink: 1 }}>{p.saveError.message}</T><Btn small onPress={d.send}>Try again</Btn></View>}
        <Reading d={d} ui={ui} go={go} all={all} /><Tab {...parts} />
      </View></ScrollView>}
    </View>
  );
}
export const Top = ({ title, say, children }) => <View style={s.top}><View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260, gap: 2 }}><T kind="title" accessibilityRole="header">{title}</T>{say ? <T kind="small" style={{ maxWidth: 600 }}>{say}</T> : null}</View>{children}</View>;
/** One line that opens something in the panel: what it is, what's known, and where it stands. */
export function Row({ x, open, face, title, say, more, tag, roomy, label, right }) {
  const { card } = x; const on = card.open?.kind === open.kind && card.open.id === open.id;
  return (
    <View style={[s.row, on && { backgroundColor: c.goldWash }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={[label ?? title, tag?.[0]].filter(Boolean).join('. ')} onPress={() => card.show(open)} style={({ hovered }) => [s.rowMain, hovered && !on && { backgroundColor: c.head }]}>
        {face}<View style={{ flex: 1.2, minWidth: 0 }}><T kind="strong">{title}</T>{say ? <T kind="small">{say}</T> : null}{!roomy && more ? <T kind="small" color={c.fg}>{more}</T> : null}{!roomy && tag ? <View style={{ marginTop: 3 }}><Tag tone={tag[1]}>{tag[0]}</Tag></View> : null}</View>
        {roomy && (more || tag) ? <View style={{ flex: 1, minWidth: 0 }}>{more ? <T numberOfLines={2}>{more}</T> : null}{tag ? <Tag tone={tag[1]}>{tag[0]}</Tag> : null}</View> : null}
      </Pressable>{right}
    </View>
  );
}

function Reading({ d, ui, go, all }) {
  const r = ui.reading; const check = all.clips.filter((k) => !k.gone && k.takeId && !k.sure).length;
  if (r) return <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: r.of, now: r.n }} style={s.note}><View style={s.line}><T kind="strong" style={{ flex: 1 }}>Reading {r.name}: {r.n} of {r.of}</T><Btn small quiet onPress={() => d.look({ stop: true })}>Stop</Btn></View><View style={s.track}><View style={{ width: `${(r.n / r.of) * 100}%`, backgroundColor: c.gold }} /></View><T kind="small">Keep this page open and the drive plugged in. You can look around while it works.</T></View>;
  return ui.said ? <View accessibilityLiveRegion="polite" style={s.note}><T>{ui.said.say}</T><View style={s.line}>{check > 0 && <Btn small main onPress={() => go('clips', { show: 'check', said: null })}>Check them</Btn>}<Btn small quiet onPress={() => d.look({ said: null })}>Close</Btn></View></View> : null;
}

function Cards({ x, d, all, ui, roomy }) {
  const cards = all.cards.filter((k) => !k.gone).sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : a.name < b.name ? -1 : 1)); const [none, setNone] = useState(false); const of = (k) => all.clips.filter((q) => q.card === k.id && !q.gone); const unsafe = cards.filter((k) => !F.copiesOf(k).safe).length;
  const add = async (folder) => { const files = await pickFiles({ folder }); setNone(false); if (files.length) readCard(d, files, { read: readClip, today: todayIs() }); else setNone(true); };
  return (
    <>
      <Top title="Cards" say={cards.length ? `${unsafe ? `${plural(unsafe, 'card')} ${unsafe === 1 ? 'doesn\'t' : 'don\'t'} have two checked copies yet. Keep ${unsafe === 1 ? 'it' : 'them'} until ${unsafe === 1 ? 'it does' : 'they do'}.` : 'Every card has two checked copies.'}` : 'Copy each card to a drive as it comes out of the camera, from the first shoot day. Then read it here.'}>{CAN_READ && !ui.reading && <Btn main onPress={() => add(true)}>Read a card</Btn>}</Top>
      {!CAN_READ && <T style={{ maxWidth: 560 }}>To read a card, open this on the computer its drive is plugged into. What's read there shows here.</T>}
      {none && <T color={c.bad} accessibilityLiveRegion="polite">There was no footage in what you picked.</T>}
      {!cards.length && CAN_READ && <View style={{ gap: 6, maxWidth: 600 }}><T>Pick the card's folder on your drive. Each clip is looked at for the slate you held up, so it gets its scene, its take and who's in it. Your footage stays on your drive. Only its names and facts are kept here.</T><Btn quiet small style={{ marginLeft: -12 }} onPress={() => add(false)}>Pick single files instead</Btn></View>}
      <View>{cards.map((k) => { const mine = of(k); return <Row key={k.id} x={x} roomy={roomy} open={{ kind: 'card', id: k.id }} face={<View style={s.face}><Icon name={k.cam === 'sound' ? 'mic' : 'shoot'} size={18} color={c.muted} /></View>} title={k.name} say={[F.CAMS.find(([q]) => q === k.cam)?.[1], k.on && day(k.on)].filter(Boolean).join(', ')} more={`${plural(mine.length, 'clip')}, ${sizeWord(mine.reduce((n, q) => n + q.bytes, 0))}`} tag={copyWord(k)} />; })}</View>
      {cards.length > 0 && CAN_READ && !ui.reading && <Btn quiet small style={{ marginLeft: -12 }} onPress={() => add(false)}>Pick single files instead</Btn>}
    </>
  );
}

const MARK = { good: ['Good', 'ok'], no: ['No good', 'bad'] };
/** What to say about a clip first: whether it needs somebody, then what was said on set. */
export const clipTag = (k) => (!k.scene ? ['What scene is this?', 'warn'] : k.takeId && !k.sure ? ['Check this one', 'warn'] : MARK[k.mark] ?? null);
function Clips({ x, d, sheet, ui, roomy, go }) {
  const { list } = sheet.first; const check = list.filter((k) => k.takeId && !k.sure); const loose = list.filter((k) => !k.scene); const show = ui.show === 'check' && check.length ? 'check' : ui.show === 'loose' && loose.length ? 'loose' : ''; const [upTo, setUpTo] = useState(150); const from = show === 'check' ? check : show === 'loose' ? loose : list;
  const groups = new Map(); for (const k of from.slice(0, upTo)) groups.set(k.scene, [...(groups.get(k.scene) ?? []), k]); const order = (sheet.scenes ?? []).map((q) => q.number); const keys = [...groups.keys()].sort((a, b) => (a === '') - (b === '') || (order.indexOf(a) + 1 || 1e6) - (order.indexOf(b) + 1 || 1e6)); const line = (a, b) => (a.slated ?? '').localeCompare(b.slated ?? '', 'en', { numeric: true }) || a.take - b.take || String(a.cam).localeCompare(String(b.cam)); const right = () => d.act({ clips: sheet.clips.filter((k) => check.some((q) => q.id === k.id)).map((k) => ({ ...k, sure: true })) }, 'saying they\'re all right');
  if (!list.length) return <><Top title="Clips" say="Every clip on your cards, with its scene, its take and who's in it." /><Btn main onPress={() => go('cards')}>Go to the cards</Btn></>;
  return (
    <>
      <Top title="Clips" say="Each one gets its scene, take and people from the slate. The new name goes on in DaVinci. The file on your drive keeps its own, so your copies still match.">{show === 'check' && <Btn onPress={right}>They're all right</Btn>}</Top>
      <Chips><Chip on={!show} onPress={() => d.look({ show: '' })}>All {list.length}</Chip>{check.length > 0 && <Chip on={show === 'check'} onPress={() => d.look({ show: 'check' })}>To check {check.length}</Chip>}{loose.length > 0 && <Chip on={show === 'loose'} onPress={() => d.look({ show: 'loose' })}>No scene yet {loose.length}</Chip>}</Chips>
      {keys.map((n) => <View key={n || 'none'}><T kind="h2" accessibilityRole="header" style={{ marginBottom: 4 }}>{n ? `Scene ${n}${groups.get(n)[0].place ? `, ${groups.get(n)[0].place}` : ''}` : 'No scene yet'}</T>
        {[...groups.get(n)].sort(line).map((k) => <Row key={k.id} x={x} roomy={roomy} open={{ kind: 'clip', id: k.id }} face={<View style={s.face}>{k.take ? <Text maxFontSizeMultiplier={1.2} style={s.takeNo}>{k.take}</Text> : <Icon name={k.kind === 'sound' ? 'mic' : 'shoot'} size={16} color={c.faint} />}</View>} label={[k.name || k.file, k.take ? `take ${k.take}` : ''].filter(Boolean).join(', ')} title={k.name || k.file} say={[k.name && k.file, k.secs > 0 && lengthWord(k.secs)].filter(Boolean).join(', ')} more={k.who.join(', ')} tag={clipTag(k)} />)}</View>)}
      {from.length > upTo && <Btn onPress={() => setUpTo(upTo + 150)}>Show more</Btn>}
    </>
  );
}

/** The first cut, laid out like a timeline: a clip is as wide as it is long. */
function First({ x, d, sheet, go }) {
  const { cut, out, loose, secs, missing } = sheet.first; const scenes = []; for (const k of cut) { if (scenes.at(-1)?.n !== k.scene) scenes.push({ n: k.scene, place: k.place, list: [] }); scenes.at(-1).list.push(k); } const longest = Math.max(1, ...scenes.map((q) => q.list.reduce((n, k) => n + Math.max(6, k.to - k.from), 0)));
  const put1 = (k, use) => d.clip(k.id, { use }, use === 'in' ? `putting ${k.name || k.file} in` : `leaving ${k.name || k.file} out`);
  if (!cut.length && !out.length) return <><Top title="First cut" say="Every solid take, in the order of the script. It builds itself once your clips have their scenes." /><Btn main onPress={() => go(sheet.clips.length ? 'clips' : 'cards')}>{sheet.clips.length ? 'Go to the clips' : 'Go to the cards'}</Btn></>;
  return (
    <>
      <Top title={`First cut, ${lengthWord(secs)}`} say={`${plural(cut.length, 'solid take')} in the order of the script. Each starts just after the slate. This is what DaVinci opens with, and you cut it down from there.`}><Btn main onPress={() => go('davinci')}>Take it into DaVinci</Btn></Top>
      <View style={{ gap: 14 }}>{scenes.map((q, i) => <View key={`${q.n}${i}`} style={{ gap: 5 }}><T kind="small" color={c.fg}>Scene {q.n}{q.place ? `, ${q.place}` : ''}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 2 }}>{q.list.map((k) => { const on = x.card.open?.id === k.id; const w = (Math.max(6, k.to - k.from) / longest) * 100; return <Pressable key={k.id} accessibilityRole="button" accessibilityLabel={`${k.name}, ${lengthWord(k.to - k.from)}`} onPress={() => x.card.show({ kind: 'clip', id: k.id })} style={({ hovered }) => [s.block, { flexBasis: `${Math.floor(w * 10) / 10 - 0.6}%` }, hovered && { borderColor: c.faint }, on && { borderColor: c.gold }]}><Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.blockName}>{k.slated || k.file}</Text><Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.blockSay}>{[k.take && `Take ${k.take}`, k.cam].filter(Boolean).join(' ')}</Text></Pressable>; })}</View></View>)}</View>
      {missing.length > 0 && <T kind="small">Nothing here yet from {missing.length > 12 ? `${missing.length} scenes` : `${missing.length === 1 ? 'scene' : 'scenes'} ${missing.join(', ')}`}.</T>}
      {loose.length > 0 && <View style={s.line}><T style={{ flexShrink: 1 }}>{plural(loose.length, 'clip')} {loose.length === 1 ? 'has' : 'have'} no scene, so {loose.length === 1 ? 'it isn\'t' : 'they aren\'t'} in this.</T><Btn small onPress={() => go('clips', { show: 'loose' })}>Say what {loose.length === 1 ? 'it is' : 'they are'}</Btn></View>}
      {out.length > 0 && <View><T kind="h2" accessibilityRole="header">Left out</T><T kind="small" style={{ marginBottom: 4 }}>Nothing is deleted. They go into DaVinci too, marked, in case you want one back.</T>{out.map((k) => <Row key={k.id} x={x} open={{ kind: 'clip', id: k.id }} title={k.name || k.file} say={k.why} right={<Btn small accessibilityLabel={`Put ${k.name || k.file} in`} onPress={() => put1(k, k.use === 'out' ? '' : 'in')} style={{ alignSelf: 'center' }}>Put it in</Btn>} />)}</View>}
    </>
  );
}

function Davinci({ x, d, sheet, ui, go }) {
  const { first, setup, worth } = sheet; const [said, say] = useState(''); const film = sheet.film?.title || x.project.title; const o = { name: film, first, setup, on: day(todayIs()) }; const lost = sheet.cards.filter((k) => !k.gone && !fullPath(k.root) && sheet.clips.some((q) => q.card === k.id && !q.gone)); const some = first.list.length > 0; const down = async (end, text, type) => say(await saveFile(fileName(film, end), text, type));
  const step = (n, words) => <View key={n} style={{ flexDirection: 'row', gap: 12 }}><Text maxFontSizeMultiplier={1.4} style={s.stepNo}>{n}</Text><T style={{ flex: 1 }}>{words}</T></View>;
  return (
    <>
      <Top title="Into DaVinci" say="One file sets up the whole project: every clip in its bin with its new name, the sound synced, the first cut on a timeline, and empty tracks named and waiting." />
      {!some && <><T>Read a card first.</T><Btn main onPress={() => go('cards')}>Go to the cards</Btn></>}
      {some && <>
        <View style={s.two}><Pick label="Frames a second" value={setup.fps} options={F.RATES.map((r) => [r, F.rateWord(r)])} onChange={(fps) => d.change({ setup: { ...setup, fps } })} style={s.half} /><Pick label="Picture size" value={setup.size} options={F.SIZES.map(([k, l]) => [k, `${l}, ${k.replace('x', ' x ')}`])} onChange={(size) => d.change({ setup: { ...setup, size } })} style={s.half} /></View>
        <T kind="small" style={{ marginTop: -10, maxWidth: 560 }}>DaVinci fixes the frame rate when the first clip goes in, so get it right here. 24 looks most like film.</T>
        {worth.length > 0 && <View style={{ gap: 8 }}>{worth.map((w) => <View key={w.id} style={{ flexDirection: 'row', gap: 10 }}><View style={s.amber} /><T style={{ flex: 1 }}>{w.say}</T></View>)}</View>}
        {lost.length > 0 && <View style={s.note}><T kind="strong">Where is the footage on the computer you edit on?</T><T kind="small">DaVinci needs the full path to each card's folder. Your browser isn't allowed to see it, so paste it in once.</T><View style={s.line}>{lost.slice(0, 6).map((k) => <Btn key={k.id} small onPress={() => x.card.show({ kind: 'card', id: k.id })}>{k.name}</Btn>)}{lost.length > 6 && <T kind="small">and {lost.length - 6} more</T>}</View></View>}
        <View style={{ gap: 10 }}><View style={s.line}><Btn main disabled={lost.length > 0} onPress={() => down('.lua', luaScript(o), 'text/plain')}>Save the setup file</Btn><T kind="small" accessibilityLiveRegion="polite">{said}</T></View>
          <View style={{ gap: 10, maxWidth: 600, marginTop: 4 }}>{step(1, 'In DaVinci Resolve, open the Workspace menu, then Scripts, then Open Scripts Folder.')}{step(2, 'Put the file you saved in the folder called Utility. Then close DaVinci and open it again.')}{step(3, `Open the Workspace menu, then Scripts, and pick "${fileName(film, '')}".`)}{step(4, 'It\'s finished when a bin called "Read me" shows up in the Media Pool. The bin\'s name says if anything wasn\'t found.')}</View>
          <T kind="small" style={{ maxWidth: 600 }}>Shot more? Read the new cards, save the file again and run it again. It adds what's new and starts a new timeline, and never touches the ones you've cut.</T></View>
        <Fold title="Other ways in" lead="A timeline for another editor, a spreadsheet, or an AI assistant"><View style={{ gap: 16 }}>
          <View style={{ gap: 6 }}><T kind="strong">Another editing program</T><T kind="small">The first cut as an XML timeline. Premiere Pro, DaVinci and most others open it.</T><Btn small disabled={lost.length > 0} onPress={() => down('.xml', cutXml(o), 'application/xml')}>Save the timeline</Btn></View>
          <View style={{ gap: 6 }}><T kind="strong">A spreadsheet of every clip</T><Btn small onPress={() => down(' clips.csv', clipsCsv(first))}>Save the spreadsheet</Btn></View>
          <View style={{ gap: 6 }}><T kind="strong">DaVinci Resolve Studio with an AI assistant</T><T kind="small">Studio 21.1 and later can be worked by an assistant on your own computer, like Claude or Codex. Turn it on in DaVinci under File, Setup AI Assistants. Then give the assistant these words and the spreadsheet.</T><Btn small onPress={async () => say((await passOn(forAssistant(o))) || '')}>{Platform.OS === 'web' ? 'Copy the words' : 'Share the words'}</Btn></View>
        </View></Fold>
      </>}
    </>
  );
}

const s = StyleSheet.create({
  bar: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 12 }, tab: { minHeight: 40, paddingHorizontal: 12, borderRadius: 5, justifyContent: 'center' }, tabText: { fontFamily: f.mid, fontSize: 14, color: c.fg }, undo: { width: 36, height: 44, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }, top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }, note: { gap: 10, padding: 14, borderRadius: 6, backgroundColor: c.head }, track: { height: 4, flexDirection: 'row', backgroundColor: c.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: c.soft }, rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 9, paddingHorizontal: 8 }, face: { width: 40, height: 40, borderRadius: 5, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }, takeNo: { fontFamily: f.display, fontSize: 20, color: c.fg },
  block: { flexGrow: 0, flexShrink: 1, minWidth: 66, height: 46, paddingHorizontal: 7, justifyContent: 'center', borderRadius: 3, borderWidth: 1, borderColor: 'transparent', backgroundColor: c.post, overflow: 'hidden' }, blockName: { fontFamily: f.bold, fontSize: 12.5, color: '#fff' }, blockSay: { fontFamily: f.body, fontSize: 11.5, color: '#fff' },
  two: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 }, half: { marginTop: 0, flexGrow: 1, flexShrink: 1, flexBasis: 200, maxWidth: 280 }, amber: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#f2b66a', marginTop: 6 }, stepNo: { fontFamily: f.display, fontSize: 20, lineHeight: 22, width: 16, color: c.gold },
});
