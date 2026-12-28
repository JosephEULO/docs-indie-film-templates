// The history: every film with an archive copy, by year. One studio's, or everybody's for a Super Admin.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { lineOf, shelf } from '../../../web/src/lib/archive.js';
import { del, get } from '../lib/api';
import { many } from '../lib/calls';
import { useAction, useLayout, useLoad } from '../lib/hooks';
import { c } from '../theme';
import { Sure } from './AdminParts';
import { Label, Poster, Uses } from './ArchiveCopy';
import { Btn, ErrorNote, Field, Loading, T } from './ui';

export function Shelf({ copies, admin, onChanged }) {
  const [open, setOpen] = useState(null); const { layout } = useLayout(); const roomy = !['compact', 'short'].includes(layout);
  return <View style={{ gap: 26 }}>{shelf(copies).map((y) => (
    <View key={y.year}><T kind="h2" accessibilityRole="header">{y.year}</T>
      {y.films.map((k) => <View key={k.id} style={s.one}>
        <Pressable accessibilityRole="button" aria-expanded={open === k.id} accessibilityState={{ expanded: open === k.id }} accessibilityLabel={`${k.title}. ${lineOf(k)}`} onPress={() => setOpen(open === k.id ? null : k.id)} style={({ hovered }) => [s.row, hovered && { backgroundColor: c.head }]}>
          {open !== k.id && <Poster src={k.poster} title={k.title} width={44} />}<View style={{ flex: 1, minWidth: 0, gap: 1 }}><T kind="strong">{k.title}</T><T kind="small">{lineOf(k)}</T>{admin ? <T kind="small">{k.studio.name}{k.live ? '' : ', the project is deleted'}</T> : null}</View><T kind="small">{open === k.id ? 'Close' : 'Open'}</T></Pressable>
        {open === k.id && <View style={{ gap: 14, paddingBottom: 18 }}><Label copy={k} roomy={roomy} /><Uses copy={k} />{admin && <Drop k={k} onChanged={onChanged} />}</View>}</View>)}</View>))}</View>;
}
function Drop({ k, onChanged }) {
  const a = useAction(); const [on, set] = useState(false); const [why, setWhy] = useState(''); if (!on) return <View style={{ flexDirection: 'row' }}><Btn small quiet onPress={() => set(true)}>Take it out of the history</Btn></View>;
  return <View style={{ gap: 10, maxWidth: 520, alignItems: 'flex-start' }}><Field label="Why it's coming out" value={why} onChangeText={setWhy} maxLength={300} style={{ alignSelf: 'stretch' }} /><T kind="small">Your reason goes in the activity log.</T>
    <Sure ask="Take it out" sure="Yes, take it out" why={k.live ? 'The project keeps its own film and script.' : 'The project is deleted, so this is the last copy the app has. This can\'t be undone.'} disabled={a.busy || !why.trim()} onSure={() => a.run(async () => { await del(`/api/admin/archive/${k.id}`, { why }); await onChanged(); })} /><ErrorNote error={a.error} /></View>;
}
/** Super Admin's page. */
export function WholeHistory({ d }) {
  const on = d.modules.some((m) => m.id === 'archive' && m.enabled); const r = useLoad(() => (on ? get('/api/admin/archive') : Promise.resolve({ copies: [] })), [on]); if (!on) return <T>The archive is switched off. Turn on Archive copy under Module switches to use it.</T>;
  if (!r.data) return r.error ? <View style={{ gap: 10 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />; const { copies } = r.data;
  return <View style={{ gap: 20 }}><T>{copies.length ? `${many(copies.length, 'film')} from every studio, the deleted ones included.` : 'No film has been kept yet. A producer keeps one from the Archive copy page of a finished project.'}</T><Shelf copies={copies} admin onChanged={r.reload} /></View>;
}
const s = StyleSheet.create({ one: { borderBottomWidth: 1, borderBottomColor: c.soft }, row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 9 } });
