// Everything someone is on as cast or crew, across every studio.
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { get } from '../../lib/api';
import { doing } from '../../lib/cast';
import { useLayout, useLoad } from '../../lib/hooks';
import { useSession } from '../../lib/session';
import { c } from '../../theme';
import { Btn, ErrorNote, Loading, T } from '../../components/ui';
import { YouBar } from '../../components/PageBar';
import Workspace from '../../components/Workspace';

export default function MyWork() {
  const router = useRouter(); const { me } = useSession(); const { layout } = useLayout(); const r = useLoad(() => get('/api/me/work'), []);
  return (
    <Workspace title="My work" back={{ to: '/', label: me.homeOn ? 'Back to your dashboard' : 'Back to your studio' }} bar={me.homeOn ? (x) => <YouBar at="work" {...x} /> : null}>
      <ScrollView contentContainerStyle={{ padding: layout === 'compact' ? 16 : 24, paddingBottom: 40, gap: 12, width: '100%', maxWidth: 720 }}>
        <T kind="title" accessibilityRole="header">Projects you're on</T>
        {!r.data ? (r.error ? <><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></> : <Loading />) : r.data.work.map((w) => (
          <Pressable key={w.id} accessibilityRole="link" onPress={() => router.push(`/work/${w.id}`)} style={({ hovered }) => [s.row, hovered && { borderColor: c.faint }]}>
            <View style={{ flex: 1 }}><T kind="h2">{w.project_title}</T><T kind="small">{doing(w)}</T></View><T kind="small" color={c.fg}>{w.status}</T></Pressable>))}
        {r.data?.work.length === 0 && <T style={{ maxWidth: 480 }}>You're not on any projects yet. When a producer invites you, open the link in your email.</T>}
      </ScrollView>
    </Workspace>
  );
}
const s = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, padding: 14, borderWidth: 1, borderColor: c.line, borderRadius: 6, backgroundColor: c.head } });
