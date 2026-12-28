// A studio's history: the films it has finished and kept, by year.
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { get } from '../../../lib/api';
import { useLayout, useLoad } from '../../../lib/hooks';
import { Shelf } from '../../../components/ArchiveShelf';
import { Btn, ErrorNote, Loading, T } from '../../../components/ui';
import Workspace from '../../../components/Workspace';

export default function History() {
  const { id } = useLocalSearchParams(); const { layout } = useLayout(); const r = useLoad(() => get(`/api/studios/${id}/archive`), [id]); const back = { to: `/studio/${id}`, label: 'Back to the studio' };
  if (!r.data) return <Workspace title="History" back={back}>{r.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />}</Workspace>;
  const { studio, copies } = r.data;
  return (
    <Workspace title="History" under={studio.name} back={back}>
      <ScrollView contentContainerStyle={{ padding: layout === 'compact' ? 16 : 24, paddingBottom: 48, gap: 20, width: '100%', maxWidth: 900 }}>
        <View style={{ gap: 4 }}><T kind="title" accessibilityRole="header">History</T><T style={{ maxWidth: 620 }}>{copies.length ? 'The films this studio finished and kept.' : 'No films kept yet. When a film is finished, a producer keeps it from the project\'s Archive copy page, and it stands here from then on.'}</T></View>
        <Shelf copies={copies} />
      </ScrollView>
    </Workspace>
  );
}
