// The page an invite link opens: who it's for, then accept. Someone who isn't signed in signs in first and comes straight back.
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { get, post } from '../../lib/api';
import { useAction, useLoad } from '../../lib/hooks';
import { useSession } from '../../lib/session';
import { Btn, ErrorNote, Loading, T } from '../../components/ui';
import Workspace from '../../components/Workspace';
import SignIn from '../sign-in';

export default function Invite() { const { me } = useSession(); return me ? <Accept /> : <SignIn invited />; }
function Accept() {
  const { token } = useLocalSearchParams(); const { me, signOut } = useSession(); const router = useRouter(); const r = useLoad(() => get(`/api/invite/${token}`), [token]); const a = useAction(); const i = r.data;
  return (
    <Workspace title="Your invite" back={{ to: '/work', label: 'My work' }}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 14, maxWidth: 560 }}>
        {!i ? (r.error ? <ErrorNote error={r.error} /> : <Loading />) : <>
          <T kind="title" accessibilityRole="header">{i.projectTitle}</T>
          <T>{i.name}, you're invited as {i.role || (i.kind === 'actor' ? 'cast' : 'crew')}. Next you'll fill in a short profile, and then the producer sends your deal memo.</T>
          <T kind="small">This invite was sent to {i.emailHint}. You're signed in as {me.email}.</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Btn main disabled={a.busy} onPress={() => a.run(async () => { const o = await post(`/api/invite/${token}/accept`); router.replace(`/work/${o.personId}`); })}>Accept and continue</Btn>
            {a.error?.data?.code === 'wrong_email' && <Btn onPress={signOut}>Sign in with another email</Btn>}
          </View>
          <ErrorNote error={a.error} /></>}
      </ScrollView>
    </Workspace>
  );
}
