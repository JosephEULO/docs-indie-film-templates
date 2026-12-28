// Sending a fuller call sheet (module 'cs_plus'): what's missing, what changed since the last one, who gets it, trying it on your own phone,
// sending it now or later, and who can't make it. The server decides all of it again before anything goes out.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { STATUS } from '../../../web/src/lib/callPlus.js';
import { del, post, PREVIEW } from '../lib/api';
import { clock, many, when } from '../lib/calls';
import { todayIs } from '../lib/dates';
import { useAction, useDraft } from '../lib/hooks';
import { c, f } from '../theme';
import { Fold, SendLink, Tag } from './CastParts';
import { LinkRow } from './DaySend';
import { Ask, Texts, useAddon } from './DayExtras';
import { DayField, Pop, TimeField } from './forms';
import { Icon } from './icons';
import { Btn, ErrorNote, Loading, T } from './ui';

const KINDS = [['cast', 'Cast'], ['crew', 'Crew'], ['team', 'Studio team']]; const AMBER = '#f2b66a';
const stateOf = (p) => (p.declined ? ['Can\'t make it', 'bad'] : p.confirmed ? ['Confirmed', 'ok'] : p.opened ? ['Opened', 'info'] : p.state === 'sent' ? ['Sent', ''] : p.state === 'old' ? [`Has version ${p.version}`, 'warn'] : ['Not sent yet', '']);
const order = (p) => (p.declined ? 0 : p.why ? 1 : p.state === 'sent' && !p.confirmed ? 2 : 3);

export default function DaySendPlus({ x, id, d, all }) {
  const a = useAction(); const { saveError, dirty, saving } = useDraft(d); const [off, setOff] = useState([]); const [ask, setAsk] = useState(null); const [open, setOpen] = useState(null); const [links, setLinks] = useState([]); const [trial, setTrial] = useState(null); const [said, say] = useState(''); const [at, setAt] = useState({ date: '', time: 18 * 60 }); 
  const typed = JSON.stringify(d.get().now?.data ?? null); const r = useAddon(!dirty && !saving ? `/api/callsheets/${id}/plus` : null, [id, dirty, saving, all.sheet.version, dirty ? '' : typed]);
  const p = r.data; if (!p) return r.error ? <ErrorNote error={r.error} /> : <Loading />;
  const boss = x.isProducer; const stops = p.missing.filter((m) => m.stop); const soft = p.missing.filter((m) => !m.stop); const picked = p.list.filter((y) => !off.includes(y.id)); const everyone = picked.length === p.list.length; const only = everyone ? {} : { only: picked.map((y) => y.id) };
  const saved = async () => { await d.save(); if (d.get().saveError) throw d.get().saveError; }; const go = (step) => d.look({ step });
  const done = async (word) => { setAsk(null); say(word); await d.reload(); await r.reload(); x.changed(); };
  const send = () => a.run(async () => {
    say(''); await saved(); const o = await post(`/api/callsheets/${id}/publish`, only); setLinks(o.links ?? []); let left = o.left ?? 0;
    // Email goes out in handfuls, so a big crew takes a few goes. Each one is asked for until nobody is left waiting.
    for (let i = 0; left > 0 && i < 30; i += 1) { say(`${o.sent - left} of ${o.sent} sent.`); const more = await post(`/api/callsheets/${id}/send-rest`); if (!more.went) break; left = more.left; }
    await done(`${o.emailed ? (left > 0 ? `${many(o.sent - left, 'person', 'people')} have it. ${left} still to go.` : `Sent to ${many(o.sent, 'person', 'people')}.`) : `Version ${o.version} is ready. Pass on the ${many(o.links?.length ?? 0, 'link')} below.`}${o.texts?.queued ? ` ${o.texts.providerReady ? `${o.texts.sent} texted.` : `${many(o.texts.queued, 'text')} waiting for a text service.`}` : ''}`);
  });
  const act = (fn, word) => a.run(async () => { say(''); await saved(); await fn(); await done(word); });
  const again = (who) => a.run(async () => { say(''); const o = await post(`/api/callsheets/${id}/resend`, { who }); setLinks(o.links ?? []); await done(!o.resent ? 'There was no one left to send it to.' : o.emailed ? `Sent again to ${many(o.resent, 'person', 'people')}.` : `Pass on the ${many(o.resent, 'new link')} below.`); });
  const later = () => { const [y, m, day] = at.date.split('-').map(Number); return act(() => post(`/api/callsheets/${id}/later`, { ...only, at: new Date(y, m - 1, day, Math.floor(at.time / 60), at.time % 60).toISOString() }), 'It goes out by itself then.'); };
  const unopened = p.list.filter((y) => y.state === 'sent' && !y.opened); const unsure = p.list.filter((y) => y.state === 'sent' && !y.confirmed && !y.declined); const no = p.list.filter((y) => y.declined); const word = p.published ? `Send version ${p.version + 1}` : 'Send it out'; const flip = (pid) => setOff(off.includes(pid) ? off.filter((o) => o !== pid) : [...off, pid]);
  const person = (y) => {
    const on = !off.includes(y.id); const [label, tone] = stateOf(y); const out = open === y.id;
    return (
      <View key={y.id} style={s.row}>
        <View style={s.line}>
          {boss && <Pressable accessibilityRole="checkbox" accessibilityLabel={`Send it to ${y.name}`} accessibilityState={{ checked: on }} aria-checked={on} hitSlop={6} onPress={() => flip(y.id)} style={[s.tick, on && { backgroundColor: c.gold, borderColor: c.gold }]}>{on && <Icon name="done" size={15} color={c.goldInk} />}</Pressable>}
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: out }} aria-expanded={out} onPress={() => setOpen(out ? null : y.id)} style={s.who}><View style={{ flex: 1, minWidth: 0 }}><T kind="strong">{y.name}</T><T kind="small">{[y.role, y.call != null && clock(y.call)].filter(Boolean).join(', ')}</T></View><Tag tone={tone}>{label}</Tag></Pressable>
        </View>
        {y.declined && <T kind="small" color={c.bad} style={s.under}>"{y.declined.reason}" {when(y.declined.at)}</T>}{y.why ? <T kind="small" color={AMBER} style={s.under}>{y.why}{p.emailReady ? '' : ' They still get a link you can pass on.'}</T> : null}
        {out && <View style={s.under}>{[y.email, y.phone, y.minor && `Under 18. Their guardian is ${[y.guardian?.name, y.guardian?.email].filter(Boolean).join(', ') || 'not filled in'}.`, y.sentAt && `Version ${y.version} sent ${when(y.sentAt)}`, y.opened && `Opened ${when(y.opened)}`, y.confirmed && `Confirmed ${when(y.confirmed)}`].filter(Boolean).map((l) => <T key={l} kind="small" selectable>{l}</T>)}</View>}
      </View>
    );
  };
  return (
    <View style={{ gap: 18, marginTop: 6 }}>
      <T kind="small">{p.published ? `Version ${p.version} went out ${when(p.publishedAt)}. ${p.list.filter((y) => y.opened).length} opened it and ${p.list.filter((y) => y.confirmed).length} confirmed.` : 'Nothing has gone out for this day yet.'}{p.emailReady ? '' : ' Email is off, so you get everyone\'s link to pass on yourself.'}</T>
      {no.length > 0 && <View style={[s.box, { borderColor: c.bad }]}><T kind="strong" color={c.bad}>{no.length === 1 ? `${no[0].name} can't make it` : `${no.length} people can't make it`}</T>{no.length > 1 && <T>{no.map((y) => y.name).join(', ')}</T>}</View>}
      {stops.length > 0 && <View style={[s.box, { borderColor: AMBER }]}><T kind="strong">Before it can go out</T>{stops.map((m) => <View key={m.text} style={s.need}><T style={{ flex: 1 }}>{m.text}</T>{x.canEdit && <Btn small accessibilityLabel={`Fix: ${m.text}`} onPress={() => go(m.step)}>Fix it</Btn>}</View>)}</View>}
      {soft.length > 0 && <Fold title="Worth a look" lead={soft.map((m) => m.text).join(' ')}><View style={{ gap: 4 }}>{soft.map((m) => <View key={m.text} style={s.need}><T style={{ flex: 1 }}>{m.text}</T>{x.canEdit && <Btn small quiet accessibilityLabel={`Look at: ${m.text}`} onPress={() => go(m.step)}>Look</Btn>}</View>)}</View></Fold>}
      {p.published && p.changes.length > 0 && <View style={s.box}><T kind="strong">Changed since version {p.version}</T>{p.changes.map((y) => <T key={y.text + (y.who ?? '')}>{y.who ? `${p.list.find((z) => z.id === y.who)?.name ?? 'Someone'}: ${y.text}` : y.text}</T>)}
        {p.canFix && boss && ask !== 'fix' && <><T kind="small">Nobody has to do anything about this, so you can fix it on the sheet they already have.</T><Btn small onPress={() => setAsk('fix')}>Fix it without a new version</Btn></>}
        {ask === 'fix' && <Ask title={`Fix version ${p.version} as it is?`} yes="Fix it" busy={a.busy} onNo={() => setAsk(null)} onYes={() => act(() => post(`/api/callsheets/${id}/fix`), 'Fixed. Everyone sees it on the link they have.')}><T kind="small">Nobody is told. Confirmations stay.</T></Ask>}</View>}
      {p.later && <View style={[s.box, { borderColor: p.later.problem ? c.bad : c.gold }]}><T kind="strong">{p.later.problem ? 'It didn\'t go out' : `Goes out ${when(p.later.at)}`}</T><T>{p.later.problem || (p.later.only ? `To ${many(p.later.only.length, 'person', 'people')}, as the sheet reads then.` : 'To everyone, as the sheet reads then.')}</T>{boss && <Btn small disabled={a.busy} onPress={() => act(() => del(`/api/callsheets/${id}/later`), 'It won\'t go out by itself any more.')}>{p.later.problem ? 'Clear this' : 'Don\'t send it'}</Btn>}</View>}

      <View><View style={[s.line, { justifyContent: 'space-between' }]}><T kind="h2" accessibilityRole="header">Who gets it</T>{boss && <Btn small quiet onPress={() => setOff(everyone ? p.list.map((y) => y.id) : [])}>{everyone ? 'Untick everyone' : 'Tick everyone'}</Btn>}</View>
        {KINDS.map(([k, l]) => { const list = p.list.filter((y) => y.kind === k).sort((m, n) => order(m) - order(n)); return list.length ? <View key={k} style={{ marginTop: 10 }}><Text style={s.kind}>{l}</Text>{list.map(person)}</View> : null; })}
        {p.idle.length > 0 && <T kind="small" style={{ marginTop: 10 }}>{STATUS.at(-1)[1]}: {p.idle.map((y) => y.name).join(', ')}.</T>}{p.waiting.length > 0 && <T kind="small" style={{ marginTop: 6 }}>Left off until they sign: {p.waiting.map((y) => y.name).join(', ')}.</T>}</View>

      {boss && !['send', 'later'].includes(ask) && <View style={{ gap: 8 }}>
        <Btn main disabled={a.busy || stops.length > 0 || !picked.length} onPress={() => { say(''); setAsk('send'); }}>{everyone ? word : `${word} to ${picked.length}`}</Btn>
        <View style={s.line}><Btn small disabled={a.busy} onPress={() => a.run(async () => { await saved(); setTrial(await post(`/api/callsheets/${id}/test`, { personId: picked[0]?.id })); })}>Try it on my phone</Btn>{p.emailReady && !p.later && <Btn small disabled={a.busy || stops.length > 0 || !picked.length} onPress={() => { setAt({ date: todayIs(), time: 18 * 60 }); setAsk('later'); }}>Send it later</Btn>}</View>
        {(unopened.length > 0 || unsure.length > 0) && <View style={s.line}>{unopened.length > 0 && <Btn small quiet disabled={a.busy} onPress={() => again('unopened')}>Remind {unopened.length} who haven't opened it</Btn>}{all.confirmOn && unsure.length > 0 && <Btn small quiet disabled={a.busy} onPress={() => again('unconfirmed')}>Remind {unsure.length} who haven't confirmed</Btn>}</View>}</View>}
      {ask === 'send' && <Ask title={`${word}?`} yes={a.busy ? 'Sending' : 'Send it'} no="Not yet" busy={a.busy} onNo={() => setAsk(null)} onYes={send}><T>It goes to {everyone ? `all ${picked.length}` : `${picked.length} of ${p.list.length}`}.{p.published ? ' Links they already have open the new version, and everyone confirms again.' : ''}{!everyone && p.published ? ' The others keep the link they have, which shows the new version too.' : ''}{all.smsOn ? ' Anyone who said yes to texts gets one too, once a text service is connected.' : ''}</T></Ask>}
      {ask === 'later' && <Ask title="When should it go out?" yes="Set it" busy={a.busy || !at.date} onNo={() => setAsk(null)} onYes={later}><View style={{ flexDirection: 'row', gap: 10 }}><DayField label="Day" value={at.date} onChange={(date) => setAt({ ...at, date })} style={{ flex: 1.2, marginTop: 0 }} /><TimeField label="Time" value={at.time} near={18 * 60} onChange={(time) => time != null && setAt({ ...at, time })} style={{ flex: 1, marginTop: 0 }} /></View><T kind="small">In your own time. It checks for new mail to send every ten minutes, so it can be a little after.</T></Ask>}
      {said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error || saveError || r.error} />
      {p.left > 0 && !a.busy && boss && <View style={s.box}><T>{many(p.left, 'email')} still waiting to go.</T><Btn small onPress={() => a.run(async () => { const o = await post(`/api/callsheets/${id}/send-rest`); await done(o.left ? `${o.left} still to go.` : 'All of them went.'); })}>Send the rest now</Btn></View>}
      {links.map((l) => <LinkRow key={l.link} {...l} />)}
      {all.smsOn && boss && <Texts id={id} version={all.sheet.version} />}
      {trial && <Trial {...trial} onClose={() => setTrial(null)} />}
    </View>
  );
}
/** The sheet as it reads now, on the producer's own phone, as one person on it will see it. */
function Trial({ link, name, onClose }) {
  const router = useRouter();
  return <Pop pad title="Try it on your phone" onClose={onClose}><View style={{ gap: 12 }}><SendLink intro={`Open this on your phone to see it the way ${name} will. It works for a day, and it never counts as opened or confirmed.`} link={link} />{PREVIEW && <Btn small onPress={() => { onClose(); router.push(`/c/${link.split('/').pop()}`); }}>Open it here</Btn>}</View></Pop>;
}
const s = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, box: { gap: 8, padding: 12, borderWidth: 1, borderColor: c.line, borderRadius: 6, backgroundColor: c.head }, need: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  row: { borderBottomWidth: 1, borderBottomColor: c.soft }, who: { flexGrow: 1, flexShrink: 1, flexBasis: 180, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingVertical: 6 }, under: { paddingLeft: 34, paddingBottom: 8, gap: 2 },
  tick: { width: 24, height: 24, borderRadius: 4, borderWidth: 1.5, borderColor: c.faint, alignItems: 'center', justifyContent: 'center' }, kind: { fontFamily: f.mid, fontSize: 13, color: c.muted },
});
