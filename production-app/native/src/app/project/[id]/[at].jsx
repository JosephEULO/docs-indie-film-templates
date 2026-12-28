// What sits in the middle of a project: a page's overview, the switches, or one of its screens.
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Link, useLocalSearchParams } from 'expo-router';
import { put } from '../../../lib/api';
import { useAction, useLayout } from '../../../lib/hooks';
import { useProject } from '../../../lib/project';
import { ABOUT, labelOf, SCREENS } from '../../../lib/screens';
import { c } from '../../../theme';
import { ProjectBoard } from '../../../components/Board';
import Archive from '../../../components/Archive';
import Binder from '../../../components/Binder';
import Budget from '../../../components/Budget';
import Budgets from '../../../components/Budgets';
import Business, { ScriptDone } from '../../../components/Business';
import Calls from '../../../components/Calls';
import Cast from '../../../components/Cast';
import Casting from '../../../components/Casting';
import Cot from '../../../components/Cot';
import Dates from '../../../components/Dates';
import Union from '../../../components/Union';
import Editor from '../../../components/Editor';
import Expenses from '../../../components/Expenses';
import Info from '../../../components/Info';
import Pay from '../../../components/Pay';
import FloorPlan from '../../../components/FloorPlan';
import { ProjectPlan } from '../../../components/Plan';
import ProjectIdea from '../../../components/ProjectIdea';
import Ready from '../../../components/Ready';
import Footage from '../../../components/Footage';
import FilmPage from '../../../components/FilmPage';
import Distribution from '../../../components/Distribution';
import Obligations from '../../../components/Obligations';
import SendOut from '../../../components/SendOut';
import Festivals from '../../../components/Festivals';
import Listings from '../../../components/Listings';
import Marketing from '../../../components/Marketing';
import Post from '../../../components/Post';
import Registry from '../../../components/Registry';
import Script from '../../../components/Script';
import Settings from '../../../components/Settings';
import Shots from '../../../components/Shots';
import Slate from '../../../components/Slate';
import Storyboards from '../../../components/Storyboards';
import Stripboard from '../../../components/Stripboard';
import { ProjectVision } from '../../../components/Vision';
import { ErrorNote, OnTheWeb, T, Toggle } from '../../../components/ui';

const HERE = { idea: ProjectIdea, business: Business, cast: Cast, union: Union, calls: Calls, registry: Registry, cot: Cot, script: Script, shots: Shots, slate: Slate, pay: Pay, expenses: Expenses, budget: Budget, budgets: Budgets, dates: Dates, binder: Binder, settings: Settings };

export default function Center() {
  const { at = '' } = useLocalSearchParams(); const x = useProject(); const { layout } = useLayout();
  const isScreen = SCREENS.some((s) => s.id === at) || at === 'settings'; const Here = HERE[at];
  if (at === 'editor') return <Editor key={x.project.id} x={x} />;   // it scrolls by itself, a line at a time
  if (at === 'board') return <ProjectBoard key={x.project.id} x={x} />;   // the board and the timeline scroll by themselves
  if (at === 'schedule') return <Stripboard key={x.project.id} x={x} />;   // it scrolls by itself, so a strip can be dragged past the edge
  if (at === 'floors') return <FloorPlan key={x.project.id} x={x} />;
  if (at === 'boards') return <Storyboards key={x.project.id} x={x} />;
  if (at === 'vision') return <ProjectVision key={x.project.id} x={x} />;
  if (at === 'casting') return <Casting key={x.project.id} x={x} />;   // its tabs stay put while the lists scroll
  if (at === 'info') return <Info key={x.project.id} x={x} />;
  if (at === 'ready') return <Ready key={x.project.id} x={x} />;
  if (at === 'footage') return <Footage key={x.project.id} x={x} />;
  if (['cuts', 'effects', 'color', 'sound'].includes(at)) return <Post key={`${x.project.id}${at}`} x={x} room={at} />;
  if (at === 'marketing') return <Marketing key={x.project.id} x={x} />;
  if (at === 'film_page') return <FilmPage key={x.project.id} x={x} />;   // the page itself scrolls
  if (at === 'festivals') return <Festivals key={x.project.id} x={x} />;
  if (at === 'distribution') return <Distribution key={x.project.id} x={x} />;
  if (at === 'money') return <Obligations key={x.project.id} x={x} />;
  if (at === 'send_out') return <SendOut key={x.project.id} x={x} />;
  if (at === 'archive') return <Archive key={x.project.id} x={x} />;
  if (at === 'listings') return <Listings key={x.project.id} x={x} />;
  if (at === 'plan') return <ProjectPlan key={x.project.id} x={x} />;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: layout === 'compact' ? 16 : 24, paddingBottom: 40, gap: 14 }}>
      {at === 'modules' ? <Modules x={x} /> : Here ? <Here key={x.project.id} x={x} /> : isScreen ? <NotHere id={at} x={x} /> : <Overview x={x} />}
    </ScrollView>
  );
}

function Overview({ x }) {
  const { width, layout } = useLayout(); const inner = width - (layout === 'desk' ? 570 : layout === 'two-pane' ? 216 : 0); const cols = inner >= 560 ? 2 : 1;
  const { page, rooms, to } = x;
  return (
    <>
      <T kind="title" accessibilityRole="header">{page?.label ?? x.project.title}</T>
      {rooms.length === 0 && <T>Nothing is switched on here yet.</T>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -5 }}>
        {rooms.map((r) => (
          <View key={r} style={{ width: `${100 / cols}%`, padding: 5 }}>
            <Link href={to(r)} asChild><Pressable style={StyleSheet.flatten([s.tile, cols === 2 && { minHeight: 92 }])}><T kind="h2">{labelOf(r)}</T><T kind="small">{ABOUT[r]}</T></Pressable></Link>
          </View>
        ))}
      </View>
      {page?.id === 'story' && <ScriptDone key={x.project.id} x={x} />}
      {page?.next ? <T kind="small" style={{ maxWidth: 560 }}>{page.next}</T> : null}
    </>
  );
}

function NotHere({ id, x }) {
  return (
    <View style={{ gap: 12, maxWidth: 520 }}>
      <T kind="title" accessibilityRole="header">{labelOf(id)}</T>
      {ABOUT[id] && <T>{ABOUT[id]}</T>}
      <T kind="small">This screen works in the web version today and hasn't moved into this app yet.</T>
      <OnTheWeb main to={`/project/${x.project.id}/${id}`}>Open on the web</OnTheWeb>
    </View>
  );
}

const GROUPS = [['mvp', 'The core'], ['phase2', 'More for this project'], ['service', 'Services'], ['later', 'Later']];
function Modules({ x }) {
  const a = useAction();
  return (
    <View style={{ maxWidth: 720, gap: 6 }}>
      <T kind="title" accessibilityRole="header">Modules</T>
      <T>Every feature has a switch. One a Super Admin hasn't turned on for the app stays off here.</T>
      <ErrorNote error={a.error} />
      {GROUPS.map(([g, l]) => {
        const list = x.modules.filter((m) => m.phase === g); if (!list.length) return null;
        return (
          <View key={g} style={{ marginTop: 16 }}>
            <T kind="h2" style={{ marginBottom: 4 }}>{l}</T>
            {list.map((m) => (
              <View key={m.id} style={s.sw}><View style={{ flex: 1 }}><T kind="strong">{m.label}</T><T kind="small">{m.appOn ? (m.on ? 'On for this project' : 'Off for this project') : 'Off for the whole app'}</T></View>
                <Toggle label={m.label} on={m.on} disabled={!x.isProducer || !m.appOn || a.busy} onChange={(v) => a.run(async () => { await put(`/api/projects/${x.project.id}/modules`, { module: m.id, enabled: v }); await x.reload(); })} /></View>
            ))}
          </View>
        );
      })}
    </View>
  );
}
const s = StyleSheet.create({
  tile: { flex: 1, backgroundColor: c.head, borderWidth: 1, borderColor: c.line, borderRadius: 6, padding: 16, gap: 4 },
  sw: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.soft },
});
