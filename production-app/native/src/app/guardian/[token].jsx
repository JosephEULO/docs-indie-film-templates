// A parent or guardian signs for someone under 18, from the link sent only to them. They don't need an account.
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { get, post } from '../../lib/api';
import { memoLines } from '../../lib/cast';
import { useAction, useLoad } from '../../lib/hooks';
import { Agreement } from '../../components/CastParts';
import { Check } from '../../components/forms';
import { Btn, ErrorNote, Fact, Field, Loading, T } from '../../components/ui';

export default function Guardian() {
  const { token } = useLocalSearchParams(); const r = useLoad(() => get(`/api/guardian/${token}`), [token]); const a = useAction(); const [typedName, setName] = useState(''); const [confirm, setConfirm] = useState(false); const [done, setDone] = useState(false); const g = r.data;
  const page = (inside) => <SafeAreaView style={{ flex: 1 }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 24, gap: 14, width: '100%', maxWidth: 640, alignSelf: 'center' }}>{inside}</ScrollView></SafeAreaView>;
  if (!g) return page(r.error ? <ErrorNote error={r.error} /> : <Loading />);
  if (done || g.status !== 'Awaiting guardian') return page(<><T kind="title" accessibilityRole="header">Thank you</T><T>{done ? `You signed for ${g.minorName}. The producer countersigns next.` : 'There\'s nothing waiting for your signature.'}</T></>);
  return page(<>
    <T kind="small">ifc production</T><T kind="title" accessibilityRole="header">{g.projectTitle}</T>
    <T>{g.guardianName}, {g.minorName} is under 18 and has signed their agreement as {g.role || (g.kind === 'actor' ? 'cast' : 'crew')}. As their parent or guardian, please read it and sign below. Nothing counts as signed until you do.</T>
    <View><T kind="h2" accessibilityRole="header">The deal memo</T>{memoLines(g).map(([k, v]) => <Fact key={k} k={k} v={v} />)}</View>
    <View style={{ gap: 6 }}><T kind="h2" accessibilityRole="header">The agreement</T><Agreement document={g.document} signatures={[]} /></View>
    <View><Field label={`Type your full name, ${g.guardianName}`} value={typedName} onChangeText={setName} autoCapitalize="words" autoCorrect={false} />
      <Check label={`I am ${g.minorName}'s parent or legal guardian, I have read the agreement, and I sign it on their behalf.`} on={confirm} onChange={setConfirm} />
      <ErrorNote error={a.error} /><Btn main style={{ marginTop: 12 }} disabled={a.busy || !confirm || !typedName.trim()} onPress={() => a.run(async () => { await post(`/api/guardian/${token}/sign`, { typedName, confirm }); setDone(true); })}>Sign</Btn></View>
  </>);
}
