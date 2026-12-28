// A parent or guardian looks at a photo of someone under 18 and says yes or no to the film using it, from the link sent only to them. They
// don't need an account, and the same link changes their answer later.
import { useEffect, useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { get, post } from '../../lib/api';
import { useAction, useLoad } from '../../lib/hooks';
import { Tag } from '../../components/CastParts';
import { Btn, ErrorNote, Loading, T } from '../../components/ui';
import { c } from '../../theme';

export default function GuardianPhoto() {
  const { token } = useLocalSearchParams(); const r = useLoad(() => get(`/api/photo/${token}`), [token]); const a = useAction(); const [g, setG] = useState(null); const [said, say] = useState('');
  useEffect(() => { if (r.data) setG(r.data); }, [r.data]);
  const page = (inside) => <SafeAreaView style={{ flex: 1 }}><ScrollView contentContainerStyle={{ padding: 24, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' }}>{inside}</ScrollView></SafeAreaView>;
  if (!g) return page(r.error ? <ErrorNote error={r.error} /> : <Loading />);
  const answer = (yes) => a.run(async () => { say(''); setG(await post(`/api/photo/${token}`, { yes })); say(yes ? 'Thank you. The film can use it now.' : 'Thank you. The film won\'t use it.'); });
  if (!g.picture || !g.waiting) return page(<><T kind="small">ifc production</T><T kind="title" accessibilityRole="header">{g.title}</T><T>{g.minorName} hasn&apos;t put a photo up for you to look at right now. Keep this link, because it works again when they do.</T></>);
  return page(<>
    <T kind="small">ifc production</T><T kind="title" accessibilityRole="header">Is this photo of {g.minorName} OK?</T>
    <T>{g.guardianName ? `${g.guardianName}, ` : ''}{g.minorName} is in {g.title} and is under 18. The film would like to show this photo{g.bio ? ', these words' : ''} and their name on its public page and to the press. It isn&apos;t used until you say yes.</T>
    <Image source={{ uri: g.picture }} accessibilityLabel={`Photo of ${g.minorName}`} resizeMode="contain" style={{ width: '100%', aspectRatio: 4 / 5, maxHeight: 460, backgroundColor: c.head, borderRadius: 4 }} />
    {g.bio ? <T>{g.bio}</T> : null}
    {g.ok ? <Tag tone="ok">You said yes</Tag> : null}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{!g.ok && <Btn main disabled={a.busy} onPress={() => answer(true)}>Yes, it&apos;s OK</Btn>}<Btn disabled={a.busy} onPress={() => answer(false)}>{g.ok ? 'Take back my yes' : 'No'}</Btn></View>
    {said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error} />
    <T kind="small">Keep this link. You can change your answer with it at any time.</T>
  </>);
}
