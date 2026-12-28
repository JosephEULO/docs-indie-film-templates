// The marketing kit (module 'marketing'): the poster, the trailer, the words, the stills, everyone's photo and the credits, in one place, so
// the film's page, festivals and magazines all get the same ones. What the film already says somewhere else is shown here until somebody
// writes a different one.
import { useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { linkOf } from '../../../web/src/lib/casting.js';
import * as K from '../../../web/src/lib/marketing.js';
import { get, post, put } from '../lib/api';
import { savedWord } from '../lib/draft';
import { useDrop } from '../lib/drop';
import { useDraft, useLayout } from '../lib/hooks';
import { firstLine, makeKit, wordTag } from '../lib/marketing';
import { pickPictures, shrink } from '../lib/pickPictures';
import { c, f } from '../theme';
import { Tag } from './CastParts';
import { Row, Top } from './Footage';
import { Icon } from './icons';
import { Clash, useOpen } from './Plan';
import { Avatar, Btn, ErrorNote, Field, Loading, T } from './ui';
import { Pic } from './VisionParts';

export const kitFor = (x) => (x.kept[`kit:${x.project.id}`] ??= makeKit(x.project.id, { get, put, post }));
export const useKitBeside = (x) => { const p = kitFor(x); return { ...useDraft(p.d), ...p }; };
/** The kit, for a screen that opens it: loaded, with its pictures on their way. */
export function useKit(x) { const p = kitFor(x); const had = useRef(false); if (!had.current) { had.current = true; p.pictures.wall(); } return useOpen(p); }

/** The line every one of these screens starts with: what can be taken back, and whether it's saved. */
export const Bar = ({ p, children }) => <View style={s.bar}>{children}<View style={{ flex: 1 }} />{p.ui.undo ? <Pressable accessibilityRole="button" accessibilityLabel={`Undo ${p.ui.undo}`} onPress={p.undo} style={({ hovered }) => [s.undo, hovered && { backgroundColor: c.raised }]}><Icon name="undo" size={18} color={c.muted} /></Pressable> : null}<T kind="small" accessibilityLiveRegion="polite">{p.ui.clash ? 'Not saved' : savedWord(p)}</T></View>;
export const Trouble = ({ p, names, own = [] }) => <>{p.saveError && !p.ui.clash && <View style={s.line}><T color={c.bad} style={{ flexShrink: 1 }}>{p.saveError.message}</T><Btn small onPress={p.d.save}>Try again</Btn></View>}{p.ui.clash && <Clash clash={p.ui.clash} settle={p.settle} names={names} own={own} />}</>;
export const Failed = ({ p }) => (p.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={p.error} /><Btn onPress={p.d.reload}>Try again</Btn></View> : <Loading />);
export const H = ({ children, say }) => <View style={{ gap: 1, marginBottom: 4 }}><T kind="h2" accessibilityRole="header">{children}</T>{say ? <T kind="small" style={{ maxWidth: 620 }}>{say}</T> : null}</View>;
/** One of the kit's pictures, or somebody's photo. */
export const Shot = ({ p, of, say, ...rest }) => <Pic v={p} of={{ ...of, note: say || of.caption || 'Picture' }} {...rest} />;
export async function addPictures(p, kind, most = 20) { const files = await pickPictures(Math.min(most, K.LIMITS.pics - p.d.get().now.pics.length)); return files.length ? p.bring(files, shrink, kind) : []; }

export default function Marketing({ x }) {
  const p = useKit(x); const { layout } = useLayout(); const [wide, setWide] = useState(0); const { now, all } = p; if (!now || !all) return <Failed p={p} />;
  const pad = layout === 'compact' ? 16 : 20; const inner = Math.min(wide, 980) - pad * 2; const q = { x, p, now, all, roomy: inner >= 560, inner };
  return (
    <View key="kit" onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ flex: 1 }}>
      {wide > 0 && <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 14, paddingBottom: 48 }}><View style={{ width: '100%', maxWidth: 940, gap: 26 }}>
        <View style={{ gap: 10 }}><Bar p={p} /><Trouble p={p} names={K.NAMES} own={['tagline', 'logline', 'short', 'long', 'statement', 'treatment']} /><Top title="Marketing kit" say="Everything a festival, a magazine or an audience asks for. Fill it in once, and the film's page and your listings use it." /></View>
        <First {...q} /><Trailer {...q} /><Words {...q} /><Stills {...q} /><People {...q} /><Credits {...q} /><Rest {...q} />
      </View></ScrollView>}
    </View>
  );
}

/** The poster beside what's in and what isn't. */
function First({ x, p, now, all, roomy }) {
  const poster = K.posterOf(now); const adding = p.ui.adding?.kind === 'poster'; const others = K.posters(now).length - 1; const add = async () => { const [id] = await addPictures(p, 'poster', 1); if (id) x.card.show({ kind: 'pic', id }); }; const drop = useDrop(true, (file) => p.bring([file], shrink, 'poster'));
  const rows = K.piecesOf(now, all); const left = rows.filter((r) => !r.done).length;
  return (
    <View style={roomy ? { flexDirection: 'row', gap: 28, alignItems: 'flex-start' } : { gap: 18 }}>
      <View ref={drop} collapsable={false} style={{ width: roomy ? 212 : 150, gap: 8 }}>
        {poster ? <Pressable accessibilityRole="button" accessibilityLabel="The poster" onPress={() => x.card.show({ kind: 'pic', id: poster.id })} style={({ hovered }) => [s.frame, hovered && { borderColor: c.faint }, x.card.open?.id === poster.id && { borderColor: c.gold }]}><Shot p={p} of={poster} large say="The poster" style={{ width: '100%', aspectRatio: poster.w / poster.h }} /></Pressable>
          : <Pressable accessibilityRole="button" accessibilityLabel="Add the poster" disabled={adding} onPress={add} style={({ hovered }) => [s.empty, hovered && { borderColor: c.gold }]}><Icon name="plus" size={24} color={c.gold} /><T kind="strong">{adding ? 'Adding the poster' : 'Add the poster'}</T></Pressable>}
        {poster ? <Btn small accessibilityLabel="Add another poster" disabled={adding} onPress={add}>{adding ? 'Adding' : 'Add another'}</Btn> : null}{others > 0 && <T kind="small">{others} more in Stills and pictures</T>}
      </View>
      <View style={{ flex: roomy ? 1 : undefined, minWidth: 0 }}>
        <T kind="h2" accessibilityRole="header">{left ? `${rows.length - left} of ${rows.length} ready` : 'Everything is ready'}</T>
        {rows.map((r) => <View key={r.id} accessible accessibilityLabel={`${r.name}. ${r.done ? 'Done' : 'Not yet'}. ${r.say}`} style={s.piece}><View style={[s.tick, r.done && { backgroundColor: c.ok, borderColor: c.ok }]}>{r.done && <Icon name="done" size={12} color={c.goldInk} />}</View><Text style={s.pieceName}>{r.name}</Text><T kind="small" style={{ flex: 1 }}>{r.say}</T></View>)}
      </View>
    </View>
  );
}
function Trailer({ p, now }) {
  const url = linkOf(now.trailer);
  return <View style={{ gap: 8 }}><H say="Cut it in DaVinci and put it on YouTube or Vimeo, and it plays right on the film's page.">Trailer</H><View style={s.line}><Field bare label="Link to the trailer" value={now.trailer} maxLength={K.LIMITS.trailer} placeholder="Paste the link" autoCapitalize="none" autoCorrect={false} inputMode="url" onChangeText={(trailer) => p.d.change({ trailer })} style={{ marginTop: 0, flexGrow: 1, flexBasis: 260 }} />{url ? <Btn accessibilityRole="link" onPress={() => Linking.openURL(url)}>Watch it</Btn> : null}</View>{now.trailer.trim().length > 6 && !url && <T kind="small">That doesn't look like a link yet.</T>}</View>;
}
function Words({ x, now, all, roomy }) {
  return <View><H>Words</H>{K.WORDS.map((w) => { const text = K.said(now, all.from, w.id); const tag = wordTag(now, all.from, w); return <Row key={w.id} x={x} open={{ kind: 'word', id: w.id }} title={w.name} label={`${w.name}. ${firstLine(text, 80) || w.say}`} say={firstLine(text) || w.say} tag={tag} roomy={roomy} />; })}</View>;
}
function Stills({ x, p, now, all, inner }) {
  const pics = [...K.stills(now), ...K.posters(now).filter((q) => q.id !== K.posterOf(now)?.id)]; const adding = p.ui.adding && p.ui.adding.kind !== 'poster' ? p.ui.adding : null; const drop = useDrop(true, (_f, files) => p.bring(files, shrink, 'still')); const high = inner >= 560 ? 132 : 96; const full = now.pics.length >= K.LIMITS.pics; const lead = K.leadStill(now);
  return (
    <View ref={drop} collapsable={false} style={{ gap: 12 }}>
      <H say="Frames from the film first, then a few from set. Say who's in each one, so nobody is shown before they've agreed.">Stills and pictures</H>
      {pics.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{pics.map((q) => { const held = K.heldBack(q, all.people); const on = x.card.open?.id === q.id; const word = held ? 'Held back' : q.off ? 'Not on the page' : q.kind === 'poster' ? 'Poster' : q.id === lead?.id ? 'Across the top of the page' : ''; return (
        <Pressable key={q.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={[(q.caption || 'Picture').replace(/\.$/, ''), word].filter(Boolean).join('. ')} onPress={() => x.card.show({ kind: 'pic', id: q.id })} style={({ hovered }) => [s.frame, { height: high, flexGrow: q.w / q.h, flexBasis: Math.min(high * (q.w / q.h), inner), maxWidth: Math.min(inner, high * (q.w / q.h) * 1.5) }, hovered && { borderColor: c.faint }, on && { borderColor: c.gold }]}><Shot p={p} of={q} style={{ width: '100%', height: '100%', opacity: q.off ? 0.45 : 1 }} />{word ? <View style={s.flag}><Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[s.flagText, held && { color: '#f2b66a' }]}>{word}</Text></View> : null}</Pressable>); })}</View>}
      <View style={s.line}><Btn disabled={full || Boolean(p.ui.adding)} onPress={() => addPictures(p, 'still')}>{adding ? `Adding ${adding.n} of ${adding.of}` : pics.length ? 'Add more pictures' : 'Add pictures'}</Btn>{full ? <T kind="small">The kit holds {K.LIMITS.pics}. Take one out to make room.</T> : null}</View>
      {p.ui.trouble ? <T color={c.bad} accessibilityRole="alert">{p.ui.trouble}</T> : null}
    </View>
  );
}
function People({ x, p, all, inner }) {
  const n = inner >= 720 ? 6 : inner >= 520 ? 5 : inner >= 400 ? 4 : 3; const w = Math.floor((inner - (n - 1) * 10) / n); if (!all.castOn) return null;
  return (
    <View style={{ gap: 12 }}>
      <H say="Everyone adds the photo they want to be seen in, from their own page, and says it's OK. For someone under 18, their guardian says so too.">Photos of everyone</H>
      {!all.people.length ? <View style={s.line}><T>Nobody has joined the film yet.</T>{x.has('cast') && <Btn small onPress={() => x.go('cast')}>Open Cast & Crew</Btn>}</View> : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{all.people.map((q) => { const [id, words, tone] = K.faceState(q); const on = x.card.open?.id === q.id; return (
        <Pressable key={q.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${q.name}, ${q.role}. ${words}`} onPress={() => x.card.show({ kind: 'person', id: q.id })} style={{ width: w, gap: 5 }}>
          <View style={[s.frame, { width: w, height: w * 1.25, alignItems: 'center', justifyContent: 'center' }, on && { borderColor: c.gold }]}>{q.face?.has ? <Shot p={p} of={{ id: q.id, colors: q.face.colors }} say={q.name} style={{ width: '100%', height: '100%', opacity: id === 'ok' ? 1 : 0.55 }} /> : <Avatar name={q.credit} size={Math.min(56, w * 0.5)} />}</View>
          <T kind="strong" numberOfLines={2}>{q.credit}</T><T kind="small" numberOfLines={1}>{q.role}</T><Tag tone={tone}>{SHORT[id]}</Tag>
        </Pressable>); })}</View>}
    </View>
  );
}
const SHORT = { stopped: 'Can\'t be used', none: 'No photo', unsigned: 'Not signed', waiting: 'Needs their OK', guardian: 'Guardian\'s OK', ok: 'Ready' };

/** The credits as a poster has them: small words for the job, tall letters for the name. */
export function Billing({ rows, size = 25 }) {
  return <Text style={[s.bill, { fontSize: size, lineHeight: size * 1.18 }]}>{rows.map((r, i) => <Text key={r.job}>{i ? '   ' : ''}<Text style={{ fontSize: size * 0.56, color: c.muted }}>{r.job} </Text>{r.names.map((n) => n.name.toUpperCase()).join(', ')}</Text>)}</Text>;
}
function Credits({ x, now, all, roomy }) {
  const rows = K.creditsOf(now, all.people);
  return <View style={{ gap: 12 }}><H say={all.castOn ? 'Everyone who has signed is here under the name they asked for. Add anyone who isn\'t in Cast & Crew.' : 'Add everyone who made it.'}>Credits</H>{rows.length ? <Pressable accessibilityRole="button" accessibilityLabel="The credits" onPress={() => x.card.show({ kind: 'credits', id: 'credits' })} style={({ hovered }) => [s.block, hovered && { borderColor: c.faint }, x.card.open?.kind === 'credits' && { borderColor: c.gold }]}><Billing rows={rows} size={roomy ? 25 : 21} /></Pressable> : null}<Btn onPress={() => x.card.show({ kind: 'credits', id: 'credits' })}>{rows.length ? 'Change the credits' : 'Add the credits'}</Btn></View>;
}
function Rest({ x, now, all, roomy }) {
  const facts = [now.year, K.lengthWord(K.said(now, all.from, 'minutes')), K.said(now, all.from, 'genres').join(', '), now.country, now.language].filter(Boolean); const links = now.links.filter((l) => l.name || l.link);
  return <View><H>Everything else</H><Row x={x} open={{ kind: 'facts', id: 'facts' }} title="Facts" say={facts.join(', ') || 'Year, length, genre, country and language'} tag={now.year && now.country && now.language ? null : ['Something\'s missing', 'warn']} roomy={roomy} /><Row x={x} open={{ kind: 'links', id: 'links' }} title="Contact and links" say={[now.contact, links.map((l) => l.name || 'A link').join(', ')].filter(Boolean).join('. ') || 'Who to write to, and where else the film is'} roomy={roomy} /></View>;
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 34 }, undo: { width: 36, height: 34, borderRadius: 5, alignItems: 'center', justifyContent: 'center' }, line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  frame: { borderWidth: 1, borderColor: c.line, borderRadius: 4, overflow: 'hidden', backgroundColor: c.desk }, empty: { aspectRatio: 0.675, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.line, borderRadius: 4, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10 },
  piece: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: c.soft }, tick: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: c.faint, alignItems: 'center', justifyContent: 'center' }, pieceName: { width: 118, fontFamily: f.bold, fontSize: 14, lineHeight: 20, color: c.fg },
  flag: { position: 'absolute', left: 0, bottom: 0, maxWidth: '100%', backgroundColor: 'rgba(11,10,8,.82)', paddingHorizontal: 7, paddingVertical: 3 }, flagText: { fontFamily: f.mid, fontSize: 11.5, color: c.fg },
  block: { borderWidth: 1, borderColor: c.line, borderRadius: 4, backgroundColor: c.desk, paddingVertical: 20, paddingHorizontal: 18 }, bill: { fontFamily: f.display, color: c.fg, textAlign: 'center' },
});
