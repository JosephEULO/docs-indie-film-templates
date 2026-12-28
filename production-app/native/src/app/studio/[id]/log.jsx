// A studio's activity log, for its owner: who did what in this studio, and when.
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { get } from '../../../lib/api';
import { useLayout, useLoad } from '../../../lib/hooks';
import { StudioLog } from '../../../components/ActivityLog';
import { Btn, ErrorNote, Loading, T } from '../../../components/ui';
import Workspace from '../../../components/Workspace';

export default function Log() {
  const { id, person, project, kind } = useLocalSearchParams(); const { layout } = useLayout(); const r = useLoad(() => get(`/api/studios/${id}`), [id]); const back = { to: `/studio/${id}`, label: 'Back to the studio' }; const frame = (children, under) => <Workspace title="Activity log" under={under} back={back}>{children}</Workspace>;
  if (!r.data) return frame(r.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />);
  const { studio, role, asAdmin, apps, modules } = r.data;
  if (!apps?.log) return frame(<View style={{ padding: 24 }}><T>{asAdmin || role === 'owner' ? 'This part of the app is switched off.' : 'Only the studio\'s owner can open this.'}</T></View>, studio.name);
  return frame(
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: layout === 'compact' ? 16 : 24, paddingBottom: 48, width: '100%', maxWidth: 900 }}>
      <T kind="title" accessibilityRole="header" style={{ marginBottom: 6 }}>Activity log</T><StudioLog id={id} q={{ person, project, kind }} modules={modules} />
    </ScrollView>, studio.name);
}
