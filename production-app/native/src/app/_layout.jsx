import { Platform, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { ArchivoNarrow_700Bold } from '@expo-google-fonts/archivo-narrow/700Bold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { CourierPrime_400Regular } from '@expo-google-fonts/courier-prime/400Regular';
import { SessionProvider, useSession } from '../lib/session';
import Terms from '../components/Terms';
import { Btn, ErrorNote, Loading, T } from '../components/ui';
import { c } from '../theme';

// On the web, scrollbars and form controls follow the page's dark colours, and the strip beside a closed iPhone Duo matches too.
if (Platform.OS === 'web') { const r = document.documentElement.style; r.colorScheme = 'dark'; r.scrollbarColor = `${c.line} transparent`; r.scrollbarWidth = 'thin'; r.backgroundColor = c.desk; document.body.style.backgroundColor = c.desk; }

export default function Root() {
  const [ready, failed] = useFonts({ ArchivoNarrow_700Bold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, CourierPrime_400Regular });
  return <SessionProvider><StatusBar style="light" /><View style={{ flex: 1, backgroundColor: c.desk }}>{ready || failed ? <><Screens /><Terms /></> : null}</View></SessionProvider>;
}

function Screens() {
  const { me, config, offline, reload } = useSession();
  if (offline) return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 12 }}><T kind="h2">Can't open your studio</T><ErrorNote error={offline} /><Btn main onPress={reload}>Try again</Btn></View>;
  if (me === undefined || !config) return <Loading />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.desk } }}>
      <Stack.Protected guard={Boolean(me)} redirectTo="sign-in">
        <Stack.Screen name="index" /><Stack.Screen name="studio/[id]" /><Stack.Screen name="studio/[id]/story/index" /><Stack.Screen name="studio/[id]/story/[item]" /><Stack.Screen name="studio/[id]/list" /><Stack.Screen name="profile" /><Stack.Screen name="account/index" /><Stack.Screen name="account/delete" /><Stack.Screen name="account/ai" /><Stack.Screen name="project/[id]" /><Stack.Screen name="work/index" /><Stack.Screen name="work/[id]" /><Stack.Screen name="call/[id]" /><Stack.Screen name="admin/index" /><Stack.Screen name="admin/[at]" />
      </Stack.Protected>
      <Stack.Protected guard={!me}><Stack.Screen name="sign-in" /></Stack.Protected>
      <Stack.Screen name="c/[token]" /><Stack.Screen name="invite/[token]" /><Stack.Screen name="guardian/[token]" /><Stack.Screen name="photo/[token]" /><Stack.Screen name="delete-account" /><Stack.Screen name="deletion/[receipt]" />
    </Stack>
  );
}
