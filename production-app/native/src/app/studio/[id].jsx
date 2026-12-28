// The studio dashboard. On a wide screen a project is chosen here and its details, schedule and pages light up around it; on a phone
// a tap opens it.
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { get } from '../../lib/api';
import { useLayout, useLoad } from '../../lib/hooks';
import { useSession } from '../../lib/session';
import { c, f } from '../../theme';
import { Btn, Choice, ErrorNote, Loading, T } from '../../components/ui';
import { NewStudio, RequestAccess } from '../../components/StudioForms';
import { ProjectFacts, Team } from '../../components/Inspector';
import { Icon } from '../../components/icons';
import ListRow from '../../components/ListRow';
import PageBar from '../../components/PageBar';
import Schedule from '../../components/Schedule';
import Workspace from '../../components/Workspace';

const PHASES = ['Development', 'Pre-production', 'Production', 'Post', 'Delivery'];
const TINT = { Development: '#6d5a2c', 'Pre-production': c.prep, Production: c.shoot, Post: c.post, Delivery: c.delivery };
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

export default function Studio() {
  const { id } = useLocalSearchParams(); const router = useRouter(); const { me } = useSession(); const { layout, width } = useLayout();
  const list = useLoad(() => get('/api/studios'), []); const st = useLoad(() => get(`/api/studios/${id}`), [id]);
  const first = useRef(true); const { reload } = st; useFocusEffect(useCallback(() => { if (first.current) first.current = false; else reload(); }, [reload]));   // back from setting up a project
  const [chosen, choose] = useState(null); const [tab, setTab] = useState('project');
  const projects = st.data?.projects ?? []; const pick = projects.find((p) => p.id === chosen) ?? projects[0];
  const chooses = layout === 'desk' || layout === 'two-pane';
  const p = useLoad(async () => (pick && chooses ? get(`/api/projects/${pick.id}`) : null), [pick?.id, chooses]);
  if (st.error && !st.data) return <Workspace title="Studio" back={{ to: '/', label: 'Back' }}><View style={{ padding: 24, gap: 12 }}><ErrorNote error={st.error} /><Btn onPress={st.reload}>Try again</Btn></View></Workspace>;
  if (!st.data) return <Workspace title="Studio"><Loading /></Workspace>;

  const { studio, role, asAdmin, apps } = st.data; const canEdit = asAdmin || ['owner', 'producer', 'editor'].includes(role);
  const full = p.data?.project?.id === pick?.id ? p.data.project : null; const said = asAdmin ? 'Super Admin' : role;
  const many = `${NUMBERS[projects.length] ?? projects.length} project${projects.length === 1 ? '' : 's'}`;
  const doors = [
    me.hasProfile === false && st.data?.team.some((t) => t.user_id === me.id) && { icon: 'card', to: '/profile', title: 'Fill in your profile', line: 'Your roles and gear, once, for every studio you\'re on' },
    !chooses && apps?.story_dept && { icon: 'ideas', to: `/studio/${id}/story`, title: 'Story Department', line: 'Napkin ideas and scripts, before they\'re projects' },
    !chooses && apps?.studio_list && { icon: 'team', to: `/studio/${id}/list`, title: 'What You Got', line: 'Your people, places and gear, for every project' },
    !chooses && apps?.archive && { icon: 'delivery', to: `/studio/${id}/history`, title: 'History', line: 'The films you finished and kept' },
    !chooses && apps?.log && { icon: 'activity', to: `/studio/${id}/log`, title: 'Activity log', line: 'Who did what in this studio, and when' },
  ].filter(Boolean);
  const cols = width >= 1500 ? 3 : layout === 'compact' && width < 440 ? 1 : 2;

  const left = {
    label: 'Studios',
    body: (
      <View>
        {(list.data?.studios ?? [{ id, name: studio.name }]).map((x) => <ListRow key={x.id} to={`/studio/${x.id}`} on={x.id === id} replace>{x.name}{x.role === 'admin' ? ` (${x.owner_name})` : ''}</ListRow>)}
        {(apps?.story_dept || apps?.studio_list || apps?.archive || apps?.log) && <View style={s.group}><T kind="strong">In this studio</T>
          {apps.story_dept && <Btn small accessibilityRole="link" onPress={() => router.push(`/studio/${id}/story`)}>Story Department</Btn>}
          {apps.studio_list && <Btn small accessibilityRole="link" onPress={() => router.push(`/studio/${id}/list`)}>What You Got</Btn>}
          {apps.archive && <Btn small accessibilityRole="link" onPress={() => router.push(`/studio/${id}/history`)}>History</Btn>}
          {apps.log && <Btn small accessibilityRole="link" onPress={() => router.push(`/studio/${id}/log`)}>Activity log</Btn>}</View>}
        <View style={s.group}><T kind="strong">{me.inviteOnly && !me.canCreateStudios ? 'A studio of your own' : 'New studio'}</T>{me.inviteOnly && !me.canCreateStudios ? <RequestAccess /> : <NewStudio onMade={(n) => { list.reload(); router.replace(`/studio/${n}`); }} />}</View>
      </View>
    ),
  };
  const team = <Team studioId={id} data={st.data} onChanged={() => { st.reload(); list.reload(); }} />;
  const right = chooses
    ? { label: 'Inspector', body: <View style={{ gap: 16 }}><Choice label="Show" value={tab} onChange={setTab} options={[['project', 'Project'], ['team', 'Team']]} />{tab === 'team' ? team : <ProjectFacts project={full ?? pick} people={pick?.people} role={said} openable />}</View> }
    : { label: 'Team', icon: 'team', body: team };

  return (
    <Workspace title={studio.name} under={`Owner: ${studio.ownerName}`} back={me.homeOn ? { to: '/', label: 'Back to your dashboard' } : undefined} left={left} right={right}
      schedule={chooses && pick ? <Schedule project={full ?? pick} narrow={layout !== 'desk'} /> : null}
      bar={chooses && pick ? (x) => <PageBar to={(at) => `/project/${pick.id}/${at}`} {...x} /> : null}>
      <ScrollView contentContainerStyle={{ padding: layout === 'compact' ? 16 : 24, gap: 18 }}>
        {asAdmin && <T kind="small">You're viewing this studio as Super Admin. What you change here is logged{apps?.log ? ', and the studio\'s owner can read it' : ''}.</T>}
        <View style={s.head}><T kind="title" accessibilityRole="header" style={{ flexShrink: 1 }}>{many}</T>{canEdit && <Btn small main={!chooses} accessibilityRole="link" onPress={() => router.push(`/studio/${id}/new`)}>Set up a new project</Btn>}</View>
        {doors.length > 0 && <View style={width >= 600 ? s.doors : { gap: 12 }}>{doors.map((d) => <Door key={d.to} {...d} grow={width >= 600} />)}</View>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -7 }}>
          {projects.map((x) => <View key={x.id} style={{ width: `${100 / cols}%`, padding: 7 }}><Card p={x} narrow={cols === 2 && width < 700} on={chooses && x.id === pick?.id} press={() => (chooses && x.id !== pick?.id ? (choose(x.id), setTab('project')) : router.push(`/project/${x.id}`))} hint={chooses && x.id !== pick?.id ? 'Shows its details' : 'Opens the project'} /></View>)}
        </View>
      </ScrollView>
    </Workspace>
  );
}

function Door({ icon, to, title, line, grow }) {
  const router = useRouter();
  return <Pressable accessibilityRole="link" onPress={() => router.push(to)} style={({ hovered }) => [s.door, grow && { flexGrow: 1, flexBasis: 260 }, hovered && { borderColor: c.faint }]}><Icon name={icon} size={26} color={c.gold} /><View style={{ flex: 1 }}><T kind="strong">{title}</T><T kind="small">{line}</T></View></Pressable>;
}

/** A title card for the film, tinted by the phase it's in, with how far along it is underneath. */
function Card({ p, on, press, hint, narrow }) {
  const at = PHASES.indexOf(p.status);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${p.title}, ${p.type}, ${p.status}`} accessibilityHint={hint} accessibilityState={{ selected: on }} onPress={press} style={({ hovered }) => [s.card, { borderColor: on ? c.gold : hovered ? c.faint : c.line }]}>
      <View style={[s.plate, { backgroundColor: TINT[p.status] ?? c.raised }]}><Text numberOfLines={2} style={s.film}>{p.title}</Text></View>
      <View style={{ flexDirection: 'row', gap: 2 }}>{PHASES.map((x, i) => <View key={x} style={{ flex: 1, height: 4, backgroundColor: i <= at ? c.gold : c.line }} />)}</View>
      <View style={[s.foot, narrow && { flexDirection: 'column', gap: 0 }]}><T kind="small" numberOfLines={1} color={c.fg} style={{ flexShrink: 1 }}>{p.type}, {p.status.toLowerCase()}</T><T kind="small" numberOfLines={1}>{p.people ? `${p.people} ${p.people === 1 ? 'person' : 'people'}` : 'No one yet'}</T></View>
    </Pressable>
  );
}
const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  group: { marginTop: 22, gap: 8, alignItems: 'flex-start' },
  doors: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  door: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: c.line, borderRadius: 6, backgroundColor: c.head },
  card: { borderWidth: 2, borderRadius: 6, overflow: 'hidden', backgroundColor: c.head },
  plate: { aspectRatio: 2.1, justifyContent: 'flex-end', padding: 14 },
  film: { fontFamily: f.display, fontSize: 28, lineHeight: 30, color: '#fff' },
  foot: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
});
