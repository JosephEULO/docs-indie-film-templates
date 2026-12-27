// Collective members use their community account; invited cast, crew and teammates use the code this app emails them.
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { community, communityToken, post, PREVIEW } from '../lib/api';
import { useAction, useLayout } from '../lib/hooks';
import { useSession } from '../lib/session';
import { providerStart, readReturn, signinError } from '../../../web/src/signinErrors.js';
import { Btn, Choice, ErrorNote, Field, T } from '../components/ui';
import { Icon } from '../components/icons';
import { PAGES } from '../../../web/src/lib/pages.js';
import { c } from '../theme';

const web = Platform.OS === 'web';
export default function SignIn({ invited }) {
  const { config, signIn } = useSession(); const { layout } = useLayout();
  const [path, setPath] = useState(config.communityApi && !PREVIEW && !invited ? 'member' : 'guest');
  const handoff = useAction();
  // Back from Google or Facebook on the web: a one-time code in the address, swapped for a session and then removed.
  useEffect(() => {
    if (!web || !config.communityApi) return;
    const back = readReturn(window.location.hash); if (!back) return;
    window.history.replaceState(window.history.state, '', window.location.pathname);
    handoff.run(async () => {
      if (back.error) throw new Error(signinError(back.error));
      const t = communityToken(await community(config.communityApi, '/auth/exchange', { code: back.handoff })); if (!t) throw new Error(signinError());
      await signIn((await post('/api/auth/community', { token: t })).token);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const base = config.communityApi; const member = path === 'member';
  const beside = layout === 'desk' || layout === 'two-pane' || layout === 'short';
  const form = (
    <View style={s.form}>
      <Choice label="How you sign in" value={path} onChange={setPath} options={[['member', 'I\'m a member'], ['guest', 'I was invited']]} />
      {handoff.busy && <T kind="small" style={{ marginTop: 12 }}>Finishing your collective sign-in…</T>}
      <ErrorNote error={handoff.error} />
      {member && !base ? <T style={{ marginTop: 18 }}>Signing in with the collective isn't connected yet. Choose "I was invited" for now.</T> : (
        <Code key={path}
          intro={member ? 'Use the same email as the community site.' : 'Use the email address your invite was sent to.'}
          send={member ? (email) => community(base, '/auth/email/start', { email }) : (email) => post('/api/auth/email/start', { email })}
          check={async (email, code) => {
            if (!member) return signIn((await post('/api/auth/email/verify', { email, code })).token);
            const t = communityToken(await community(base, '/auth/email/verify', { email, code })); if (!t) throw new Error('The collective sign-in didn\'t finish. Try again.');
            return signIn((await post('/api/auth/community', { token: t })).token);
          }} />
      )}
      {member && base && web && (
        <View style={{ gap: 8, marginTop: 20 }}>
          <Btn style={{ alignSelf: 'stretch' }} onPress={() => Linking.openURL(providerStart(base, 'google', window.location.origin), '_self')}>Continue with Google</Btn>
          <Btn style={{ alignSelf: 'stretch' }} onPress={() => Linking.openURL(providerStart(base, 'facebook', window.location.origin), '_self')}>Continue with Facebook</Btn>
        </View>
      )}
    </View>
  );
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.page, beside && s.beside]}>
          <View style={[s.hero, beside && { flex: 1, maxWidth: 500 }]}>
            <T kind="small">ifc production</T>
            <T kind="title" accessibilityRole="header" style={beside && layout !== 'short' ? { fontSize: 52, lineHeight: 54 } : { fontSize: 36, lineHeight: 39 }}>From script to delivery, in one place.</T>
            {layout !== 'short' && <View style={s.pages}>{PAGES.map((p) => <View key={p.id} style={s.page1}><Icon name={p.id} size={beside ? 26 : 22} color={c.muted} /><T kind="small">{p.label}</T></View>)}</View>}
          </View>
          {form}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Code({ intro, send, check }) {
  const [email, setEmail] = useState(''); const [code, setCode] = useState(''); const [sent, setSent] = useState(null); const a = useAction();
  const go = () => a.run(async () => setSent((await send(email.trim())) || {})); const enter = () => a.run(() => check(email.trim(), code.trim()));
  if (!sent) {
    return (
      <View style={{ marginTop: 18 }}>
        <T>{intro}</T>
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" inputMode="email" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" returnKeyType="send" onSubmitEditing={() => email.includes('@') && go()} />
        <Btn main style={{ marginTop: 14, alignSelf: 'stretch' }} disabled={a.busy || !email.includes('@')} onPress={go}>{a.busy ? 'Sending…' : 'Email me a code'}</Btn>
        <ErrorNote error={a.error} />
      </View>
    );
  }
  return (
    <View style={{ marginTop: 18 }}>
      <T>We sent a six-digit code to {email.trim()}. It works for 10 minutes.</T>
      {sent.devCode && <T kind="small" style={{ marginTop: 6 }}>Test copy: your code is {sent.devCode}.</T>}
      {sent.warning === 'email_off' && <T kind="small" style={{ marginTop: 6 }}>Email isn't switched on yet, so no code was sent. A Super Admin can turn email on.</T>}
      <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" inputMode="numeric" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={7} autoFocus onSubmitEditing={enter} />
      <Btn main style={{ marginTop: 14, alignSelf: 'stretch' }} disabled={a.busy || code.trim().length < 6} onPress={enter}>{a.busy ? 'Checking…' : 'Sign in'}</Btn>
      <Btn quiet style={{ marginTop: 6, alignSelf: 'stretch' }} onPress={() => { setSent(null); setCode(''); }}>Use another email</Btn>
      <ErrorNote error={a.error} />
    </View>
  );
}
const s = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 28, alignItems: 'center' },
  beside: { flexDirection: 'row', gap: 48, paddingHorizontal: 40 },
  hero: { gap: 10, width: '100%', maxWidth: 420 },
  form: { width: '100%', maxWidth: 420, backgroundColor: c.panel, borderRadius: 8, padding: 20 },
  pages: { flexDirection: 'row', gap: 22, marginTop: 14, flexWrap: 'wrap' }, page1: { alignItems: 'center', gap: 4 },
});
