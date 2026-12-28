// A project: the frame, its data and the pages stay put while the work in the middle changes.
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Slot, useGlobalSearchParams, useLocalSearchParams, useRouter } from 'expo-router';
import { OFF_PAGE, PAGES, placeFor, roomsOf } from '../../../../../web/src/lib/pages.js';
import { get } from '../../../lib/api';
import { useKeyboardUp, useLayout, useLoad } from '../../../lib/hooks';
import { ProjectCtx } from '../../../lib/project';
import { labelOf, openScreens } from '../../../lib/screens';
import { Btn, ErrorNote, Loading, T } from '../../../components/ui';
import BoardCard, { boardTitle } from '../../../components/BoardCard';
import BudgetCard, { budgetTitle } from '../../../components/BudgetCard';
import BudgetsCard, { budgetsTitle } from '../../../components/BudgetsCard';
import CastCard from '../../../components/CastCard';
import CastingCard, { castingTitle } from '../../../components/CastingCard';
import CotCard, { cotTitle } from '../../../components/CotCard';
import DateCard, { dateTitle } from '../../../components/DateCard';
import DayPanel from '../../../components/DayPanel';
import EditorCard from '../../../components/EditorCard';
import ExpenseCard, { expenseTitle } from '../../../components/ExpenseCard';
import FloorCard, { floorTitle } from '../../../components/FloorCard';
import FrameCard, { frameTitle } from '../../../components/FrameCard';
import InfoCard, { infoTitle } from '../../../components/InfoCard';
import PayCard from '../../../components/PayCard';
import ReadyCard, { readyTitle } from '../../../components/ReadyCard';
import FootageCard, { footageTitle } from '../../../components/FootageCard';
import FilmPageCard, { filmPageTitle } from '../../../components/FilmPageCard';
import ObligationsCard, { obligationsTitle } from '../../../components/ObligationsCard';
import DistributionCard, { distributionTitle } from '../../../components/DistributionCard';
import SendOutCard, { sendOutTitle } from '../../../components/SendOutCard';
import FestivalsCard, { festivalsTitle } from '../../../components/FestivalsCard';
import ListingsCard, { listingsTitle } from '../../../components/ListingsCard';
import MarketingCard, { marketingTitle } from '../../../components/MarketingCard';
import PostCard, { postTitle } from '../../../components/PostCard';
import SceneCard from '../../../components/SceneCard';
import ShootCard, { shootTitle } from '../../../components/ShootCard';
import ShotCard, { shotTitle } from '../../../components/ShotCard';
import VisionCard, { visionTitle } from '../../../components/VisionCard';
import { ProjectFacts } from '../../../components/Inspector';
import ListRow, { Strip } from '../../../components/ListRow';
import PageBar from '../../../components/PageBar';
import Schedule from '../../../components/Schedule';
import Workspace from '../../../components/Workspace';

// The screens that open something in the side panel, and what the panel is called then.
const PANELS = {
  board: { Card: BoardCard, title: boardTitle },
  budget: { Card: BudgetCard, title: budgetTitle },
  budgets: { Card: BudgetsCard, title: budgetsTitle },
  cast: { Card: CastCard, title: (o) => (o.id ? 'Card' : 'Add a person') },
  casting: { Card: CastingCard, title: castingTitle },
  calls: { Card: DayPanel, title: (o) => o.name },
  cot: { Card: CotCard, title: cotTitle },
  dates: { Card: DateCard, title: dateTitle },
  editor: { Card: EditorCard, title: () => 'Script tools' },
  expenses: { Card: ExpenseCard, title: expenseTitle },
  floors: { Card: FloorCard, title: floorTitle },
  boards: { Card: FrameCard, title: frameTitle },
  info: { Card: InfoCard, title: infoTitle },
  pay: { Card: PayCard, title: (o) => (o.kind === 'rate' ? 'Rate' : 'Timecard') },
  ready: { Card: ReadyCard, title: readyTitle },
  footage: { Card: FootageCard, title: footageTitle },
  cuts: { Card: PostCard, title: postTitle }, effects: { Card: PostCard, title: postTitle }, color: { Card: PostCard, title: postTitle }, sound: { Card: PostCard, title: postTitle },
  marketing: { Card: MarketingCard, title: marketingTitle }, film_page: { Card: FilmPageCard, title: filmPageTitle }, listings: { Card: ListingsCard, title: listingsTitle }, festivals: { Card: FestivalsCard, title: festivalsTitle }, distribution: { Card: DistributionCard, title: distributionTitle }, send_out: { Card: SendOutCard, title: sendOutTitle }, money: { Card: ObligationsCard, title: obligationsTitle },
  script: { Card: SceneCard, title: (o) => `Scene ${o.number}` },
  schedule: { Card: ShootCard, title: shootTitle },
  shots: { Card: ShotCard, title: shotTitle },
  vision: { Card: VisionCard, title: visionTitle },
};
// Here the screen and its panel read the same answer. Pay is three answers in one, and a part someone may not see comes back empty.
const may = (path) => get(path).catch((e) => { if (e.status === 403) return null; throw e; });
const SHARED = {
  ...Object.fromEntries(['shots', 'cot', 'expenses', 'budget', 'dates', 'binder'].map((k) => [k, (p) => get(`${p}/${k}`)])),
  // What the AI found and nobody has answered comes with the script, when that part is on.
  script: async (p, on) => { const [script, found] = await Promise.all([get(`${p}/script`), on('ai_breakdown') ? get(`${p}/breakdown`).catch(() => null) : null]); return { ...script, found }; },
  pay: async (p) => { const [time, rates, rules] = await Promise.all(['timecards', 'rates', 'pay-rules'].map((k) => may(`${p}/${k}`))); return { time, rates, rules: rules?.rules ?? null }; },
};

export default function ProjectFrame() {
  const { id } = useLocalSearchParams(); const { at = '' } = useGlobalSearchParams(); const { layout } = useLayout(); const router = useRouter(); const last = useRef(''); const typing = useKeyboardUp();
  // What's open in the panel (someone's card, a scene, a shot), words typed there and not saved yet, and a count that reloads the list.
  const [open1, show] = useState(null); const kept = useRef({}); const [tick, setTick] = useState(0); useEffect(() => { show((o) => (o?.at === at ? o : null)); }, [at]);
  const p = useLoad(() => get(`/api/projects/${id}`), [id]);
  const on = (m) => Boolean(p.data?.modules.some((y) => y.id === m && y.on)); const ai = on('ai_breakdown');
  const w = useLoad(async () => (SHARED[at] ? { at, ...(await SHARED[at](`/api/projects/${id}`, on)) } : null), [id, at, tick, ai]);
  if (!p.data) return <Workspace title="Project" back={{ to: '/', label: 'Back to your studio' }}>{p.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={p.error} /><Btn onPress={p.reload}>Try again</Btn></View> : <Loading />}</Workspace>;

  const { project, studio, role, asAdmin, modules } = p.data; const isProducer = asAdmin || ['owner', 'producer'].includes(role); const canEdit = isProducer || role === 'editor';
  const open = openScreens(modules, isProducer, canEdit); const paged = Boolean(modules.find((m) => m.id === 'pages')?.on);
  const place = placeFor({ tab: at, last: last.current, open, status: project.status }); if (place.page) last.current = place.page;
  const page = PAGES.find((x) => x.id === place.page); const onPage = !OFF_PAGE.includes(at) && !open.includes(at);
  // With the pages switched off, every screen that is on is listed together, as it was before there were pages.
  const rooms = paged ? (page ? roomsOf(page.id, open) : []) : open.filter((r) => !OFF_PAGE.includes(r));
  const to = (x) => `/project/${id}/${x}`; const desk = layout === 'desk'; const panel = PANELS[at]; const card = panel && open1?.at === at ? open1 : null; const beside = desk || (layout === 'two-pane' && !card);   // an open card takes the side panel's room on a two-pane screen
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
  const x = { ...p.data, page, rooms, isProducer, canEdit, to, reload: p.reload, kept: kept.current, tick, changed: () => setTick((n) => n + 1), card: { open: card, show: (o) => show(o && { ...o, at }) }, has: (r) => open.includes(r), go: (r, o) => { show(o && { ...o, at: r }); router.navigate(to(r)); }, work: { data: w.data?.at === at ? w.data : null, loading: w.loading, error: w.error, reload: w.reload } };
  const facts = { label: 'Inspector', body: <ProjectFacts project={project} role={asAdmin ? 'Super Admin' : role} /> };
  return (
    <ProjectCtx.Provider value={x}>
      <Workspace title={project.title} under={studio.name} back={{ to: `/studio/${studio.id}`, label: `Back to ${studio.name}` }} left={left} beside={card ? 'right' : 'left'}
        right={card ? { label: panel.title(card), icon: 'card', wide: true, now: card, onClose: () => { if (!desk) show(null); }, body: <panel.Card key={[card.id, card.setup].join()} x={x} open={card} /> } : facts}
        putAway={at === 'board' || (at === 'editor' && modules.some((m) => m.id === 'beat_script' && m.on))} schedule={<Schedule project={project} narrow={layout !== 'desk'} />}
        bar={paged ? (x) => <PageBar to={to} current={place.page} extra={[...(open.includes('dates') ? [{ to: to('dates'), icon: 'schedule', label: 'Dates board', on: at === 'dates' }] : []), { to: `/studio/${studio.id}`, icon: 'home', label: studio.name }, { to: to('modules'), icon: 'switches', label: 'Modules', on: at === 'modules' }]} {...x} /> : null}>
        {!beside && !typing && (
          <Strip>
            {paged && page && <ListRow to={to(page.id)} on={onPage}>{page.label}</ListRow>}
            {[...rooms, ...off].map((r) => <ListRow key={r} to={to(r)} on={r === at}>{labelOf(r)}</ListRow>)}
          </Strip>
        )}
        <View style={{ flex: 1 }}><Slot /></View>
      </Workspace>
    </ProjectCtx.Provider>
  );
}
