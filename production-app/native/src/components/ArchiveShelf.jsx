// The history: every film with an archive copy, by year. One studio's, or everybody's for a Super Admin.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { lineOf, shelf } from '../../../web/src/lib/archive.js';
import { del, get } from '../lib/api';
import { many } from '../lib/calls';
import { useAction, useLoad } from '../lib/hooks';
import { c } from '../theme';
import { Sure } from './AdminParts';
import { Label, Poster, Uses } from './ArchiveCopy';
import { Btn, ErrorNote, Field, Loading, T } from './ui';

export function Shelf({ copies, admin, onChanged }) {
  const [open, setOpen] = useState(null); const [w, setW] = useState(0); const roomy = w >= 560; const across = w >= 560 ? Math.floor((w + 20) / 168) : 3; const gap = w >= 560 ? 20 : 14; const wide = Math.floor((w - gap * (across - 1)) / across);
  return <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: 30 }}>{w > 0 && shelf(copies).map((y) => { const k = y.films.find((f) => f.id === open); return (
    <View key={y.year} style={{ gap: 12 }}><T kind="h2" accessibilityRole="header">{y.year}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{y.films.map((f) => (
        <Pressable key={f.id} accessibilityRole="button" aria-expanded={open === f.id} accessibilityState={{ expanded: open === f.id }} accessibilityLabel={`${f.title}. ${lineOf(f)}`} onPress={() => setOpen(open === f.id ? null : f.id)} style={{ width: wide, gap: 6 }}>
          {({ hovered }) => <><View style={[s.frame, (open === f.id || hovered) && { borderColor: open === f.id ? c.gold : c.line }]}><Poster src={f.poster} title={f.title} width={wide - 6} /></View>
            <View><T kind="strong" color={open === f.id ? c.gold : undefined}>{f.title}</T><T kind="small">{lineOf({ ...f, year: '' })}</T>{admin ? <T kind="small">{f.studio.name}{f.live ? '' : ', project deleted'}</T> : null}</View></>}
        </Pressable>))}</View>
      {k && <View key={k.id} style={{ gap: 14 }}><Label copy={k} roomy={roomy} /><Uses copy={k} />{admin && <Drop k={k} onChanged={onChanged} />}</View>}
    </View>); })}</View>;
}
function Drop({ k, onChanged }) {
  const a = useAction(); const [on, set] = useState(false); const [why, setWhy] = useState(''); if (!on) return <View style={{ flexDirection: 'row' }}><Btn small quiet onPress={() => set(true)}>Take it out of the history</Btn></View>;
  return <View style={{ gap: 10, maxWidth: 520, alignItems: 'flex-start' }}><Field label="Why it's coming out" value={why} onChangeText={setWhy} maxLength={300} style={{ alignSelf: 'stretch' }} /><T kind="small">Your reason goes in the activity log, where the studio's owner can read it.</T>
    <Sure ask="Take it out" sure="Yes, take it out" why={k.live ? 'The project keeps its own film and script.' : 'The project is deleted, so this is the last copy the app has. This can\'t be undone.'} disabled={a.busy || !why.trim()} onSure={() => a.run(async () => { await del(`/api/admin/archive/${k.id}`, { why }); await onChanged(); })} /><ErrorNote error={a.error} /></View>;
}
/** Super Admin's page. */
export function WholeHistory({ d }) {
  const on = d.modules.some((m) => m.id === 'archive' && m.enabled); const r = useLoad(() => (on ? get('/api/admin/archive') : Promise.resolve({ copies: [] })), [on]); if (!on) return <T>The archive is switched off. Turn on Archive copy under Module switches to use it.</T>;
  if (!r.data) return r.error ? <View style={{ gap: 10 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />; const { copies } = r.data;
  return <View style={{ gap: 20 }}><T>{copies.length ? `${many(copies.length, 'film')} from every studio, the deleted ones included.` : 'No film has been kept yet. A producer keeps one from the Archive copy page of a finished project.'}</T><Shelf copies={copies} admin onChanged={r.reload} /></View>;
}
const s = StyleSheet.create({ frame: { borderWidth: 2, borderColor: 'transparent', borderRadius: 4, padding: 1 } });
