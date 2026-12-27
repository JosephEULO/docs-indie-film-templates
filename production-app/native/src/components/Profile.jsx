// Your own profile: what you do, how to reach you and the gear you bring. Filled in once, and every studio and project you're on uses it.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { get, patch, post, put } from '../lib/api';
import { useAction, useLoad } from '../lib/hooks';
import { sourceLine } from '../lib/youGot';
import { c } from '../theme';
import { count, QuickGear, RolePick } from './Card';
import { Btn, ErrorNote, Field, Loading, T } from './ui';

export function ProfileForm({ save = 'Save', onSaved, onSkip }) {
  const r = useLoad(() => get('/api/me/profile'), []); const [draft, setDraft] = useState(null); const [said, say] = useState(false); const a = useAction();
  if (!r.data) return r.error ? <View style={{ gap: 10 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />;
  const d = draft || r.data.profile; const set = (k) => (v) => { say(false); setDraft({ ...d, [k]: v }); };
  const send = () => a.run(async () => {
    try { setDraft((await put('/api/me/profile', { name: d.name, roles: d.roles, phone: d.phone, imdb: d.imdb, available: d.available, baseVersion: d.version })).profile); say(true); await onSaved?.(); }
    catch (e) { if (e.data?.code === 'conflict') setDraft(e.data.profile); throw e; }
  });
  return (
    <View>
      <Field label="Name, as you want it credited" maxLength={100} autoComplete="name" value={d.name} onChangeText={set('name')} style={{ marginTop: 0 }} />
      <RolePick value={d.roles} onChange={set('roles')} />
      <View style={s.two}>
        <Field label="Phone" keyboardType="phone-pad" autoComplete="tel" maxLength={40} value={d.phone} onChangeText={set('phone')} style={s.half} />
        <Field label="IMDb link" keyboardType="url" autoCapitalize="none" autoCorrect={false} placeholder="https://www.imdb.com/name/" value={d.imdb} onChangeText={set('imdb')} style={s.half} />
      </View>
      <Field label="When you're free" maxLength={200} placeholder="Weekends, not in March" value={d.available} onChangeText={set('available')} />
      <T kind="small" style={{ marginTop: 12 }}>Teams of studios you're in, and productions whose invite you accept, can see this and your gear. They use {d.email} to reach you.</T>
      <ErrorNote error={a.error} />
      <View style={s.row}><Btn main disabled={a.busy || !d.name.trim()} onPress={send}>{save}</Btn>{onSkip && <Btn quiet onPress={onSkip}>Skip for now</Btn>}{said && <T color={c.ok} accessibilityLiveRegion="polite">Saved</T>}</View>
    </View>
  );
}

export function MyGear({ gear, reload }) {
  const a = useAction();
  return (
    <View>
      <T kind="h2" accessibilityRole="header">Your gear</T>
      {!gear.length && <T style={{ marginTop: 4 }}>Add what you'd bring to a shoot. When a project adds you, your gear comes with you.</T>}
      {gear.map((g) => <View key={g.id} style={s.gear}><View style={{ flex: 1 }}><T kind="strong">{count(g)}</T><T kind="small">{[g.type, sourceLine(g)].filter(Boolean).join(', ')}</T></View><Btn small quiet accessibilityLabel={`Take ${g.name} off your profile`} disabled={a.busy} onPress={() => a.run(async () => { await patch(`/api/list/${g.id}`, { away: true }); await reload(); })}>Take off</Btn></View>)}
      <ErrorNote error={a.error} />
      <View style={{ marginTop: 8 }}><QuickGear onAdd={async (g) => { await post('/api/me/gear', g); await reload(); }} /></View>
    </View>
  );
}
const s = StyleSheet.create({ two: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }, half: { flexGrow: 1, flexBasis: 220 }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginTop: 16 }, gear: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderBottomWidth: 1, borderBottomColor: c.soft } });
