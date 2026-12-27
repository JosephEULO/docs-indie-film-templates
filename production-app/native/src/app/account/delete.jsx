// Deleting an account: what goes, what stays and why, who takes over a studio, and the days left to change their mind.
import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { del, get, post, SITE } from '../../lib/api';
import { dayOf, heldFor, picksOf, studioFate, takers } from '../../lib/account';
import { useAction, useLayout, useLoad } from '../../lib/hooks';
import { useSession } from '../../lib/session';
import { c } from '../../theme';
import { SendLink } from '../../components/CastParts';
import { Check, Pick } from '../../components/forms';
import { Icon } from '../../components/icons';
import { Btn, ErrorNote, Loading, T } from '../../components/ui';
import Workspace from '../../components/Workspace';

export default function DeleteAccount() {
  const { config } = useSession(); const { layout } = useLayout(); const [room, setRoom] = useState(0); const [receipt, setReceipt] = useState(null); const [kept, setKept] = useState(false);
  const r = useLoad(() => (config.accountDelete ? get('/api/me/deletion') : Promise.resolve({ off: true })), [config.accountDelete]); const d = r.data; const wide = room >= 760;
  return (
    <Workspace title="Delete your account" back={{ to: '/account', label: 'Back to your account' }}>
      <ScrollView keyboardShouldPersistTaps="handled" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} contentContainerStyle={{ padding: layout === 'compact' ? 16 : 24, paddingBottom: 48, gap: 26, width: '100%', maxWidth: 980 }}>
        {!d ? (r.error ? <View style={{ gap: 10 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />)
          : d.off ? <T>Deleting an account isn't switched on here yet. Email support@theindiefilmcollective.org and we'll do it for you.</T>
            : d.request ? <Waiting d={d} receipt={receipt} onKept={() => { setKept(true); setReceipt(null); r.reload(); }} />
              : <Choose key={kept ? 'kept' : 'new'} d={d} wide={wide} kept={kept} onAsked={(o) => { setReceipt(o.receipt); setKept(false); r.reload(); }} />}
      </ScrollView>
    </Workspace>
  );
}

function Waiting({ d, receipt, onKept }) {
  const a = useAction(); const day = dayOf(d.request.finishBy); const late = d.request.status === 'working';
  return (
    <View style={{ gap: 18, maxWidth: 620 }}>
      <View style={{ gap: 6 }}><T kind="title" accessibilityRole="header">Your account will be erased on {day}</T><T>Until then everything works as usual, and you can change your mind. After that nobody can bring it back.</T></View>
      {receipt && <SendLink intro="Keep this link. It shows whether it's done, and works after you can't sign in any more. We only show it once." link={`${SITE}/#/deletion/${receipt}`} />}
      {!late && <Btn main disabled={a.busy} onPress={() => a.run(async () => { await del('/api/me/deletion'); onKept(); })}>Keep my account</Btn>}<ErrorNote error={a.error} />
      {d.studios.length > 0 && <View><T kind="h2" accessibilityRole="header">Your studios on that day</T>{d.studios.map((s1) => <View key={s1.id} style={s.item}><View style={{ flex: 1 }}><T kind="strong">{s1.name}</T><T kind="small">{studioFate(s1)}</T></View></View>)}</View>}
    </View>
  );
}

function Choose({ d, wide, kept, onAsked }) {
  const [picks, setPicks] = useState({}); const [sure, setSure] = useState(false); const a = useAction();
  const ask = () => a.run(async () => onAsked(await post('/api/me/deletion', { confirm: true, studios: picksOf(d.studios, picks) })));
  const goes = <View style={wide && { flex: 1 }}><T kind="h2" accessibilityRole="header">What's erased</T>{d.erased.map((x) => <View key={x} style={s.item}><Icon name="close" size={16} color={c.bad} /><T style={{ flex: 1 }}>{x}</T></View>)}</View>;
  const stays = <View style={wide && { flex: 1 }}><T kind="h2" accessibilityRole="header">What stays, and why</T>{d.kept.map((x) => <View key={x.what} style={s.item}><Icon name="done" size={16} color={c.muted} /><View style={{ flex: 1 }}><T>{x.what}</T><T kind="small">{x.why}</T></View></View>)}</View>;
  return (
    <>
      {kept && <T color={c.ok} accessibilityLiveRegion="polite">Your account stays. Nothing was erased.</T>}
      <View style={{ gap: 6, maxWidth: 620 }}><T kind="title" accessibilityRole="header">Delete your account</T><T>We hold everything {heldFor(d.days)} in case you change your mind, then it's erased for good.</T></View>
      <View style={wide ? { flexDirection: 'row', gap: 40, alignItems: 'flex-start' } : { gap: 26 }}>{goes}{stays}</View>
      {d.studios.length > 0 && <View style={{ maxWidth: 620 }}><T kind="h2" accessibilityRole="header">Your studios</T>
        {d.studios.map((x) => (
          <View key={x.id} style={[s.item, { flexDirection: 'column', gap: 2, alignItems: 'stretch' }]}><T kind="strong">{x.name}</T>
            {x.outcome === 'handover' ? <Pick label="Who takes it over" value={picks[x.id] ?? x.to?.id} options={takers(x)} onChange={(v) => setPicks({ ...picks, [x.id]: v })} style={{ marginTop: 4 }} /> : <T kind="small">{studioFate(x)}</T>}</View>
        ))}</View>}
      {d.collectiveAccount && <View style={{ gap: 8, maxWidth: 620 }}><T kind="h2" accessibilityRole="header">Your collective account</T><T>That one is separate and stays open. You can delete it on the collective's own site.</T>{d.collectiveAccount.site && <Btn small accessibilityRole="link" onPress={() => Linking.openURL(d.collectiveAccount.site)}>Open the collective's site</Btn>}</View>}
      {d.blocked ? <T kind="strong">{d.blocked}</T> : (
        <View style={s.last}>
          <Check label={d.days ? `I understand that after ${d.days === 1 ? '1 day' : `${d.days} days`} my account is erased and nobody can bring it back` : 'I understand that my account is erased and nobody can bring it back'} on={sure} onChange={setSure} />
          <Btn disabled={!sure || a.busy} style={sure && { borderColor: c.bad }} onPress={ask}>{a.busy ? 'Sending…' : 'Delete my account'}</Btn><ErrorNote error={a.error} />
        </View>
      )}
    </>
  );
}
const s = StyleSheet.create({ item: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: c.soft }, last: { gap: 10, maxWidth: 620 } });
