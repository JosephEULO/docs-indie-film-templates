// A project's settings: its name, its key dates, when cast and crew get their copies, and everything done on it in plain words.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { get, patch } from '../lib/api';
import { byDay } from '../lib/activity';
import { useAction, useLoad } from '../lib/hooks';
import { useKept } from '../lib/project';
import { changesOf, dateTrouble, KEY_DATES, setupTrouble, TYPES, withEdits } from '../lib/setup';
import { c } from '../theme';
import { Run } from './ActivityLog';
import Delivery from './Delivery';
import { DayField, Pick } from './forms';
import { Btn, ErrorNote, Field, Loading, T } from './ui';

export default function Settings({ x }) {
  const { project } = x; const path = `/api/projects/${project.id}`; const a = useAction(); const [room, setRoom] = useState(0); const [said, say] = useState('');
  const [edits, set, drop] = useKept(x, `settings:${project.id}`, null); const now = withEdits(project, edits); const body = changesOf(project, edits); const wrong = body ? setupTrouble(now) : '';
  const log = useLoad(() => get(`${path}/activity`), [path]); const wide = room >= 640; const third = { marginTop: 0, width: room >= 440 ? Math.floor((room - 24) / 3) : '100%' };
  const edit = (q) => { say(''); set({ ...edits, ...q }); };
  const save = () => a.run(async () => { await patch(path, body); await x.reload(); drop(); say('Saved'); log.reload(); });
  return (
    <View key="settings" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ gap: 26, maxWidth: 860 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}><T kind="title" accessibilityRole="header" style={{ flexShrink: 1 }}>Settings & activity</T>{body && <Btn small main disabled={a.busy || Boolean(wrong)} onPress={save}>Save changes</Btn>}</View>
      <View>
        <T kind="h2" accessibilityRole="header">The project</T>
        <View style={wide && { flexDirection: 'row', gap: 12 }}>
          <Field label="Title" value={now.title} onChangeText={(title) => edit({ title })} maxLength={120} style={wide && { flex: 2 }} />
          <Pick label="Format" value={now.type} options={TYPES.map(([t, l]) => [t, `${t} (${l.charAt(0).toLowerCase()}${l.slice(1)})`])} onChange={(type) => edit({ type })} style={wide && { flex: 1.6 }} />
        </View>
      </View>
      <View>
        <T kind="h2" accessibilityRole="header">Key dates</T>
        <T kind="small" style={{ marginBottom: 12 }}>The schedule and the dates board follow these.</T>
        <View style={s.wrap}>{KEY_DATES.map(([k, l]) => <DayField key={k} clearable label={l} value={now.dates[k] || ''} onChange={(v) => edit({ dates: { ...edits?.dates, [k]: v } })} style={third} />)}</View>
        {dateTrouble(now.dates) ? <T color="#f2b66a" style={{ marginTop: 10 }}>{dateTrouble(now.dates)}</T> : null}
      </View>
      <View>
        <T kind="h2" accessibilityRole="header">When people get their copies</T>
        <T kind="small" style={{ marginBottom: 12, maxWidth: 620 }}>Everyone starts with these. You can change them for one person on their card. Once someone's deal memo goes out, theirs stay as the memo says.</T>
        <View style={wide ? { flexDirection: 'row', gap: 14 } : { gap: 14 }}>
          {[['actor', 'Actors'], ['crew', 'Crew']].map(([k, l]) => <View key={k} style={[s.box, wide && { flex: 1 }]}><T kind="h2">{l}</T><Delivery kind={k} who={`${l}: `} d={now.delivery[k]} change={(q) => edit({ delivery: { ...edits?.delivery, [k]: { ...edits?.delivery?.[k], ...q } } })} /></View>)}
        </View>
      </View>
      <View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <Btn disabled={a.busy || !body || Boolean(wrong)} onPress={save}>{a.busy ? 'Saving…' : 'Save changes'}</Btn>
          {body && !a.busy && <Btn quiet onPress={() => { drop(); say(''); }}>Undo my changes</Btn>}
          {said && !body ? <T kind="small" accessibilityLiveRegion="polite" color={c.ok}>{said}</T> : null}
        </View>
        {wrong ? <T kind="small" style={{ marginTop: 8 }}>{wrong}</T> : null}<ErrorNote error={a.error} />
      </View>
      <Activity log={log} wide={wide} modules={x.modules} />
    </View>
  );
}

const FIRST = 30;
function Activity({ log, wide, modules }) {
  const [all, setAll] = useState(false); const names = Object.fromEntries(modules.map((m) => [m.id, m.label])); const rows = log.data?.activity ?? [];
  return (
    <View style={{ gap: 14, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 22 }}>
      <View><T kind="h2" accessibilityRole="header">Activity</T><T kind="small">Who did what on this project{rows.length >= 100 ? ', the last 100 things' : ''}. Producers see this.</T></View>
      <ErrorNote error={log.error} />
      {!log.data ? (log.error ? <Btn onPress={log.reload}>Try again</Btn> : <Loading />) : byDay(all ? rows : rows.slice(0, FIRST)).map((g) => <View key={g.key}><T kind="strong" accessibilityRole="header">{g.name}</T>{g.runs.map((run) => <Run key={run[0].id} run={run} names={names} wide={wide} />)}</View>)}
      {log.data && !rows.length && <T>Nothing yet.</T>}
      {!all && rows.length > FIRST && <Btn small onPress={() => setAll(true)}>Show older</Btn>}
    </View>
  );
}
const s = StyleSheet.create({ wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, box: { padding: 14, gap: 4, borderWidth: 1, borderColor: c.line, borderRadius: 6, backgroundColor: c.head } });
