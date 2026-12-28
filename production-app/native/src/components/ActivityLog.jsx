// The activity log (module 'activity_log'): everything done in the app in plain words, day by day, for one studio, one account or one kind
// of thing. Super Admins read all of it, with what's new since they last looked on top (opening it counts as looking). A studio's owner
// reads their own studio's part.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { asAdmin, KINDS, kindOf, tell } from '../../../web/src/lib/activity.js';
import { get, put } from '../lib/api';
import { byDay } from '../lib/activity';
import { clock, when } from '../lib/calls';
import { useAction, useLoad } from '../lib/hooks';
import { useSession } from '../lib/session';
import { c, f } from '../theme';
import { Pick } from './forms';
import { Btn, ErrorNote, Loading, T } from './ui';

const TINT = { studio: c.prep, people: c.story, money: c.delivery, story: c.post, shoot: c.shoot, access: c.gold };
const timeOf = (iso) => { const d = new Date(iso); return clock(d.getHours() * 60 + d.getMinutes()); };

/** Super Admin's own: every studio and every account. */
export default function ActivityLog({ d, q }) {
  const { reload: again } = useSession(); const [seen, setSeen] = useState(0); const names = Object.fromEntries(d.modules.map((m) => [m.id, m.label]));
  const looked = (newest) => { if (newest && newest !== seen) { setSeen(newest); put('/api/admin/log/seen', { upTo: newest }).then(again, () => {}); } };
  return <LogView base="/api/admin/log" q={q} names={names} looked={looked} intro="Every studio and every account. A studio's owner can read their own studio's part. Only Super Admins see the rest."
    picks={() => [['studio', 'Studio', [['', 'Every studio'], ...d.studios.map((x) => [x.id, x.name])]], ['person', 'Account', [['', 'Everyone'], ...d.users.map((u) => [u.id, `${u.name || u.email}`])]]]} />;
}

/** One studio's, for its owner: the same list, without the studio to pick and without what's private to Super Admins. */
export function StudioLog({ id, q, modules }) {
  return <LogView base={`/api/studios/${id}/log`} q={q} names={Object.fromEntries(modules.map((m) => [m.id, m.label]))} oneStudio intro="Who did what in this studio, and when. Only its owner and Super Admins see this."
    picks={(r) => [['person', 'Who', [['', 'Everyone'], ...(r?.people ?? []).map((u) => [u.id, u.name || 'Someone'])]], ['project', 'Project', [['', 'Every project'], ...(r?.projects ?? []).map((p) => [p.id, p.title])]]]} />;
}

function LogView({ base, q, names, picks, intro, looked, oneStudio }) {
  const router = useRouter(); const a = useAction(); const [room, setRoom] = useState(0); const [older, setOlder] = useState({ key: '', rows: [], more: false });
  const chosen = (n) => ({ studio: n.studio || undefined, project: n.project || undefined, person: n.person || undefined, kind: n.kind || undefined });
  const want = ['studio', 'project', 'person', 'kind'].filter((k) => q[k]).map((k) => `${k}=${encodeURIComponent(q[k])}`).join('&'); const r = useLoad(() => get(`${base}${want ? `?${want}` : ''}`), [base, want]);
  const newest = r.data?.newest; useEffect(() => { looked?.(newest); }, [newest]);
  const set = (k, v) => router.setParams(chosen({ ...q, [k]: v })); const all = [...picks(r.data), ['kind', 'What was done', [['', 'Everything'], ...KINDS]]];
  const extra = older.key === want ? older : null; const rows = [...(r.data?.rows ?? []), ...(extra?.rows ?? [])]; const more = extra ? extra.more : r.data?.more; const news = r.data?.news ?? []; const wide = room >= 600; const half = { marginTop: 0, width: wide ? Math.min(220, Math.floor((room - 20) / 3)) : room ? Math.floor((room - 10) / 2) : '48%' };
  const next = () => a.run(async () => { const o = await get(`${base}?${want ? `${want}&` : ''}before=${rows.at(-1).id}`); setOlder({ key: want, rows: [...(extra?.rows ?? []), ...o.rows], more: o.more }); });
  return (
    <View key="log" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ gap: 18 }}>
      <T>{intro}</T>
      {news.length > 0 && <View style={s.news}><T kind="h2" accessibilityRole="header">New since you last looked</T>{news.map((x) => <Entry key={x.id} x={x} names={names} wide={wide} dated />)}</View>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        {all.map(([k, label, options], i) => <Pick key={k} bare label={label} value={q[k] ?? ''} options={options} onChange={(v) => set(k, v)} style={wide || i > 0 ? half : { ...half, width: '100%' }} />)}
        {want ? <Btn small quiet style={{ alignSelf: 'center' }} onPress={() => router.setParams(chosen({}))}>Show it all</Btn> : null}
      </View>
      <ErrorNote error={r.error ?? a.error} />
      {!r.data ? (r.error ? <Btn onPress={r.reload}>Try again</Btn> : <Loading />) : (
        <View style={[{ gap: 22 }, r.loading && { opacity: 0.5 }]}>
          {byDay(rows).map((g) => <View key={g.key}><T kind="h2" accessibilityRole="header" style={{ marginBottom: 2 }}>{g.name}</T>{g.runs.map((run) => <Run key={run[0].id} run={run} names={names} wide={wide} q={oneStudio ? { ...q, studio: 'this' } : q} />)}</View>)}
          {!rows.length && <T>{want ? 'Nothing like that yet.' : 'Nothing has been done yet.'}</T>}
          {more && <Btn disabled={a.busy} onPress={next}>Show older</Btn>}
        </View>
      )}
    </View>
  );
}

/** The same thing done over and over reads as one line, and opens to all of them. */
export function Run({ run, ...x }) {
  const [open, setOpen] = useState(false); if (run.length < 3) return run.map((r) => <Entry key={r.id} x={r} {...x} />);
  return <>{(open ? run : run.slice(0, 1)).map((r) => <Entry key={r.id} x={r} {...x} />)}<Pressable accessibilityRole="button" aria-expanded={open} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={({ hovered }) => [s.fold, x.wide && { paddingLeft: 104 }, hovered && { backgroundColor: c.head }]}><T kind="small" color={c.gold}>{open ? 'Show less' : `and ${run.length - 1} more like this`}</T></Pressable></>;
}
function Entry({ x, names, wide, dated, q }) {
  const { who, did } = tell(x, names); const where = [!q?.studio && x.action !== 'studio_created' && x.studio_name, x.project_title, asAdmin(x) && 'as Super Admin'].filter(Boolean).join(', '); const at = dated ? when(x.at) : timeOf(x.at);
  return (
    <View style={s.row}>
      {wide && <Text style={[s.time, dated && { width: 124 }]}>{at}</Text>}<View style={[s.mark, { backgroundColor: TINT[kindOf(x.action)] }]} />
      <View style={{ flex: 1, minWidth: 0 }}><T>{who ? <T kind="strong">{who} </T> : null}{did}</T>{(where || !wide) && <T kind="small">{[!wide && at, where].filter(Boolean).join(', ')}</T>}</View>
    </View>
  );
}
const s = StyleSheet.create({
  news: { backgroundColor: c.goldWash, borderRadius: 6, padding: 14 }, row: { flexDirection: 'row', gap: 12, paddingVertical: 8, alignItems: 'flex-start' }, mark: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
  time: { width: 72, fontFamily: f.mid, fontSize: 13, lineHeight: 22, color: c.muted, fontVariant: ['tabular-nums'] }, fold: { minHeight: 36, justifyContent: 'center', paddingLeft: 20, borderRadius: 4 },
});
