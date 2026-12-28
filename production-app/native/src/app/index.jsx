// Where someone lands after signing in: their own dashboard when that's switched on. Without it, straight into their studio, or the page
// that starts their first one.
import { ScrollView, View } from 'react-native';
import { useState } from 'react';
import { Redirect, useRouter } from 'expo-router';
import { get } from '../lib/api';
import { useLoad } from '../lib/hooks';
import { useSession } from '../lib/session';
import { Btn, ErrorNote, Loading, T } from '../components/ui';
import Dash from '../components/Dash';
import { ProfileForm } from '../components/Profile';
import { NewStudio, RequestAccess } from '../components/StudioForms';
import Workspace from '../components/Workspace';

export default function Home() { const { me } = useSession(); return me.homeOn ? <Dash /> : <FirstStudio />; }

function FirstStudio() {
  const { me, reload } = useSession(); const [skipped, skip] = useState(false); const router = useRouter(); const list = useLoad(() => get('/api/studios'), []);
  const first = list.data?.studios?.[0];
  if (first) return <Redirect href={`/studio/${first.id}`} />;
  const asked = me.inviteOnly && !me.canCreateStudios; const you = !asked && me.hasProfile === false && !skipped;
  return (
    <Workspace title="ifc production">
      {list.loading ? <Loading /> : list.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={list.error} /><Btn onPress={list.reload}>Try again</Btn></View> : (
        <ScrollView contentContainerStyle={{ padding: 24, maxWidth: 620, gap: 10 }} keyboardShouldPersistTaps="handled">
          {you ? <><T kind="title" accessibilityRole="header">First, you</T><T style={{ marginBottom: 8 }}>Say what you do once, and every project can use it. Your studio comes next.</T><ProfileForm save="Save and name your studio" onSaved={reload} onSkip={() => skip(true)} /></> : <>
          <T kind="title" accessibilityRole="header">{asked ? 'Access is by invitation right now' : 'Start your first studio'}</T>
          <T>{asked ? 'Starting a studio isn\'t open to everyone yet.' : 'A studio holds your projects. Only you and the teammates you add can see it.'}</T>
          {asked ? <><RequestAccess /><T kind="small" style={{ marginTop: 12 }}>On a project as cast or crew? Open the link in your invite, or look under My work.</T><Btn small accessibilityRole="link" onPress={() => router.push('/work')}>My work</Btn></> : <NewStudio onMade={(id) => router.replace(`/studio/${id}`)} />}
          </>}
        </ScrollView>
      )}
    </Workspace>
  );
}
