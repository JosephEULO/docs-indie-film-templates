// A project: the frame, its data and the pages stay put while the work in the middle changes.
import { useRef } from 'react';
import { ScrollView, View } from 'react-native';
import { Slot, useGlobalSearchParams, useLocalSearchParams } from 'expo-router';
import { OFF_PAGE, PAGES, placeFor, roomsOf } from '../../../../../web/src/lib/pages.js';
import { get } from '../../../lib/api';
import { useLayout, useLoad } from '../../../lib/hooks';
import { ProjectCtx } from '../../../lib/project';
import { labelOf, openScreens } from '../../../lib/screens';
import { Btn, ErrorNote, Loading, T } from '../../../components/ui';
import { ProjectFacts } from '../../../components/Inspector';
import ListRow from '../../../components/ListRow';
import PageBar from '../../../components/PageBar';
import Schedule from '../../../components/Schedule';
import Workspace from '../../../components/Workspace';

export default function ProjectFrame() {
  const { id } = useLocalSearchParams(); const { at = '' } = useGlobalSearchParams(); const { layout } = useLayout(); const last = useRef('');
  const p = useLoad(() => get(`/api/projects/${id}`), [id]);
  if (!p.data) return <Workspace title="Project" back={{ to: '/', label: 'Back to your studio' }}>{p.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={p.error} /><Btn onPress={p.reload}>Try again</Btn></View> : <Loading />}</Workspace>;

  const { project, studio, role, asAdmin, modules } = p.data; const isProducer = asAdmin || ['owner', 'producer'].includes(role);
  const open = openScreens(modules, isProducer); const paged = Boolean(modules.find((m) => m.id === 'pages')?.on);
  const place = placeFor({ tab: at, last: last.current, open, status: project.status }); if (place.page) last.current = place.page;
  const page = PAGES.find((x) => x.id === place.page); const onPage = !OFF_PAGE.includes(at) && !open.includes(at);
  // With the pages switched off, every screen that is on is listed together, as it was before there were pages.
  const rooms = paged ? (page ? roomsOf(page.id, open) : []) : open.filter((r) => !OFF_PAGE.includes(r));
  const to = (x) => `/project/${id}/${x}`; const beside = layout === 'desk' || layout === 'two-pane';
  const off = open.filter((r) => OFF_PAGE.includes(r));

  const left = beside ? {
    label: paged && page ? page.label : 'Screens',
    body: (
      <View>
        {paged && page && <ListRow to={to(page.id)} on={onPage}>Overview</ListRow>}
        {rooms.map((r) => <ListRow key={r} to={to(r)} on={r === at}>{labelOf(r)}</ListRow>)}
        <View style={{ marginTop: 20 }}><T kind="small" style={{ marginBottom: 4 }}>Whole project</T>{off.map((r) => <ListRow key={r} to={to(r)} on={r === at}>{labelOf(r)}</ListRow>)}</View>
      </View>
    ),
  } : null;
  return (
    <ProjectCtx.Provider value={{ ...p.data, page, rooms, isProducer, to, reload: p.reload }}>
      <Workspace title={project.title} under={studio.name} back={{ to: `/studio/${studio.id}`, label: `Back to ${studio.name}` }} left={left}
        right={{ label: 'Inspector', body: <ProjectFacts project={project} role={asAdmin ? 'Super Admin' : role} /> }}
        schedule={<Schedule project={project} narrow={layout !== 'desk'} />}
        bar={paged ? (x) => <PageBar projectId={id} current={place.page} extra={[{ to: `/studio/${studio.id}`, icon: 'home', label: studio.name }, { to: to('modules'), icon: 'switches', label: 'Modules', on: at === 'modules' }]} {...x} /> : null}>
        {!beside && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 14, paddingHorizontal: 16, paddingTop: 6 }}>
            {paged && page && <ListRow to={to(page.id)} on={onPage}>{page.label}</ListRow>}
            {[...rooms, ...off].map((r) => <ListRow key={r} to={to(r)} on={r === at}>{labelOf(r)}</ListRow>)}
          </ScrollView>
        )}
        <View style={{ flex: 1 }}><Slot /></View>
      </Workspace>
    </ProjectCtx.Provider>
  );
}
