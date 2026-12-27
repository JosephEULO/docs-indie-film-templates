// One idea or imported script, with the other ones a tap away on the left and the guide beside it.
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { get, patch } from '../../../../lib/api';
import { useAction, useLayout, useLoad } from '../../../../lib/hooks';
import { onNapkin } from '../../../../lib/guide';
import { blankOf, nameOf } from '../../../../lib/story';
import { studioBar } from '../../../../lib/youGot';
import Flag from '../../../../components/Flag';
import Guide, { useGuide } from '../../../../components/Guide';
import { Napkin, Scenes, ToProject, useIdea } from '../../../../components/Idea';
import { Btn, ErrorNote, Loading, T } from '../../../../components/ui';
import ListRow from '../../../../components/ListRow';
import PageBar from '../../../../components/PageBar';
import Workspace from '../../../../components/Workspace';

export default function IdeaScreen() {
  const { id, item } = useLocalSearchParams(); const r = useLoad(() => get(`/api/story/${item}`), [item]); const all = useLoad(() => get(`/api/studios/${id}/story`), [id, item]);
  if (r.data?.item.id !== item) return <Workspace title="Story Department" back={{ to: `/studio/${id}/story`, label: 'Back to the Story Department' }}>{r.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />}</Workspace>;
  return <Open key={item} id={id} data={r.data} all={all.data} />;
}

function Open({ id, data, all }) {
  const { item, studio, canEdit, guide, pagesOn, planOn, visionOn } = data; const router = useRouter(); const { layout } = useLayout(); const a = useAction();
  const idea = useIdea(item); const g = useGuide(item.id, { keep: (x) => idea.keep(onNapkin(x)), settle: idea.flush }); const script = item.kind === 'script'; const folder = script ? 'scripts' : 'napkins';
  const home = `/studio/${id}/story?folder=${folder}`; const others = (all?.[folder] ?? []).filter((i) => i.id === item.id || i !== blankOf(all[folder]));
  const putAway = () => a.run(async () => { await idea.flush(); await patch(`/api/story/${item.id}`, { away: true }); router.replace(home); });
  const helps = guide?.on && canEdit;
  return (
    <Workspace title={nameOf({ ...item, title: idea.title, body: idea.body })} under={studio.name} beside={helps ? 'right' : 'left'} back={{ to: home, label: 'Back to the Story Department' }}
      left={{ label: script ? 'Imported scripts' : 'Napkin Ideas', icon: 'ideas', body: <View>{others.map((i) => <ListRow key={i.id} replace to={`/studio/${id}/story/${i.id}`} on={i.id === item.id}>{i.id === item.id ? nameOf({ ...i, title: idea.title, body: idea.body }) : nameOf(i)}</ListRow>)}</View> }}
      right={helps ? { label: 'Your guide', icon: 'guide', short: 'Guide', fill: true, wide: true, body: <Guide item={item} guide={guide} g={g} /> } : null}
      bar={pagesOn ? (x) => <PageBar current="story" to={studioBar(id, { story: true, list: data.listOn })} {...x} /> : null}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: layout === 'compact' ? 14 : 24, paddingBottom: 40, gap: 16, width: '100%', maxWidth: 860, alignSelf: 'center' }}>
        <Napkin item={item} idea={idea} canEdit={canEdit} />
        {planOn && <View style={{ gap: 8 }}><T>{script ? 'Give this script a logline, a premise and its beats, so there is something to check it against.' : 'When you\'re ready, find the logline, the premise and the beats.'}</T><Btn onPress={() => a.run(async () => { await idea.flush(); router.push(`/studio/${id}/plan/${item.id}`); })}>Logline, premise and beats</Btn></View>}
        {visionOn && <View style={{ gap: 8 }}><T>Already see it? Start the vision book: how it should feel, its colors, and pictures that look like it.</T><Btn onPress={() => a.run(async () => { await idea.flush(); router.push(`/studio/${id}/vision/${item.id}`); })}>Director's vision book</Btn></View>}
        {item.project ? <View style={{ gap: 8 }}><T>This is a project now.</T><Btn onPress={() => router.push(`/project/${item.project.id}/idea`)}>Open {item.project.title || 'the project'}</Btn></View> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{canEdit && !item.project && <ToProject item={item} idea={idea} />}{canEdit && !item.away && <Btn quiet disabled={a.busy} onPress={putAway}>Put away</Btn>}<Flag style={{ alignSelf: 'center' }} kind="story" id={item.id} what={script ? 'this script' : 'this idea'} /></View>
        <ErrorNote error={a.error} />
        {script && <Scenes item={item} />}
      </ScrollView>
    </Workspace>
  );
}
