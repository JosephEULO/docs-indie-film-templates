// A page anyone can open on the web to find out how to delete an account, with or without the phone app. Google asks for its address.
import { ScrollView, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { useLayout } from '../lib/hooks';
import { useSession } from '../lib/session';
import { Btn, T } from '../components/ui';

const STEPS = ['Sign in with the email address you use here.', 'Open Your account, then Delete my account.', 'Read what\'s erased and what stays, and confirm.'];
export default function HowToDelete() {
  const { me, config } = useSession(); const { insets } = useLayout(); const router = useRouter();
  if (me && config.accountDelete) return <Redirect href="/account/delete" />;
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignSelf: 'center', width: '100%', maxWidth: 560, padding: 24, paddingTop: insets.top + 24, gap: 14 }}>
      <View><T kind="small">ifc production</T><T kind="title" accessibilityRole="header">Delete your account</T></View>
      <View style={{ gap: 8 }}>{STEPS.map((x, i) => <View key={x} style={{ flexDirection: 'row', gap: 10 }}><T kind="strong" style={{ width: 18 }}>{i + 1}</T><T style={{ flex: 1 }}>{x}</T></View>)}</View>
      <T>Your sign-in, profile, comments and the studios only you use are erased. Agreements you signed and pay records stay with the productions they belong to. You have time to change your mind, and we show you the date before you confirm.</T>
      <T kind="small">Can't sign in? Write to support@theindiefilmcollective.org from the address on your account.</T>
      <Btn main onPress={() => router.replace(me ? '/account' : '/sign-in')}>{me ? 'Open Your account' : 'Sign in'}</Btn>
    </ScrollView>
  );
}
