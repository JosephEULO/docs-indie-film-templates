// Logline, premise and beats for an idea that isn't a project yet: what they wrote first stays on the left while they work it out.
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { onPlan } from '../../../../lib/guide';
import { useLayout } from '../../../../lib/hooks';
import { nameOf } from '../../../../lib/story';
import { studioBar } from '../../../../lib/youGot';
import Guide, { useGuide } from '../../../../components/Guide';
import { ToProject } from '../../../../components/Idea';
import Plan, { usePlan } from '../../../../components/Plan';
import { Btn, T } from '../../../../components/ui';
import PageBar from '../../../../components/PageBar';
import Workspace from '../../../../components/Workspace';

export default function PlanScreen() { const { id, item } = useLocalSearchParams(); return <Open key={item} id={id} itemId={item} />; }

function Open({ id, itemId }) {
  const p = usePlan(itemId); const router = useRouter(); const { layout } = useLayout(); const { all } = p; const item = all?.item; const beside = layout === 'desk' || layout === 'two-pane';
  const g = useGuide(itemId, { place: 'plan', settle: p.d.save, keep: (x) => { const f = p.now && onPlan(p.now, x); if (!f) return false; if (Object.keys(f).length) p.d.change(f); return true; } });
  const idea = () => router.navigate(`/studio/${id}/story/${itemId}`); const helps = all?.guide.on && all.canEdit; const script = item?.kind === 'script';
  return (
    <Workspace title={item ? nameOf(item) : 'Story Department'} under={all?.studio.name} back={{ to: `/studio/${id}/story/${itemId}`, label: script ? 'Back to the script' : 'Back to the idea' }}
      left={item && beside ? { label: script ? 'Your script' : 'Your idea', icon: 'ideas', body: <View style={{ gap: 12 }}>{item.body.trim() ? <T style={{ fontSize: 15, lineHeight: 23 }}>{item.body.trim()}</T> : <T kind="small">{script ? `${item.filename}, ${item.sceneCount} scenes` : 'Nothing written on this one yet.'}</T>}<Btn small onPress={idea}>Open the {script ? 'script' : 'idea'}</Btn></View> } : null}
      right={helps ? { label: 'Your guide', icon: 'guide', short: 'Guide', fill: true, wide: true, body: <Guide item={item} guide={all.guide} g={g} /> } : null}
      bar={all?.pagesOn ? (x) => <PageBar current="story" to={studioBar(id, { story: true, list: all.listOn })} {...x} /> : null}>
      <Plan p={p} quote={!beside} onIdea={idea} onBoard={all?.boardOn ? () => router.push(`/studio/${id}/board/${itemId}`) : null}
        end={!all ? null : all.project ? <><T>This is a project now.</T><Btn onPress={() => router.push(`/project/${all.project.id}/plan`)}>Open {all.project.title || 'the project'}</Btn></> : all.canEdit ? <ToProject item={item} idea={{ title: item.title, flush: p.d.save }} /> : null} />
    </Workspace>
  );
}
