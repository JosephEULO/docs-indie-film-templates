// Super Admin: the switches for the whole app, who may start a studio, every studio, everyone who has signed in, and what's been done.
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { get } from '../../lib/api';
import { useLayout, useLoad } from '../../lib/hooks';
import { useSession } from '../../lib/session';
import ActivityLog from '../../components/ActivityLog';
import { WholeHistory } from '../../components/ArchiveShelf';
import { Access, Activity, AllPeople, AllStudios, Switches } from '../../components/AdminParts';
import { Deletions, Reports, TermsPages } from '../../components/AdminSafety';
import ListRow, { Strip } from '../../components/ListRow';
import { YouBar } from '../../components/PageBar';
import { Btn, ErrorNote, Loading, T } from '../../components/ui';
import Workspace from '../../components/Workspace';

const PARTS = [['modules', 'Module switches', Switches], ['access', 'Access', Access], ['studios', 'Studios', AllStudios], ['people', 'People', AllPeople], ['reports', 'Reports', Reports], ['deletions', 'Account deletions', Deletions], ['history', 'History', WholeHistory], ['terms', 'Terms', TermsPages], ['activity', 'Activity', Activity]];

export default function SuperAdmin() {
  const { at, studio, person, kind } = useLocalSearchParams(); const { me } = useSession(); const { layout } = useLayout(); const router = useRouter(); const mine = me.role === 'super_admin'; const r = useLoad(() => (mine ? get('/api/admin') : Promise.resolve(null)), [mine]);
  const back = { to: '/', label: me.homeOn ? 'Back to your dashboard' : 'Back to your studio' }; const [id, title, Part] = PARTS.find(([k]) => k === at) ?? PARTS[0]; const d = r.data; const beside = layout === 'desk' || layout === 'two-pane';
  const bar = me.homeOn ? (x) => <YouBar at="admin" {...x} /> : null; const frame = (children) => <Workspace title="Super Admin" back={back} bar={bar}>{children}</Workspace>;
  if (!mine) return frame(<View style={{ padding: 24 }}><T>Only Super Admins can open this.</T></View>);
  if (!d) return frame(r.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />);
  const log = d.modules.some((m) => m.id === 'activity_log' && m.enabled); const Shown = id === 'activity' && log ? ActivityLog : Part;
  const counts = { access: me.accessWaiting || undefined, reports: me.reportsOpen || undefined, deletions: me.deletionsWaiting || undefined, activity: me.activityNew ? `${me.activityNew} new` : undefined, studios: d.studios.length, people: d.users.length }; const rows = PARTS.map(([k, l]) => <ListRow key={k} to={`/admin/${k}`} on={k === id} replace count={counts[k]}>{l}</ListRow>);
  return (
    <Workspace title="Super Admin" back={back} bar={bar} left={beside ? { label: 'The whole app', body: <View>{rows}</View> } : null}>
      {!beside && <Strip>{rows}</Strip>}
      <ScrollView key={id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: layout === 'compact' ? 16 : 24, paddingBottom: 48, width: '100%', maxWidth: 900 }}>
        <T kind="title" accessibilityRole="header" style={{ marginBottom: 6 }}>{title}</T><ErrorNote error={r.error} />
        <Shown d={d} me={me} reload={r.reload} open={(to) => router.push(to)} log={log} q={{ studio, person, kind }} />
      </ScrollView>
    </Workspace>
  );
}
