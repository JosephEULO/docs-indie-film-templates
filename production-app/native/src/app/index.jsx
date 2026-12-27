// Where someone lands after signing in: straight into their studio, or the page that starts their first one.
import { ScrollView, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { get } from '../lib/api';
import { useLoad } from '../lib/hooks';
import { useSession } from '../lib/session';
import { Btn, ErrorNote, Loading, OnTheWeb, T } from '../components/ui';
import { NewStudio, RequestAccess } from '../components/StudioForms';
import Workspace from '../components/Workspace';

export default function Home() {
  const { me } = useSession(); const router = useRouter(); const list = useLoad(() => get('/api/studios'), []);
  const first = list.data?.studios?.[0];
  if (first) return <Redirect href={`/studio/${first.id}`} />;
  const asked = me.inviteOnly && !me.canCreateStudios;
  return (
    <Workspace title="ifc production">
      {list.loading ? <Loading /> : list.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={list.error} /><Btn onPress={list.reload}>Try again</Btn></View> : (
        <ScrollView contentContainerStyle={{ padding: 24, maxWidth: 560, gap: 10 }} keyboardShouldPersistTaps="handled">
          <T kind="title" accessibilityRole="header">{asked ? 'Access is by invitation right now' : 'Start your first studio'}</T>
          <T>{asked ? 'Starting a studio isn\'t open to everyone yet.' : 'A studio holds your projects. Only you and the teammates you add can see it.'}</T>
          {asked ? <><RequestAccess /><T kind="small" style={{ marginTop: 12 }}>On a project as cast or crew? Open the link in your invite, or look under My work.</T><OnTheWeb to="/work" small>My work</OnTheWeb></> : <NewStudio onMade={(id) => router.replace(`/studio/${id}`)} />}
        </ScrollView>
      )}
    </Workspace>
  );
}
