import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { get } from '../lib/api';
import { useLayout, useLoad } from '../lib/hooks';
import { useSession } from '../lib/session';
import { MyGear, ProfileForm } from '../components/Profile';
import { Btn, ErrorNote, Loading, T } from '../components/ui';
import { YouBar } from '../components/PageBar';
import Workspace from '../components/Workspace';

export default function YourProfile() {
  const { me, reload } = useSession(); const { layout } = useLayout(); const r = useLoad(() => get('/api/me/profile'), []); const [room, setRoom] = useState(0); const wide = room >= 780;
  const home = r.data?.studios?.[0]; const back = me.homeOn ? { to: '/', label: 'Back to your dashboard' } : home ? { to: `/studio/${home.id}/list`, label: 'Back to What You Got' } : { to: '/', label: 'Back' };
  return (
    <Workspace title="Your profile" back={back} bar={me.homeOn ? (x) => <YouBar at="profile" {...x} /> : null}>
      <ScrollView keyboardShouldPersistTaps="handled" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} contentContainerStyle={{ padding: layout === 'compact' ? 16 : 24, paddingBottom: 40, gap: 18, width: '100%', maxWidth: 1080, alignSelf: 'center' }}>
        <T kind="title" accessibilityRole="header">Your profile</T>
        {!r.data ? (r.error ? <View style={{ gap: 10 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />) : (
          <View style={wide ? { flexDirection: 'row', gap: 36, alignItems: 'flex-start' } : { gap: 28 }}>
            <View style={wide && { flex: 1.4 }}><ProfileForm save="Save profile" onSaved={reload} /></View><View style={wide && { flex: 1 }}><MyGear gear={r.data.gear} reload={r.reload} /></View>
          </View>
        )}
      </ScrollView>
    </Workspace>
  );
}
