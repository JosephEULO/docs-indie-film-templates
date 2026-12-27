// The panel beside the vision book: everything about one look, or one reference.
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { addColors, chart, dropLook, dropRef, editLook, editRef, hexOf, isLink, LIMITS, linkOf, picsOf, scenesWith, siteOf } from '../../../web/src/lib/visionBook.js';
import { pickPictures, shrink } from '../lib/pickPictures';
import { lookName } from '../lib/vision';
import { c } from '../theme';
import { Chip } from './BoardCard';
import { Icon } from './icons';
import { Words } from './Plan';
import { useBookBeside } from './Vision';
import { Bars, Pic, Swatch } from './VisionParts';
import { Btn, Field, Loading, T } from './ui';

export const visionTitle = (o) => (o.kind === 'look' ? 'Look' : 'Reference');
export default function VisionCard({ x, open }) { const p = useBookBeside(open.book, x.kept); return <VisionPanel p={p} open={open} show={(o) => x.card.show(o && { ...o, book: open.book })} />; }
export function VisionPanel({ p, open, show }) {
  if (!p.now) return <Loading />;
  if (open.kind === 'look') { const look = p.now.looks.find((l) => l.id === open.id); return look ? <Look key={look.id} p={p} look={look} fresh={open.fresh} show={show} /> : <Gone />; }
  const ref = p.now.refs.find((r) => r.id === open.id); return ref ? <Ref key={ref.id} p={p} r={ref} show={show} /> : <Gone />;
}
const Gone = () => <T kind="small">This isn't in the book any more.</T>;
const Part = ({ title, say, children }) => <View style={s.part}><T kind="strong">{title}</T>{say ? <T kind="small">{say}</T> : null}{children}</View>;

function Look({ p, look, fresh, show }) {
  const { now, all } = p; const { canEdit } = all; const [sure, setSure] = useState(false); const set = (more) => p.d.change((n) => editLook(n, look.id, more)); const step = (more, say) => p.act(editLook(now, look.id, more), say);
  const pics = picsOf(now, look); const others = now.refs.filter((r) => !isLink(r) && !look.pics.includes(r.id)); const scenes = scenesWith(now, all.scenes ?? [], look.id); const full = now.refs.length >= LIMITS.refs;
  const flip = (id) => step((l) => ({ pics: l.pics.includes(id) ? l.pics.filter((x) => x !== id) : [...l.pics, id] }), 'changing its pictures');
  const bring = async () => { p.d.look({ trouble: '' }); const files = await pickPictures(Math.min(20, LIMITS.refs - now.refs.length)); if (files.length) await p.bring(files, shrink, look.id); };
  const thumb = (r, on) => <Pressable key={r.id} accessibilityRole="checkbox" accessibilityLabel={`${r.note || 'Picture'}${on ? ', in this look' : ''}`} aria-checked={on} accessibilityState={{ checked: on, disabled: !canEdit }} disabled={!canEdit} onPress={() => flip(r.id)} style={[s.thumb, on && { borderColor: c.gold }]}><Pic v={p} of={r} style={{ width: '100%', height: '100%', opacity: on ? 1 : 0.55 }} />{on && canEdit && <View style={s.tick}><Icon name="done" size={12} color={c.goldInk} /></View>}</Pressable>;
  return (
    <View style={{ gap: 22 }}>
      {look.colors.length > 0 && <Bars colors={look.colors} style={{ height: 54, borderRadius: 4 }} />}
      {canEdit ? <View><Field label="Name" autoFocus={Boolean(fresh)} placeholder={`Look ${now.looks.findIndex((l) => l.id === look.id) + 1}`} maxLength={LIMITS.name} value={look.name} onChangeText={(name) => set({ name })} style={{ marginTop: 0 }} /><Field label="How it feels" placeholder="Cold, and a little too quiet" maxLength={LIMITS.feel} value={look.feel} onChangeText={(feel) => set({ feel })} /></View>
        : <View><T kind="h2">{lookName(look, now.looks)}</T>{look.feel ? <T>{look.feel}</T> : null}</View>}
      <Colors look={look} pics={pics} canEdit={canEdit} step={step} />
      <Part title="Light"><Words label="Light" value={look.light} max={LIMITS.words} canEdit={canEdit} onChange={(light) => set({ light })} hint="One lamp, always behind them." min={66} /></Part>
      <Part title="Camera and lenses"><Words label="Camera and lenses" value={look.camera} max={LIMITS.words} canEdit={canEdit} onChange={(camera) => set({ camera })} hint="Long lens, locked off. We never move until she does." min={66} /></Part>
      <Part title="Pictures it comes from">
        <View style={s.thumbs}>{pics.map((r) => thumb(r, true))}{canEdit && others.map((r) => thumb(r, false))}</View>
        {!pics.length && !others.length && <T kind="small">No pictures yet.</T>}
        {canEdit && !full && <Btn small disabled={Boolean(p.ui.adding)} onPress={bring}>{p.ui.adding ? `Adding ${p.ui.adding.n} of ${p.ui.adding.of}` : 'Add pictures to it'}</Btn>}{p.ui.trouble && p.ui.troubleAt === look.id ? <T color={c.bad}>{p.ui.trouble}</T> : null}
      </Part>
      {all.scenes?.length > 0 && <Part title="Its scenes"><T kind="small">{scenes.length ? `Scene${scenes.length === 1 ? '' : 's'} ${scenes.map((x) => x.number).join(', ')}` : 'None yet.'}</T>{canEdit && <Btn small onPress={() => { p.d.look({ tab: 'scenes', brush: look.id }); show(null); }}>Give it to scenes</Btn>}</Part>}
      {canEdit && (sure ? <View style={{ gap: 8 }}><T>Take this look out?{scenes.length ? ` ${scenes.length === 1 ? 'One scene loses' : `${scenes.length} scenes lose`} it too.` : ''} Its pictures stay on the wall.</T><View style={s.row}><Btn small onPress={() => { p.act(dropLook(now, look.id), 'taking out the look'); show(null); }}>Take it out</Btn><Btn small quiet onPress={() => setSure(false)}>Keep it</Btn></View></View> : <Btn small quiet style={{ marginLeft: -12 }} onPress={() => setSure(true)}>Take this look out</Btn>)}
    </View>
  );
}

/** The look's colors. A tap opens one to change or take out; the chart and its own pictures are there to pick from. */
function Colors({ look, pics, canEdit, step }) {
  const [at, setAt] = useState(null); const [typed, setTyped] = useState(''); const from = [...new Set(pics.flatMap((r) => r.colors))].filter((x) => !look.colors.includes(x)); const hex = hexOf(typed); const full = look.colors.length >= LIMITS.colors; const open = at !== null; const old = look.colors[at];
  const put = (x) => { if (old) step((l) => ({ colors: [...new Set(l.colors.map((y, i) => (i === at ? x : y)))] }), 'changing the color'); else { step((l) => addColors(l, [x]), 'adding the color'); if (look.colors.length + 1 >= LIMITS.colors) setAt(null); } setTyped(''); };
  if (!canEdit) return look.colors.length ? null : <T kind="small">No colors yet.</T>;
  return (
    <Part title="Colors">
      <View style={s.row}>{look.colors.map((x, i) => <Swatch key={x} color={x} on={at === i} label={`Color ${x}`} onPress={() => { setAt(at === i ? null : i); setTyped(''); }} />)}
        {!full && <Pressable accessibilityRole="button" accessibilityLabel="Add a color" accessibilityState={{ expanded: open && !old }} onPress={() => setAt(open && !old ? null : -1)} style={[s.add, open && !old && { borderColor: c.gold }]}><Icon name="plus" size={18} color={open && !old ? c.gold : c.muted} /></Pressable>}</View>
      {open && (
        <View style={s.chart}>
          <T kind="small">{old ? `Change ${old}` : 'Pick a color'}</T>
          {from.length > 0 && <View style={{ gap: 5 }}><T kind="small">From its pictures</T><View style={[s.row, { gap: 4 }]}>{from.slice(0, 16).map((x) => <Swatch key={x} size={30} color={x} onPress={() => put(x)} />)}</View></View>}
          <View style={{ gap: 2 }}>{chart(10).map((r, i) => <View key={i} style={{ flexDirection: 'row', gap: 2 }}>{r.map((x) => <Pressable key={x} accessibilityRole="button" accessibilityLabel={x} onPress={() => put(x)} style={{ flex: 1, height: 28, backgroundColor: x, borderRadius: 2 }} />)}</View>)}</View>
          <View style={[s.row, { flexWrap: 'nowrap' }]}><Field bare label="Color code" placeholder="#1a2b3c" autoCapitalize="none" autoCorrect={false} maxLength={7} value={typed} onChangeText={setTyped} onSubmitEditing={() => { if (hex) put(hex); }} style={{ marginTop: 0, flex: 1 }} />{hex ? <View style={{ width: 28, height: 28, borderRadius: 4, backgroundColor: hex }} /> : null}<Btn disabled={!hex} onPress={() => put(hex)}>Use it</Btn></View>
          <View style={s.row}>{old && <Btn small onPress={() => { step((l) => ({ colors: l.colors.filter((x) => x !== old) }), 'taking out the color'); setAt(null); }}>Take it out</Btn>}<Btn small quiet onPress={() => setAt(null)}>Done</Btn></View>
        </View>
      )}
    </Part>
  );
}

function Ref({ p, r, show }) {
  const { now, all } = p; const { canEdit } = all; const link = isLink(r); const set = (more) => p.d.change((n) => editRef(n, r.id, more)); const [url, setUrl] = useState(r.url ?? '');
  const flip = (l) => p.act(editLook(now, l.id, (x) => ({ pics: x.pics.includes(r.id) ? x.pics.filter((y) => y !== r.id) : [...x.pics, r.id] })), 'changing its looks');
  return (
    <View style={{ gap: 20 }}>
      {link ? <View style={{ gap: 8 }}><T kind="h2">{siteOf(r.url)}</T><Btn main accessibilityRole="link" onPress={() => Linking.openURL(r.url)}>Open it</Btn></View> : <Pic large v={p} of={r} fit="contain" style={{ width: '100%', aspectRatio: Math.max(0.5, r.w / r.h), borderRadius: 3 }} />}
      <Part title="What to look at"><Words label="What to look at" value={r.note} max={LIMITS.note} canEdit={canEdit} onChange={(note) => set({ note })} hint="The way the window is the only light." min={66} /></Part>
      {link ? (canEdit && <Field label="Link" autoCapitalize="none" autoCorrect={false} inputMode="url" maxLength={LIMITS.url} value={url} onChangeText={(t) => { setUrl(t); const ok = linkOf(t); if (ok) set({ url: ok }); }} style={{ marginTop: 0 }} />)
        : canEdit ? <Field label="Where it's from" placeholder="The film, the painter, your own photo" maxLength={LIMITS.from} value={r.from} onChangeText={(from) => set({ from })} style={{ marginTop: 0 }} /> : r.from ? <Part title="Where it's from"><T>{r.from}</T></Part> : null}
      {!link && r.colors.length > 0 && <Part title="Its colors"><Bars colors={r.colors} style={{ height: 40, borderRadius: 4 }} />{canEdit && now.looks.length < LIMITS.looks && <Btn small onPress={() => { const id = p.lookFrom(r); p.d.look({ tab: 'book' }); show({ id, kind: 'look', fresh: true }); }}>Make a look from it</Btn>}</Part>}
      {!link && now.looks.length > 0 && <Part title="Looks it belongs to"><View style={s.row}>{now.looks.map((l) => <Chip key={l.id} small disabled={!canEdit} on={l.pics.includes(r.id)} label={lookName(l, now.looks)} onPress={() => flip(l)} />)}</View></Part>}
      {canEdit && <Btn small quiet style={{ marginLeft: -12 }} onPress={() => { p.act(dropRef(now, r.id), link ? 'taking out the link' : 'taking out the picture'); show(null); }}>{link ? 'Take this link out' : 'Take this picture out'}</Btn>}
    </View>
  );
}
const s = StyleSheet.create({
  part: { gap: 8 }, row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, add: { width: 44, height: 44, borderRadius: 4, borderWidth: 1, borderStyle: 'dashed', borderColor: c.faint, alignItems: 'center', justifyContent: 'center' },
  chart: { gap: 10, padding: 12, borderRadius: 6, backgroundColor: c.head }, thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, thumb: { width: 78, height: 58, borderRadius: 4, borderWidth: 2, borderColor: 'transparent', overflow: 'hidden' },
  tick: { position: 'absolute', right: 3, top: 3, width: 18, height: 18, borderRadius: 9, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' },
});
