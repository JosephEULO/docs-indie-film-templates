// The call sheet's add-ons. Each has its own module switch, and with it off there's nothing here to see: weather and light, the studio's
// templates, and call times by text, both the producer's side and the person's own yes.
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { del, get, patch, post, put } from '../lib/api';
import { clock, many, when } from '../lib/calls';
import { useAction, useLoad } from '../lib/hooks';
import { c } from '../theme';
import { Tag } from './CastParts';
import { Check } from './forms';
import { Btn, ErrorNote, Fact, Field, Loading, T } from './ui';

/** Loads something that may be switched off, in which case it answers with nothing. */
export const useAddon = (path, deps) => useLoad(async () => { if (!path) return null; try { return await get(path); } catch (e) { if (e.status === 403 && e.data?.code === 'module_off') return null; throw e; } }, deps);
export const Ask = ({ title, children, yes, no = 'Not now', busy, onYes, onNo }) => <View style={s.ask}><T kind="strong">{title}</T>{children}<View style={s.line}><Btn small main disabled={busy} onPress={onYes}>{yes}</Btn><Btn small quiet onPress={onNo}>{no}</Btn></View></View>;

export function Weather({ id, d, data, date, onFilled }) {
  const a = useAction(); const [res, setRes] = useState(null); const known = data.geo?.forLocation === data.location && data.geo?.mapUrl ? data.geo : null; const ready = data.location && date;
  // The lookup reads the saved sheet, so anything just typed is saved first.
  const go = () => a.run(async () => { await d.save(); const o = await post(`/api/callsheets/${id}/weather`); setRes(o); onFilled({ weather: o.weather, sunrise: o.sunrise, sunset: o.sunset, geo: o.geo }); });
  return (
    <View style={{ marginTop: 10, gap: 6 }}>
      <View style={s.line}><Btn small disabled={a.busy || !ready} onPress={go}>{a.busy ? 'Looking it up' : 'Look up weather and light'}</Btn>{known && <Btn small quiet accessibilityRole="link" onPress={() => Linking.openURL(known.mapUrl)}>Open the map</Btn>}</View>
      <T kind="small" accessibilityLiveRegion="polite">{!ready ? 'Add the set location and the shoot date first.' : res ? `Looked up ${res.place}. ${res.message || ''}` : known ? `Last looked up for ${known.place}.` : 'It uses the set location and the shoot date.'}</T>
      <ErrorNote error={a.error} />
    </View>
  );
}

export function Templates({ x, id, d, onApplied }) {
  const r = useAddon(`/api/projects/${x.project.id}/cs-templates`, [x.project.id]); const a = useAction(); const [name, setName] = useState(''); const [ask, setAsk] = useState(null); const [said, say] = useState('');
  if (r.error) return <ErrorNote error={r.error} />; if (!r.data) return r.loading ? <Loading /> : null;
  const { templates } = r.data; const act = (word, fn) => a.run(async () => { say(''); await d.save(); await fn(); setAsk(null); say(word); r.reload(); });
  const save = (replace) => a.run(async () => {
    say(''); await d.save();
    try { await post(`/api/callsheets/${id}/templates`, { name: name.trim(), replace }); } catch (e) { if (e.data?.code === 'name_taken') { setAsk({ kind: 'taken' }); return; } throw e; }
    setName(''); setAsk(null); say(replace ? 'Template updated.' : 'Saved for the whole studio.'); r.reload();
  });
  const line = (t) => [t.general != null && `Crew call ${clock(t.general)}`, many(t.scheduleRows, 'schedule row'), t.notes && many(t.notes, 'note')].filter(Boolean).join(', ');
  return (
    <View style={{ marginTop: 28 }}>
      <T kind="h2" accessibilityRole="header">Studio templates</T>
      <T kind="small">A template keeps the layout, call times, precalls, notes, banner and the shape of the schedule. It never keeps dates, places or people. Any project in this studio can use it.</T>
      {templates.map((t) => (
        <View key={t.id} style={s.kit}>
          <T kind="strong">{t.name}</T><T kind="small">{line(t)}</T>
          {ask?.id !== t.id && <View style={[s.line, { marginLeft: -12 }]}><Btn small quiet accessibilityLabel={`Use ${t.name}`} onPress={() => setAsk({ kind: 'use', id: t.id })}>Use</Btn>{x.isProducer && <><Btn small quiet accessibilityLabel={`Rename ${t.name}`} onPress={() => setAsk({ kind: 'name', id: t.id, name: t.name })}>Rename</Btn><Btn small quiet accessibilityLabel={`Delete ${t.name}`} onPress={() => setAsk({ kind: 'gone', id: t.id })}>Delete</Btn></>}</View>}
          {ask?.id === t.id && ask.kind === 'use' && <Ask title={`Use "${t.name}" on this day?`} yes="Use it" busy={a.busy} onNo={() => setAsk(null)} onYes={() => act('Applied. The date, places and people stayed as they were.', async () => { const o = await post(`/api/callsheets/${id}/apply-template`, { templateId: t.id }); onApplied(o.data); })}><T kind="small">It replaces this day's layout, call times, precalls, notes, banner, walkie channels and schedule.</T></Ask>}
          {ask?.id === t.id && ask.kind === 'name' && <View style={{ gap: 8 }}><Field label="New name" value={ask.name} maxLength={60} onChangeText={(v) => setAsk({ ...ask, name: v })} style={{ marginTop: 6 }} /><View style={s.line}><Btn small disabled={a.busy || ask.name.trim().length < 2} onPress={() => act('Renamed.', () => patch(`/api/cs-templates/${t.id}`, { name: ask.name.trim() }))}>Save the name</Btn><Btn small quiet onPress={() => setAsk(null)}>Cancel</Btn></View></View>}
          {ask?.id === t.id && ask.kind === 'gone' && <Ask title={`Delete "${t.name}"?`} yes="Delete it" no="Keep it" busy={a.busy} onNo={() => setAsk(null)} onYes={() => act('Deleted.', () => del(`/api/cs-templates/${t.id}`))}><T kind="small">Call sheets made from it stay as they are.</T></Ask>}
        </View>
      ))}
      <Field label="Save this day as a template" value={name} maxLength={60} placeholder="Night exteriors" onChangeText={(v) => { setName(v); setAsk(null); }} /><Btn small style={{ marginTop: 8 }} disabled={a.busy || name.trim().length < 2} onPress={() => save(false)}>Save as a template</Btn>
      {ask?.kind === 'taken' && <Ask title={`The studio already has "${name.trim()}".`} yes="Replace it" no="Pick another name" busy={a.busy} onNo={() => setAsk(null)} onYes={() => save(true)}><T kind="small">Replace it with this day's setup?</T></Ask>}
      {said ? <T kind="small" color={c.ok} accessibilityLiveRegion="polite" style={{ marginTop: 8 }}>{said}</T> : null}<ErrorNote error={a.error} />
    </View>
  );
}

const SENT = { queued: ['Ready', 'info'], sent: ['Sent', 'ok'], failed: ['Didn\'t go', 'bad'], skipped: ['Skipped', ''] };
/** The producer's side of texting. Only people who said yes on their own page are ever texted. */
export function Texts({ id, version }) {
  const r = useAddon(`/api/callsheets/${id}/texts`, [id, version]); const a = useAction(); const [said, say] = useState('');
  if (r.error) return <ErrorNote error={r.error} />; const t = r.data; if (!t) return r.loading ? <Loading /> : null;
  const now = t.texts.filter((z) => z.version === t.version); const failed = now.filter((z) => z.status === 'failed').length;
  const send = (retryFailed) => a.run(async () => { const o = await post(`/api/callsheets/${id}/texts`, retryFailed ? { retryFailed } : {}); say(o.providerReady ? `${many(o.sent, 'text')} sent.` : o.queued ? `${many(o.queued, 'text')} ready.` : 'Everyone who said yes already has one.'); r.reload(); });
  return (
    <View style={{ marginTop: 28, gap: 6 }}>
      <T kind="h2" accessibilityRole="header">Call times by text</T>
      {!t.providerReady && <T kind="small">No text service is connected yet, so texts wait here until one is.</T>}
      <T kind="small">{t.optedIn.length ? `Said yes to texts: ${t.optedIn.join(', ')}.` : 'No one on this sheet has said yes to texts yet.'}{t.notOptedIn.length ? ` Not yet: ${t.notOptedIn.join(', ')}. People turn texts on from their own page.` : ''}</T>
      {now.map((z) => <View key={z.id} style={s.row}><View style={{ flex: 1 }}><T kind="strong">{z.name}</T><T kind="small">{z.status === 'failed' && z.error ? z.error : z.phone}</T></View><Tag tone={SENT[z.status][1]}>{SENT[z.status][0]}</Tag></View>)}
      <View style={s.line}><Btn small disabled={!t.published || a.busy} onPress={() => send(false)}>Text call times</Btn>{failed > 0 && <Btn small quiet disabled={a.busy} onPress={() => send(true)}>Try {failed} again</Btn>}</View>
      {!t.published && <T kind="small">Send the call sheet first. Each text carries a link to it.</T>}{said ? <T kind="small" color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error} />
    </View>
  );
}

/** Someone's own yes to texts, on their own page. Only they can give it, and it can be taken back any time. */
export function TextConsent({ id, phone }) {
  const r = useAddon(`/api/me/work/${id}/text-consent`, [id]); const a = useAction(); const [v, setV] = useState(null); const [ok, setOk] = useState(false); const [edit, setEdit] = useState(false); const t = r.data; if (!t) return null;
  const number = v ?? (t.phone || phone || ''); const save = (body) => a.run(async () => { await put(`/api/me/work/${id}/text-consent`, body); setEdit(false); setV(null); setOk(false); await r.reload(); });
  return (
    <View style={{ gap: 6 }}>
      <T kind="h2" accessibilityRole="header">Call times by text</T>
      {t.optedIn && !edit ? <><Fact k="Texts go to" v={t.phone} /><T kind="small">You said yes on {when(t.consentedAt)}. You can also reply STOP to any text.</T><View style={s.line}><Btn small onPress={() => setEdit(true)}>Change the number</Btn><Btn small quiet disabled={a.busy} onPress={() => save({ optIn: false })}>Stop texting me</Btn></View></> : <>
        <T kind="small">Get a short text with your call time and a link to the call sheet. Only you can turn this on, and you can stop it any time.</T>
        <Field label="Mobile number" value={number} onChangeText={setV} keyboardType="phone-pad" autoComplete="tel" placeholder="+1 555 555 0123" /><Check label="OK to text me my call times for this production" on={ok} onChange={setOk} />
        <View style={s.line}><Btn small disabled={a.busy || !ok || !number.trim()} onPress={() => save({ optIn: true, phone: number })}>{edit ? 'Save the number' : 'Turn on texts'}</Btn>{edit && <Btn small quiet onPress={() => { setEdit(false); setV(null); }}>Cancel</Btn>}</View><T kind="small">Message and data rates may apply. Reply STOP to stop them.</T></>}
      <ErrorNote error={a.error} />
    </View>
  );
}
const s = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, ask: { gap: 8, padding: 12, marginTop: 8, borderWidth: 1, borderColor: c.gold, borderRadius: 6, backgroundColor: c.goldWash },
  kit: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.soft, marginTop: 4 }, row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.soft },
});
