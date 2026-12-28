// Someone's own dashboard: the next day they're called, what's waiting on them, the days after, and every project they're on, with one
// schedule across all of them along the bottom. On a Mac their studios are on the left and they are on the right.
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { get, post } from '../lib/api';
import { clock, dayLong } from '../lib/calls';
import { doing, nextDue } from '../lib/cast';
import { board, headline } from '../lib/home';
import { useAction, useLayout, useLoad } from '../lib/hooks';
import { useSession } from '../lib/session';
import { c, f } from '../theme';
import { Tag } from './CastParts';
import { count } from './Card';
import { Icon } from './icons';
import ListRow from './ListRow';
import { YouBar } from './PageBar';
import { AllSchedule } from './Schedule';
import { NewStudio, RequestAccess } from './StudioForms';
import { aiLine, useAiKeys } from './AiKeys';
import { Avatar, Btn, ErrorNote, Fact, Loading, T } from './ui';
import Workspace from './Workspace';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function Dash() {
  const { me } = useSession(); const { layout } = useLayout(); const router = useRouter(); const [room, setRoom] = useState(0); const r = useLoad(() => get('/api/me/home'), []); const { reload } = r;
  const own = useLoad(() => (typeof me.hasProfile === 'boolean' ? get('/api/me/profile') : Promise.resolve(null)), [me.hasProfile]); const again = own.reload;
  const ai = useAiKeys(me.guideOn); const aiAgain = ai.reload;
  // Something may have been signed or confirmed on another screen, so it's read again whenever this one comes back.
  useFocusEffect(useCallback(() => { reload(); again(); aiAgain(); }, [reload, again, aiAgain]));
  const d = r.data; const bar = (x) => <YouBar at="home" {...x} />; const small = !(layout === 'desk' || layout === 'two-pane'); const wide = room >= 780;
  const made = (id) => router.push(`/studio/${id}`);
  if (!d) return <Workspace title="Your dashboard" bar={bar}>{r.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />}</Workspace>;

  const { next, needs, later } = board(d, { profile: me.hasProfile }); const start = me.inviteOnly && !me.canCreateStudios ? <RequestAccess /> : <NewStudio onMade={made} />; const none = !d.studios.length;
  const left = {
    label: 'Your studios',
    body: (
      <View>
        {d.studios.map((x) => <View key={x.id} style={{ marginBottom: 16 }}><ListRow to={`/studio/${x.id}`}>{x.name}</ListRow>{x.projects.map((p) => <View key={p.id} style={{ marginLeft: 14 }}><ListRow to={`/project/${p.id}`}>{p.title}</ListRow></View>)}{!x.projects.length && <T kind="small" style={{ marginLeft: 18 }}>No projects yet</T>}</View>)}
        {none && <T kind="small" style={{ marginBottom: 14 }}>You're not on a studio's team yet.</T>}
        <T kind="strong" style={{ marginBottom: 6 }}>{me.inviteOnly && !me.canCreateStudios ? 'A studio of your own' : 'New studio'}</T>{start}
      </View>
    ),
  };
  const right = { label: 'You', icon: 'card', body: <You me={me} own={own.data} ai={me.guideOn ? ai.data?.keys : null} /> };
  const waiting = (
    <View>
      <T kind="title" accessibilityRole="header">{headline(needs.length)}</T>
      <View style={{ marginTop: 10 }}>{needs.map((n) => <Need key={n.key} {...n} />)}</View>
      {!needs.length && <T>Anything to fill in, sign, confirm or check shows here, from every project you're on.</T>}
    </View>
  );
  const rest = (
    <View style={{ gap: 26 }}>
      {later.length > 0 && <View><T kind="h2" accessibilityRole="header">Coming up</T>{later.slice(0, 6).map((x) => <Later key={x.id} d={x} />)}</View>}
      {d.work.length > 0 && <View><T kind="h2" accessibilityRole="header">Projects you're on</T>{d.work.map((w) => <Work key={w.id} w={w} />)}</View>}
      {small && !none && <View><T kind="h2" accessibilityRole="header">Your studios</T>{d.studios.map((x) => <Row key={x.id} to={`/studio/${x.id}`} label={x.name}><View style={{ flex: 1 }}><T kind="strong">{x.name}</T><T kind="small">{x.projects.length ? x.projects.map((p) => p.title).join(', ') : 'No projects yet'}</T></View></Row>)}</View>}
      {none && !d.work.length && small && <View><T kind="h2" accessibilityRole="header">{me.inviteOnly && !me.canCreateStudios ? 'Start a studio' : 'Start your first studio'}</T><T style={{ marginBottom: 8 }}>A studio holds your projects. Only you and the teammates you add can see it.</T>{start}</View>}
      {!d.work.length && !d.studios.length && <T kind="small">On a project as cast or crew? Open the link in your invite, and it shows here from then on.</T>}
    </View>
  );
  const planned = d.projects.some((p) => p.dates?.shootStart);
  return (
    <Workspace title="Your dashboard" left={left} right={right} bar={bar} schedule={planned ? <AllSchedule projects={d.projects} narrow={layout !== 'desk'} onOpen={(id) => { const p = d.projects.find((x) => x.id === id); const w = d.work.find((x) => x.projectId === id); return p.studioId ? () => router.push(`/project/${id}`) : w ? () => router.push(`/work/${w.id}`) : undefined; }} /> : null}>
      <ScrollView keyboardShouldPersistTaps="handled" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} contentContainerStyle={{ padding: layout === 'compact' ? 16 : 24, paddingBottom: 40, gap: 26 }}>
        {r.error && <ErrorNote error={r.error} />}
        {next && <NextCall key={next.id} d={next} wide={room >= 560} onDone={reload} />}
        <View style={wide ? { flexDirection: 'row', gap: 40, alignItems: 'flex-start' } : { gap: 28 }}><View style={wide && { flex: 1.25 }}>{waiting}</View><View style={wide && { flex: 1 }}>{rest}</View></View>
      </ScrollView>
    </Workspace>
  );
}

/** The next day they're called, with their own time the biggest thing on the screen. */
function NextCall({ d, wide, onDone }) {
  const router = useRouter(); const a = useAction(); const [yes, setYes] = useState(false); const done = yes || d.confirmed === true;
  return (
    <View style={[s.call, wide && { flexDirection: 'row', alignItems: 'center', gap: 28 }]}>
      <View><T kind="small">{d.yours ? 'You\'re called at' : 'The crew is called at'}</T><Text style={[s.big, !wide && { fontSize: 54, lineHeight: 60 }]}>{clock(d.call)}</Text></View>
      <View style={{ flex: wide ? 1 : undefined, gap: 2 }}>
        <T kind="h2" accessibilityRole="header">{dayLong(d.date)}</T><T>{d.project}, day {d.day} of {d.total}{d.as ? `, as ${d.as}` : ''}</T>{d.location ? <T kind="small">{d.location}</T> : null}
        <View style={s.acts}>
          {d.confirmed === false && !done && <Btn main disabled={a.busy} onPress={() => a.run(async () => { await post(`/api/me/calls/${d.id}/confirm`); setYes(true); onDone(); })}>Confirm I got it</Btn>}
          {d.opens ? <Btn accessibilityRole="link" onPress={() => router.push(`/call/${d.id}`)}>Open the call sheet</Btn> : <Btn accessibilityRole="link" onPress={() => router.push(`/project/${d.projectId}/calls`)}>Open Call Sheets</Btn>}
          {done && <View style={s.done}><Icon name="done" size={18} color={c.ok} /><T kind="strong" color={c.ok}>You confirmed</T></View>}
        </View><ErrorNote error={a.error} />
      </View>
    </View>
  );
}
function Row({ to, label, children }) {
  const router = useRouter();
  return <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={() => router.push(to)} style={({ hovered, pressed }) => [s.row, (hovered || pressed) && { backgroundColor: c.head }]}>{children}<View style={{ transform: [{ rotate: '180deg' }] }}><Icon name="back" size={16} color={c.faint} /></View></Pressable>;
}
const Need = ({ ask, why, to, icon, late }) => <Row to={to} label={`${ask}, ${why}`}><Icon name={icon} size={22} color={late ? c.bad : c.gold} /><View style={{ flex: 1 }}><T kind="strong">{ask}</T><T kind="small" color={late ? c.bad : undefined}>{why}</T></View></Row>;
function Later({ d }) {
  const [, m, n] = d.date.split('-').map(Number); const line = d.sent ? `${d.yours ? 'You\'re called' : 'Crew call'} at ${clock(d.call)}` : 'The call sheet hasn\'t gone out yet';
  return <Row to={d.opens ? `/call/${d.id}` : `/project/${d.projectId}/calls`} label={`${dayLong(d.date)}, ${d.project}, ${line}`}><View style={s.date}><Text style={s.mon}>{MON[m - 1]}</Text><Text style={s.num}>{n}</Text></View><View style={{ flex: 1 }}><T kind="strong">{d.project}, day {d.day} of {d.total}</T><T kind="small">{line}</T></View></Row>;
}
function Work({ w }) {
  const due = nextDue(w);
  return <Row to={`/work/${w.id}`} label={`${w.project}, ${doing(w)}, ${w.status}`}><View style={{ flex: 1 }}><T kind="strong">{w.project}</T><T kind="small">{doing(w)}{due?.when ? `. ${due.what}: ${due.when}` : ''}</T></View><Tag tone={w.sideTone || w.tone}>{w.side || w.status}</Tag></Row>;
}

/** Who they are to everyone else in the app: what they do, how to reach them and what they bring. */
function You({ me, own, ai }) {
  const router = useRouter(); const p = own?.profile; const line = ai && aiLine(ai);
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Avatar name={p?.name || me.name} size={52} /><View style={{ flex: 1 }}><T kind="h2">{p?.name || me.name}</T><T kind="small" numberOfLines={1}>{me.email}</T></View></View>
      {p && (me.hasProfile ? (
        <View style={{ marginTop: 14 }}>
          <Fact k="Roles" v={p.roles.join(', ')} /><Fact k="Phone" v={p.phone} /><Fact k="Free" v={p.available} />
          <T kind="strong" style={{ marginTop: 16 }}>Your gear</T>{own.gear.length ? own.gear.map((g) => <View key={g.id} style={s.gear}><T>{count(g)}</T><T kind="small">{g.type}</T></View>) : <T kind="small">Nothing added yet.</T>}
          <Btn small accessibilityRole="link" style={{ marginTop: 16 }} onPress={() => router.push('/profile')}>Change your profile</Btn>
        </View>
      ) : <View style={{ marginTop: 14, gap: 12 }}><T>Say what you do and what gear you bring, once. Every studio and project you're on uses it.</T><Btn main accessibilityRole="link" onPress={() => router.push('/profile')}>Fill in your profile</Btn></View>)}
      {line && <View style={s.ai}><T kind="strong">Your AI service</T><T color={line.bad ? c.bad : undefined}>{line.say}</T><Btn small accessibilityRole="link" onPress={() => router.push('/account/ai')}>{line.act}</Btn></View>}
    </View>
  );
}
const s = StyleSheet.create({
  call: { borderLeftWidth: 4, borderLeftColor: c.shoot, backgroundColor: c.head, borderTopRightRadius: 6, borderBottomRightRadius: 6, paddingHorizontal: 20, paddingVertical: 16, gap: 8 },
  big: { fontFamily: f.display, fontSize: 68, lineHeight: 74, letterSpacing: -1.5, color: c.gold }, acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginTop: 10 }, done: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 9, paddingHorizontal: 10, marginHorizontal: -10, borderBottomWidth: 1, borderBottomColor: c.soft, borderRadius: 4 },
  date: { width: 44, height: 44, borderRadius: 4, backgroundColor: c.shoot, alignItems: 'center', justifyContent: 'center' }, mon: { fontFamily: f.mid, fontSize: 11, lineHeight: 13, color: '#fff' }, num: { fontFamily: f.display, fontSize: 20, lineHeight: 22, color: '#fff' },
  ai: { marginTop: 22, paddingTop: 16, borderTopWidth: 1, borderTopColor: c.line, gap: 8 },
  gear: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: c.soft },
});
