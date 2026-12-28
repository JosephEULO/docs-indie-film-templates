// Sending a call sheet out, and seeing who has opened it and who has confirmed. Everyone gets a link of their own.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { post, PREVIEW } from '../lib/api';
import { gotIt, many, when } from '../lib/calls';
import { useAction, useDraft } from '../lib/hooks';
import { c } from '../theme';
import { passOn, Tag } from './CastParts';
import { Ask, Texts, useAddon } from './DayExtras';
import { Btn, ErrorNote, T } from './ui';

const KIND = { publish: 'Sent', resend_unopened: 'Sent again, not opened', resend_unconfirmed: 'Sent again, not confirmed', text: 'Texted' }; const BY = { email: ' by email', link: ' as a link to pass on', text: '' };

export default function DaySend({ x, id, d, all }) {
  const a = useAction(); const [ask, setAsk] = useState(null); const [links, setLinks] = useState([]); const [said, say] = useState(''); const [open, setOpen] = useState(null); const { saveError } = useDraft(d);
  const { sheet, cast, crew, team, waiting, recipients, emailReady, confirmOn, smsOn } = all; const out = sheet.version > 0; const track = useAddon(confirmOn && out ? `/api/callsheets/${id}/confirmations` : null, [id, sheet.version, confirmOn]); const seen = track.data?.recipients ?? [];
  const groups = [['Cast', cast.map((p) => [p.id, p.name, p.character])], ['Crew', crew.map((p) => [p.id, p.name, p.role])], ['Studio team', team.map((p) => [`team:${p.id}`, p.name, p.title])]].filter(([, l]) => l.length);
  const unopened = seen.filter((p) => !p.firstViewedAt); const unsure = seen.filter((p) => !p.confirmedAt); const whom = ask === 'unopened' ? unopened : unsure;
  const publish = () => a.run(async () => { await d.save(); if (d.get().saveError) throw d.get().saveError; const o = await post(`/api/callsheets/${id}/publish`); setAsk(null); setLinks(o.links ?? []); say(`${o.emailed ? `Sent to ${many(o.sent, 'person', 'people')}.` : `Ready. Pass on the ${many(o.links?.length ?? 0, 'link')} below.`}${o.texts?.queued ? ` ${o.texts.providerReady ? `${o.texts.sent} texted.` : `${many(o.texts.queued, 'text')} waiting for a text service.`}` : ''}`); await d.reload(); x.changed(); });
  const again = () => a.run(async () => { const o = await post(`/api/callsheets/${id}/resend`, { who: ask }); setAsk(null); setLinks(o.links ?? []); say(!o.resent ? 'There was no one left to send it to.' : o.emailed ? `Sent again to ${many(o.resent, 'person', 'people')}.` : `Pass on the ${many(o.resent, 'new link')} below.`); track.reload(); });
  const row = ([pid, name, as]) => {
    const p = seen.find((z) => z.personId === pid); const state = gotIt(p ? { version: p.version, first_viewed_at: p.firstViewedAt, view_count: p.viewCount, confirmed_at: p.confirmedAt } : recipients.find((z) => z.person_id === pid)); const on = open === pid;
    return (
      <View key={pid} style={s.row}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: on, disabled: !p }} aria-expanded={p ? on : undefined} disabled={!p} onPress={() => setOpen(on ? null : pid)} style={s.who}><View style={{ flex: 1 }}><T kind="strong">{name}</T><T kind="small">{as}</T></View>{state ? <Tag tone={state[1]}>{state[0]}</Tag> : <T kind="small">Not sent yet</T>}</Pressable>
        {on && p && <View style={{ paddingBottom: 8 }}>{[...p.sends.map((z) => `${KIND[z.kind]}${BY[z.channel]}, version ${z.version}, ${when(z.at)}`), p.firstViewedAt && `First opened ${when(p.firstViewedAt)}`, p.confirmedAt && `Confirmed ${when(p.confirmedAt)}`].filter(Boolean).map((l, i) => <T key={i} kind="small">{l}</T>)}</View>}
      </View>
    );
  };
  return (
    <View style={{ marginTop: 4 }}>
      <T kind="small">{out ? `Version ${sheet.version} went out ${when(sheet.publishedAt)}.${track.data ? ` ${track.data.counts.opened} of ${track.data.counts.total} opened it and ${track.data.counts.confirmed} confirmed.` : ''}` : 'Nothing has gone out for this day yet.'} {emailReady ? '' : 'Email is off, so you get everyone\'s link to pass on yourself.'}</T>
      {groups.map(([label, list]) => <View key={label} style={{ marginTop: 18 }}><T kind="h2" accessibilityRole="header">{label}</T>{list.map(row)}</View>)}
      {!cast.length && !crew.length && <T style={{ marginTop: 14 }}>No one has signed yet, so only the studio team would get it.</T>}
      {waiting.length > 0 && <T kind="small" style={{ marginTop: 12 }}>Left off until they sign: {waiting.map((w) => w.name).join(', ')}.</T>}
      {x.isProducer && ask !== 'send' && <Btn main={!out} style={{ marginTop: 18 }} disabled={a.busy} onPress={() => { say(''); setAsk('send'); }}>{out ? 'Send a new version' : 'Send it out'}</Btn>}
      {ask === 'send' && <Ask title="Ready to send?" yes={a.busy ? 'Sending' : 'Send it'} no="Not yet" busy={a.busy} onNo={() => setAsk(null)} onYes={publish}><T>Version {sheet.version + 1} goes to {cast.length + crew.length} signed cast and crew and {team.length} on the studio team.{waiting.length ? ` ${waiting.length} not signed yet ${waiting.length === 1 ? 'is' : 'are'} left off.` : ''}{out ? ' Links they already have open the new version.' : ''}{smsOn ? ' Anyone who said yes to texts also gets one.' : ''}</T></Ask>}
      {x.isProducer && track.data && ask !== 'send' && (unopened.length > 0 || unsure.length > 0) && !['unopened', 'unconfirmed'].includes(ask) && <View style={{ gap: 8, marginTop: 14 }}>{unopened.length > 0 && <Btn small onPress={() => { say(''); setAsk('unopened'); }}>Remind {unopened.length} who haven't opened it</Btn>}{unsure.length > 0 && <Btn small onPress={() => { say(''); setAsk('unconfirmed'); }}>Remind {unsure.length} who haven't confirmed</Btn>}</View>}
      {['unopened', 'unconfirmed'].includes(ask) && <Ask title="Send it again?" yes="Send again" busy={a.busy} onNo={() => setAsk(null)} onYes={again}><T>{whom.map((p) => p.name).join(', ')} {whom.length === 1 ? 'gets' : 'each get'} a new link to version {sheet.version}. Links they already have keep working.</T></Ask>}
      {said ? <T color={c.ok} accessibilityLiveRegion="polite" style={{ marginTop: 12 }}>{said}</T> : null}<ErrorNote error={a.error || saveError || track.error} />
      {links.map((l) => <LinkRow key={l.link} {...l} />)}
      {smsOn && x.isProducer && <Texts id={id} version={sheet.version} />}
    </View>
  );
}

export function LinkRow({ name, link }) {
  const [said, say] = useState(''); const router = useRouter();
  return (
    <View style={s.link}><T kind="strong">{name}</T><T kind="small" selectable numberOfLines={1}>{link}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}><Btn small accessibilityLabel={`Pass on ${name}'s link`} onPress={async () => say(await passOn(link))}>Pass on the link</Btn>{PREVIEW && <Btn small quiet accessibilityLabel={`Open it as ${name}`} onPress={() => router.push(`/c/${link.split('/').pop()}`)}>Open it as {name.split(' ')[0]}</Btn>}{said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}</View></View>
  );
}
const s = StyleSheet.create({
  row: { borderBottomWidth: 1, borderBottomColor: c.soft }, who: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingVertical: 6 },
  link: { gap: 6, padding: 12, marginTop: 10, borderWidth: 1, borderColor: c.line, borderRadius: 6 },
});
