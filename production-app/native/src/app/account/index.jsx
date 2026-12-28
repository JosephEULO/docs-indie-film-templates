// Your account: how you sign in, your AI service, the terms you agreed to, who you've blocked, and deleting it.
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { del, get } from '../../lib/api';
import { dayOf, mustAccept } from '../../lib/account';
import { useAction, useLayout, useLoad } from '../../lib/hooks';
import { useSession } from '../../lib/session';
import { c } from '../../theme';
import { A } from '../../components/forms';
import { YouBar } from '../../components/PageBar';
import { Avatar, Btn, ErrorNote, Fact, Loading, T } from '../../components/ui';
import Workspace from '../../components/Workspace';

const Part = ({ title, children }) => <View style={{ gap: 6 }}><T kind="h2" accessibilityRole="header">{title}</T>{children}</View>;

export default function YourAccount() {
  const { me, config, terms, askTerms, signOut } = useSession(); const { layout } = useLayout(); const router = useRouter();
  const going = useLoad(() => (config.accountDelete ? get('/api/me/deletion') : Promise.resolve(null)), [config.accountDelete]); const asked = going.data?.request;
  return (
    <Workspace title="Your account" back={{ to: '/', label: me.homeOn ? 'Back to your dashboard' : 'Back to your studio' }} bar={me.homeOn ? (x) => <YouBar {...x} /> : null}>
      <ScrollView contentContainerStyle={{ padding: layout === 'compact' ? 16 : 24, paddingBottom: 48, gap: 30, width: '100%', maxWidth: 680 }}>
        <T kind="title" accessibilityRole="header">Your account</T>
        <Part title="Signing in">
          <View><Fact k="Name" v={me.name} /><Fact k="Email" v={me.email} /><Fact k="How" v={me.source === 'community' ? 'With your collective account' : 'With a code we email you'} /></View>
          <Btn small onPress={signOut}>Sign out</Btn>
        </Part>
        {me.guideOn && <Part title="Your AI service"><T>Your story guide answers on your own Claude, Gemini or OpenAI account.</T><Btn small onPress={() => router.push('/account/ai')}>See or change it</Btn></Part>}
        {terms && <Part title="Terms and privacy">
          <T><A href={terms.termsUrl}>Terms of use</A> and <A href={terms.privacyUrl}>privacy policy</A></T>
          {mustAccept(terms) ? <><T>You haven't agreed to these yet, so you can read everything but not change it.</T><Btn small main onPress={askTerms}>Read and agree</Btn></> : <T kind="small">You agreed on {dayOf(terms.acceptedAt)}.</T>}
        </Part>}
        {config.safety && <Blocked />}
        {config.accountDelete && <Part title="Delete your account">
          {!going.data ? (going.error ? <><ErrorNote error={going.error} /><Btn small onPress={going.reload}>Try again</Btn></> : <Loading />) : asked
            ? <><T color={c.bad}>Your account will be erased on {dayOf(asked.finishBy)}. You can still change your mind.</T><Btn small onPress={() => router.push('/account/delete')}>See it or keep my account</Btn></>
            : <><T>See what goes and what stays before you decide.{going.data.days ? ` You have ${going.data.days} days to change your mind.` : ''}</T><Btn small onPress={() => router.push('/account/delete')}>Delete my account</Btn></>}
        </Part>}
      </ScrollView>
    </Workspace>
  );
}

function Blocked() {
  const r = useLoad(() => get('/api/me/blocks'), []); const a = useAction(); const [said, say] = useState('');
  return (
    <Part title="People you've blocked">
      <T kind="small">Their comments are hidden from you, and they can't add you to a studio or project.</T>
      {!r.data ? (r.error ? <><ErrorNote error={r.error} /><Btn small onPress={r.reload}>Try again</Btn></> : <Loading />) : !r.data.blocked.length ? <T>Nobody. You can block someone from their comment, or from the team or cast list.</T>
        : r.data.blocked.map((p) => <View key={p.id} style={s.row}><Avatar name={p.name} /><View style={{ flex: 1 }}><T kind="strong">{p.name}</T><T kind="small">Since {dayOf(p.since)}</T></View><Btn small style={{ alignSelf: 'center' }} disabled={a.busy} accessibilityLabel={`Unblock ${p.name}`} onPress={() => a.run(async () => { await del(`/api/me/blocks/${p.id}`); say(`${p.name} isn't blocked any more.`); await r.reload(); })}>Unblock</Btn></View>)}
      {said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error} />
    </Part>
  );
}
const s = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderBottomWidth: 1, borderBottomColor: c.soft } });
