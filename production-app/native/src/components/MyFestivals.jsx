// The good news on somebody's own page for a film: the festival that said yes, when it plays, and a picture, cuts and words to post. Their
// own name and part go on the picture. Until a festival has announced it, there's the news and nothing to post.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { linkOf } from '../../../web/src/lib/casting.js';
import * as R from '../../../web/src/lib/festivals.js';
import { CARDS, shareCard } from '../../../web/src/lib/shareCard.js';
import { get, post } from '../lib/api';
import { savePicture } from '../lib/cardPicture';
import { todayIs } from '../lib/dates';
import { useAction } from '../lib/hooks';
import { fileName } from '../lib/marketing';
import { c } from '../theme';
import { useAddon } from './DayExtras';
import { Check } from './forms';
import { copyText } from './Listings';
import { CardDrawing, Laurel } from './ShareCard';
import { Btn, Choice, ErrorNote, Field, T } from './ui';

export default function MyFestivals({ id }) {
  const r = useAddon(`/api/me/work/${id}/festivals`, [id]); const d = r.data; const fresh = Boolean(d?.news.some((n) => !n.seen));
  useEffect(() => { if (fresh) post(`/api/me/work/${id}/festivals/seen`, {}).catch(() => {}); }, [fresh, id]); if (!d?.news.length) return null;
  return <View style={{ gap: 14 }}>{d.news.map((n, i) => <News key={n.id} id={id} d={d} n={n} start={i === 0} />)}</View>;
}
function News({ id, d, n, start }) {
  const [open, setOpen] = useState(start && !n.quiet); const today = todayIs(); const shows = R.showsOf(n).filter((q) => q.on); const ahead = shows.filter((q) => q.on >= today); const list = ahead.length ? ahead : shows;
  return (
    <View style={s.panel}>
      <View style={{ alignItems: 'center', paddingBottom: 6 }}><Laurel of={R.laurelOf(n)} width={236} /></View>
      <T kind="h2" accessibilityRole="header" style={{ textAlign: 'center' }}>{d.title} got in</T><T style={{ marginTop: 8 }}>{n.words}</T>
      {n.premiere ? <T kind="strong" style={{ marginTop: 10 }}>{n.premiere}</T> : null}
      {list.map((q) => <View key={q.id} style={s.show}><View style={{ flex: 1, minWidth: 170 }}><T kind="strong">{R.showWords(q)}</T><T kind="small">{[q.venue, n.city].filter(Boolean).join(', ')}{q.talk ? `${q.venue || n.city ? '. ' : ''}With a talk after` : ''}</T></View>{q.on >= today && linkOf(q.tickets) ? <Btn small accessibilityRole="link" onPress={() => Linking.openURL(linkOf(q.tickets))}>Tickets</Btn> : null}</View>)}
      {n.quiet ? <T color="#f2b66a" style={{ marginTop: 12 }}>Please keep it to yourself until {R.dayWords(n.quiet)}. The festival announces it first. Pictures and words to post show up here that day.</T> : open ? <Share id={id} d={d} n={n} today={today} /> : <Btn style={{ marginTop: 14, alignSelf: 'flex-start' }} onPress={() => setOpen(true)}>Share it</Btn>}
    </View>
  );
}
function Share({ id, d, n, today }) {
  const [shape, setShape] = useState('square'); const [picked, setPicked] = useState(() => (d.pictures.find((p) => p.kind === 'still') ?? d.pictures[0])?.id ?? ''); const [named, setNamed] = useState(true); const [big, setBig] = useState({}); const [wide, setWide] = useState(0); const [said, say] = useState(''); const a = useAction(); const drawing = useRef(null);
  const pic = d.pictures.find((p) => p.id === picked) ?? null; useEffect(() => { if (pic && !big[pic.id]) get(`/api/me/work/${id}/festivals/pictures/${pic.id}`).then((q) => setBig((b) => ({ ...b, [pic.id]: q.picture })), () => {}); }, [pic?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  const card = useMemo(() => shareCard({ film: { title: d.title }, f: n, shape, pic, colors: d.colors.length ? d.colors : pic?.colors ?? [], me: named ? d.me : null, today }), [d, n, shape, pic, named, today]); const uri = pic ? big[pic.id] ?? pic.small : ''; const width = Math.min(wide, shape === 'tall' ? 250 : 380);
  const [words, setWords] = useState(() => [R.postFor(n, { title: d.title }, d.me, today), d.site].filter(Boolean).join('\n\n')); const save = () => a.run(async () => { say(''); say(await savePicture(card, uri, drawing.current, fileName(d.title, `at ${n.name}`))); });
  return (
    <View onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ gap: 14, marginTop: 18, paddingTop: 16, borderTopWidth: 1, borderTopColor: c.line }}>
      <T kind="h2" accessibilityRole="header">Yours to post</T>
      <View style={{ maxWidth: 380 }}><Choice label="Shape of the picture" options={CARDS.map((k) => [k.id, `${k.name}, ${k.say.toLowerCase()}`])} value={shape} onChange={setShape} /></View>
      {width > 0 && <View style={{ width, borderRadius: 4, overflow: 'hidden' }}><CardDrawing card={card} uri={uri} drawing={drawing} width={width} label={`A picture that says ${d.title} is at ${n.name}`} /></View>}
      {d.pictures.length > 1 && <View accessibilityRole="radiogroup" accessibilityLabel="Picture" style={s.wall}>{d.pictures.map((p) => <Pressable key={p.id} accessibilityRole="radio" accessibilityLabel={p.kind === 'poster' ? 'The poster' : p.caption || 'A still'} aria-checked={p.id === picked} accessibilityState={{ checked: p.id === picked }} onPress={() => setPicked(p.id)} style={[s.thumb, p.id === picked && { borderColor: c.gold }]}><Image source={{ uri: p.small }} resizeMode="cover" style={StyleSheet.absoluteFill} /></Pressable>)}</View>}
      <Check label="Put your name on it" on={named} onChange={setNamed} />
      <View style={s.line}><Btn main disabled={a.busy} onPress={save}>{a.busy ? 'One moment' : 'Save the picture'}</Btn>{said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}</View><ErrorNote error={a.error} />
      <Field label="Words to go with it" multiline value={words} onChangeText={setWords} style={{ marginTop: 0 }} /><Copy words={words} />
      {d.cuts.length > 0 && <View style={{ gap: 2 }}><T kind="strong">Cuts of the film</T>{d.cuts.map((q) => <View key={q.id} style={s.show}><View style={{ flex: 1 }}><T>{q.name || 'A cut of the film'}</T><T kind="small">{R.SHAPES.find(([k]) => k === q.shape)[1]}</T></View><Btn small accessibilityRole="link" accessibilityLabel={`Open ${q.name || 'the cut'}`} onPress={() => Linking.openURL(linkOf(q.link))}>Open it</Btn></View>)}</View>}
    </View>
  );
}
function Copy({ words }) { const [said, say] = useState(''); return <View style={s.line}><Btn small disabled={!words.trim()} onPress={async () => say(await copyText(words))}>{Platform.OS === 'web' ? 'Copy the words' : 'Share the words'}</Btn>{said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}</View>; }
const s = StyleSheet.create({
  panel: { padding: 16, borderRadius: 6, backgroundColor: c.head }, show: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: c.line }, line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  wall: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, thumb: { width: 64, height: 48, borderRadius: 3, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent', backgroundColor: c.desk },
});
