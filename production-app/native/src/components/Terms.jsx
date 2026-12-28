// The terms and the privacy policy, asked for once per version. It lies over whatever they were doing, so nothing half typed is lost, and
// they can put it off: reading still works, and the next thing they try to save asks again.
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { post } from '../lib/api';
import { mustAccept } from '../lib/account';
import { useAction } from '../lib/hooks';
import { useSession } from '../lib/session';
import { A, Check, Pop } from './forms';
import { Btn, ErrorNote, T } from './ui';

export default function TermsAsk() {
  const { me, terms, later, putOff } = useSession(); return me && mustAccept(terms) && !later ? <Ask key={terms.version} terms={terms} onLater={putOff} /> : null;
}
function Ask({ terms, onLater }) {
  const { loadTerms } = useSession(); const [on, set] = useState(false); const a = useAction();
  const yes = () => a.run(async () => { try { await post('/api/me/terms', { accept: true, version: terms.version }); } finally { await loadTerms(); } });
  return (
    <Pop wide title="Before you add anything" onClose={onLater}>
      <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 16, gap: 12 }}>
        <T>Read the <A href={terms.termsUrl}>terms of use</A> and the <A href={terms.privacyUrl}>privacy policy</A> first.</T>
        <Check label="I've read them and I agree" on={on} onChange={set} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><Btn main disabled={!on || a.busy} onPress={yes}>Agree and go on</Btn><Btn quiet onPress={onLater}>Look around first</Btn></View>
        <T kind="small">You can read everything without agreeing. Changing or adding something needs it.</T><ErrorNote error={a.error} />
      </ScrollView>
    </Pop>
  );
}
