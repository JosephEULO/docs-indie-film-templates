// Your AI service: the key your story guide answers with.
import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useLayout } from '../../lib/hooks';
import { useSession } from '../../lib/session';
import AiKeys, { useAiKeys } from '../../components/AiKeys';
import { YouBar } from '../../components/PageBar';
import { T } from '../../components/ui';
import Workspace from '../../components/Workspace';

export default function YourAi() {
  const { me } = useSession(); const { layout } = useLayout(); const router = useRouter(); const r = useAiKeys(me.guideOn);
  return (
    <Workspace title="Your AI service" back={router.canGoBack() ? { onPress: () => router.back(), to: '/account', label: 'Back' } : { to: '/account', label: 'Back to your account' }} bar={me.homeOn ? (x) => <YouBar {...x} /> : null}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: layout === 'compact' ? 16 : 24, paddingBottom: 48, gap: 22, width: '100%', maxWidth: 680 }}>
        <View style={{ gap: 6, maxWidth: 560 }}><T kind="title" accessibilityRole="header">Your AI service</T><T>Your story guide answers with the service you pick, on your own account.</T></View>
        {me.guideOn ? <AiKeys r={r} /> : <T>The story guide isn't switched on here yet.</T>}
      </ScrollView>
    </Workspace>
  );
}
