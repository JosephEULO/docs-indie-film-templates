// The references: pictures pinned to a wall in their own shapes, and links to ones that live somewhere else. On a Mac, pictures can be
// dropped straight onto it.
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { isLink, LIMITS, linkOf, newId, SHOTDECK, siteOf } from '../../../web/src/lib/visionBook.js';
import { useDrop } from '../lib/drop';
import { pickPictures, shrink } from '../lib/pickPictures';
import { columns, refName } from '../lib/vision';
import { c, f } from '../theme';
import { Pic } from './VisionParts';
import { Btn, Field, T } from './ui';

/** The ways in: pictures, a link, and ShotDeck. Shown on the wall, and as the first question in an empty book. */
export function AddRefs({ p, pick, main, onAdded }) {
  const { now, ui } = p; const [link, setLink] = useState(null); const full = now.refs.length >= LIMITS.refs; const url = linkOf(link ?? '');
  const pictures = async () => { p.d.look({ trouble: '' }); const files = await pickPictures(Math.min(20, LIMITS.refs - now.refs.length)); if (!files.length) return; onAdded?.(); await p.bring(files, shrink); };
  const keep = () => { if (!url) return; const id = newId('r'); p.act({ refs: [...now.refs, { id, note: '', url }] }, 'adding the link'); setLink(null); onAdded?.(); pick({ id, kind: 'ref' }); };
  return (
    <View style={{ gap: 10 }}>
      <View style={s.row}><Btn main={main} disabled={full || Boolean(ui.adding)} onPress={pictures}>{ui.adding ? `Adding ${ui.adding.n} of ${ui.adding.of}` : 'Add pictures'}</Btn><Btn disabled={full} onPress={() => setLink(link === null ? '' : null)}>Add a link</Btn><Btn quiet onPress={() => Linking.openURL(SHOTDECK)}>Browse ShotDeck</Btn></View>
      {link !== null && <View style={[s.row, { flexWrap: 'nowrap', maxWidth: 520 }]}><Field bare autoFocus label="Link to a reference" placeholder="Paste the link" autoCapitalize="none" autoCorrect={false} inputMode="url" maxLength={LIMITS.url} value={link} onChangeText={setLink} onSubmitEditing={keep} style={{ marginTop: 0, flex: 1 }} /><Btn disabled={!url} onPress={keep}>Add it</Btn></View>}
      {link !== null && link.trim().length > 6 && !url && <T kind="small">That doesn't look like a web address yet.</T>}
      {ui.trouble && !ui.troubleAt ? <T color={c.bad} accessibilityRole="alert">{ui.trouble}</T> : null}
      {full && <T kind="small">The book holds {LIMITS.refs} references. Take one out to make room.</T>}
    </View>
  );
}
export default function Wall({ p, sel, pick, width }) {
  const { now, all } = p; const { canEdit } = all; const n = Math.max(2, Math.min(6, Math.floor(width / (width < 560 ? 170 : 220)))); const w = Math.floor((width - (n - 1) * 8) / n);
  const spot = useDrop(canEdit, (_f, files) => { const list = files.filter((x) => x.type.startsWith('image/')); if (list.length) p.bring(list, shrink); });
  const tall = (r) => (isLink(r) ? 0.62 : Math.min(2.2, r.h / r.w)) + (r.note.trim() ? 0.14 : 0);
  return (
    <View ref={spot} style={{ gap: 16, minHeight: 320 }}>
      {canEdit && <AddRefs p={p} pick={pick} main={!now.refs.length} />}
      {!now.refs.length && <View style={{ gap: 6, maxWidth: 520 }}><T kind="h2">Nothing on the wall yet</T><T>Stills, photos, paintings, a street you walked past. Pull in whatever looks like this film.</T></View>}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
        {columns(now.refs, n, tall).map((col, i) => <View key={i} style={{ width: w, gap: 8 }}>{col.map((r) => { const on = sel === r.id; return (
          <Pressable key={r.id} accessibilityRole="button" accessibilityLabel={isLink(r) ? `Link to ${siteOf(r.url)}${r.note ? `, ${r.note}` : ''}` : `Picture, ${refName(now, r)}`} accessibilityState={{ selected: on }} onPress={() => pick({ id: r.id, kind: 'ref' })} style={({ hovered }) => [s.tile, hovered && { borderColor: c.faint }, on && { borderColor: c.gold }]}>
            {isLink(r) ? <View style={[s.link, { height: Math.round(w * 0.62) }]}><Text numberOfLines={1} style={s.site}>{siteOf(r.url)}</Text><T kind="small">Opens in your browser</T></View> : <Pic v={p} of={r} style={{ width: '100%', aspectRatio: 1 / Math.min(2.2, r.h / r.w) }} />}
            {r.note.trim() ? <T kind="small" numberOfLines={2} color={c.fg} style={{ paddingHorizontal: 9, paddingVertical: 7 }}>{r.note.trim()}</T> : null}
          </Pressable>); })}</View>)}
      </View>
      {canEdit && now.refs.length > 0 && <T kind="small" style={{ maxWidth: 560 }}>These are for your team to look at, not to put in the film. ShotDeck needs its own account, and its stills stay there: add a link to one, not a copy.</T>}
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, tile: { borderRadius: 4, borderWidth: 1, borderColor: 'transparent', overflow: 'hidden', backgroundColor: c.head },
  link: { justifyContent: 'flex-end', gap: 2, padding: 10, backgroundColor: c.raised }, site: { fontFamily: f.display, fontSize: 18, color: c.fg },
});
