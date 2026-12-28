// Chain of Title: does the film own what it needs? Every agreement checked, outside rights and releases, the details every memo shares,
// the studio's own templates, and a packet to print. The agreements stay the lawyer-approved originals, word for word. A tap opens the panel.
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { getFile, post, PREVIEW, put } from '../lib/api';
import { agreementState, jobOf, leadLine, nameOf, packetBlocks, readiness, rightState, VIEWS } from '../lib/cot';
import { useAction } from '../lib/hooks';
import { pageHtml } from '../lib/paperHtml';
import { printPage } from '../lib/print';
import { useKept } from '../lib/project';
import { saveFile } from '../lib/saveFile';
import { day } from '../lib/schedule';
import { c } from '../theme';
import { Agreement, Tag } from './CastParts';
import Paper from './Paper';
import { Avatar, Btn, Choice, ErrorNote, Field, Loading, T } from './ui';

const TONE = { ok: c.ok, warn: '#f2b66a', bad: c.bad, info: '#9cc3d1' };
/** One piece for each agreement or right, in the colour of where it stands. */
const Pieces = ({ label, tones, done }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
    <T kind="small" style={{ width: 84 }}>{label}</T>
    <View accessible accessibilityRole="image" accessibilityLabel={`${label}: ${done} of ${tones.length} clear`} style={{ flex: 1, flexDirection: 'row', gap: 2 }}>{tones.length ? tones.map((t, i) => <View key={i} style={{ flex: 1, height: 8, backgroundColor: TONE[t] ?? c.line }} />) : <View style={{ flex: 1, height: 8, backgroundColor: c.line }} />}</View>
    <T kind="small" style={{ minWidth: 40, textAlign: 'right' }}>{done} of {tones.length}</T>
  </View>
);

export default function Cot({ x }) {
  const { project, card, work, kept } = x; const spot = `cot:${project.id}`; const [room, setRoom] = useState(0); const [view, setView] = useState(kept[spot] ?? 'agreements');
  if (!work.data) return work.error ? <><ErrorNote error={work.error} /><Btn onPress={work.reload}>Try again</Btn></> : <Loading />;
  const d = work.data; const { summary } = d; const View1 = { agreements: Agreements, rights: Rights, details: Details, templates: Templates, packet: Packet }[view];
  const go = (v) => { kept[spot] = v; setView(v); card.show(null); };
  return (
    <View key="cot" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ gap: 20, maxWidth: 980 }}>
      <View style={{ gap: 10 }}>
        <T kind="title" accessibilityRole="header">Chain of Title</T>
        <View style={{ gap: 4 }}><Tag tone={summary.readyForDelivery ? 'ok' : 'warn'}>{summary.readyForDelivery ? 'Ready for delivery' : 'Not ready for delivery yet'}</Tag><T>{readiness(summary)}</T></View>
        <View style={{ gap: 6, maxWidth: 560 }}><Pieces label="Agreements" done={summary.clear} tones={d.people.map((p) => agreementState(p)[1])} /><Pieces label="Rights" done={summary.items - summary.openItems} tones={Object.keys(d.categories).flatMap((k) => d.items.filter((i) => i.category === k)).map((i) => rightState(i, d.statuses)[1])} /></View>
      </View>
      <View style={{ alignSelf: 'flex-start', maxWidth: '100%' }}><Choice wrap label="Part of Chain of Title" options={VIEWS} value={view} onChange={go} /></View>
      <ErrorNote error={work.error} />
      <View1 x={x} d={d} roomy={room >= 620} />
    </View>
  );
}

const Row = ({ on, onPress, top, children }) => <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={({ hovered }) => [s.row, top && { alignItems: 'flex-start' }, on ? { backgroundColor: c.goldWash } : hovered && { backgroundColor: c.head }]}>{children}</Pressable>;

function Agreements({ x, d, roomy }) {
  const { isProducer, card, project, changed } = x; const a = useAction(); const [said, say] = useState(''); const n = d.summary.fixes;
  const all = () => a.run(async () => { const o = await post(`/api/projects/${project.id}/cot/fix`, { all: true }); say(`Filled in for ${o.changed.map((p) => p.person).join(', ')}.`); changed(); });
  return (
    <View style={{ gap: 12 }}>
      <T kind="small" style={{ maxWidth: 640 }}>Each one is checked against the lawyer-approved original. A deal memo with something that must be fixed doesn't go out.</T>
      {isProducer && n > 0 && <Btn main disabled={a.busy} onPress={all}>Fill in {n} suggested {n === 1 ? 'blank' : 'blanks'}</Btn>}
      {said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error} />
      {!d.people.length && <View style={{ gap: 6, maxWidth: 480 }}><T kind="h2">No agreements yet</T><T>Add your cast and crew first. Each person's agreement shows up here as soon as they're on the project.</T></View>}
      <View>{d.people.map((p) => {
        const [word, tone] = agreementState(p);
        return (
          <Row key={p.id} top={!roomy} on={card.open?.id === p.id} onPress={() => card.show({ kind: 'person', id: p.id, name: nameOf(p) })}>
            <Avatar name={nameOf(p)} size={38} />
            <View style={{ flex: 1, minWidth: 0 }}><T kind="strong">{nameOf(p)}</T><T kind="small">{jobOf(p)}</T>{!roomy && <View style={{ gap: 2, marginTop: 5 }}><Tag tone={tone}>{word}</Tag><T kind="small" numberOfLines={2}>{leadLine(p)}</T></View>}</View>
            {roomy && <View style={{ flex: 1.5, minWidth: 0 }}><Tag tone={tone}>{word}</Tag><T kind="small" numberOfLines={2}>{leadLine(p)}</T></View>}
          </Row>
        );
      })}</View>
    </View>
  );
}

function Rights({ x, d, roomy }) {
  const { canEdit, card } = x; const kinds = Object.keys(d.categories).filter((k) => d.items.some((i) => i.category === k));
  return (
    <View style={{ gap: 16 }}>
      <T kind="small" style={{ maxWidth: 640 }}>Everything the film needs besides cast and crew: the script, music, locations, artwork on camera, archival footage and insurance.</T>
      {canEdit && <Btn main={!d.items.length} onPress={() => card.show({ kind: 'item', id: 'new-right' })}>Add a right or release</Btn>}
      {!d.items.length && <View style={{ gap: 6, maxWidth: 480 }}><T kind="h2">Nothing listed yet</T><T>Start with the script rights, then any music and locations.</T></View>}
      {kinds.map((k) => (
        <View key={k}><T kind="h2" accessibilityRole="header" style={{ marginBottom: 4 }}>{d.categories[k]}</T>
          {d.items.filter((i) => i.category === k).map((i) => {
            const [word, tone] = rightState(i, d.statuses); const dates = [i.signed_on && `${{ received: 'Received', requested: 'Sent' }[i.status] ?? 'Signed'} ${day(i.signed_on)}`, i.expires_on && `${i.expired ? 'Expired' : 'Expires'} ${day(i.expires_on)}`].filter(Boolean).join('. ');
            const state = <><Tag tone={tone}>{word}</Tag>{dates ? <T kind="small" color={i.expired ? c.bad : i.expiringSoon ? TONE.warn : undefined}>{dates}</T> : null}</>;
            return (
              <Row key={i.id} on={card.open?.id === i.id} onPress={() => card.show({ kind: 'item', id: i.id })}>
                <View style={{ flex: 1.5, minWidth: 0 }}><T kind="strong">{i.title}</T><T kind="small">{[i.party, i.terms].filter(Boolean).join('. ')}</T>{!roomy && <View style={{ gap: 2, marginTop: 5 }}>{state}</View>}</View>{roomy && <View style={{ flex: 1 }}>{state}</View>}
              </Row>
            );
          })}</View>
      ))}
    </View>
  );
}

function Details({ x, d, roomy }) {
  const { isProducer, project, changed } = x; const a = useAction(); const [said, say] = useState(''); const [v, set, clear] = useKept(x, `cot-details:${project.id}`, null); const now = v ?? d.defaults;
  const save = () => a.run(async () => { await put(`/api/projects/${project.id}/cot/defaults`, { defaults: now }); clear(); say('Saved.'); changed(); });
  return (
    <View style={{ gap: 14 }}>
      <T kind="small" style={{ maxWidth: 640 }}>Enter these once. New cast and crew start with them on their deal memo, and they're suggested wherever a memo is missing one. They only fill in blanks. The agreements' wording never changes.</T>
      <View style={{ flexDirection: roomy ? 'row' : 'column', flexWrap: roomy ? 'wrap' : 'nowrap', columnGap: 16, maxWidth: 760 }}>
        {d.defaultFields.map(([k, label]) => <Field key={k} label={label} editable={isProducer} keyboardType={k === 'terminationDays' ? 'number-pad' : undefined} value={String(now[k] ?? '')} onChangeText={(t) => { say(''); set({ ...now, [k]: k === 'terminationDays' ? t.replace(/\D/g, '') : t }); }} maxLength={k === 'locations' ? 300 : 200} style={roomy && { width: '47%', flexGrow: 1 }} />)}
      </View>
      {isProducer && <Btn main disabled={!v || a.busy} onPress={save}>Save the details</Btn>}
      {said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error} />
    </View>
  );
}

function Templates({ x, d }) {
  const { isProducer, card } = x;
  return (
    <View style={{ gap: 22 }}>
      <View style={{ gap: 12 }}>
        <View><T kind="h2" accessibilityRole="header">Your studio's own</T><T kind="small" style={{ maxWidth: 640 }}>Location, appearance and music releases, ideally ones your lawyer has approved. Every project in this studio can start from them. The app doesn't write release wording.</T></View>
        <View>{d.templates.map((t) => <Row key={t.id} on={card.open?.id === t.id} onPress={() => card.show({ kind: 'template', id: t.id })}><View style={{ flex: 1, minWidth: 0 }}><T kind="strong">{t.name}</T><T kind="small">{d.categories[t.category]}</T></View><Tag tone={t.lawyer_approved ? 'ok' : 'warn'}>{t.lawyer_approved ? 'Lawyer-approved' : 'Not checked'}</Tag></Row>)}</View>
        {!d.templates.length && <T>None yet.</T>}
        {isProducer && <Btn onPress={() => card.show({ kind: 'template', id: 'new-template' })}>Add a template</Btn>}
      </View>
      <View style={{ gap: 16, maxWidth: 640 }}>
        <View><T kind="h2" accessibilityRole="header">Built in</T><T kind="small">Cast and crew sign these. They're lawyer-approved and used word for word.</T></View>
        {Object.values(d.documents).map((o) => <Agreement key={o.key} document={o} />)}
      </View>
    </View>
  );
}

function Packet({ x, d }) {
  const a = useAction(); const [said, say] = useState(''); const blocks = packetBlocks(d);
  const print = () => (PREVIEW ? say('In the real app, this opens the print window, where you can also save a PDF.') : a.run(() => printPage(pageHtml(`${d.project.title}, Chain of Title`, blocks))));
  const sheet = () => (PREVIEW ? say('In the real app, this saves the same list as a spreadsheet.') : a.run(async () => { const f = await getFile(`/api/projects/${x.project.id}/cot/packet.csv`); say(await saveFile(f.name ?? 'chain-of-title.csv', f.text)); }));
  return (
    <View style={{ gap: 14 }}>
      <T kind="small" style={{ maxWidth: 640 }}>Everything in one place for a distributor, a festival or an insurer.</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><Btn main disabled={a.busy} onPress={print}>Print or save as a PDF</Btn><Btn disabled={a.busy} onPress={sheet}>Save as a spreadsheet</Btn></View>
      {said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error} />
      <Paper blocks={blocks} label="Chain of Title packet" />
    </View>
  );
}

/** A link someone saved to a signed copy or a document. Only a full https:// address is ever opened. */
export function OpenLink({ link, children }) {
  const [said, say] = useState(false); if (!/^https:\/\//.test(link || '')) return null;
  return <View style={{ gap: 4 }}><Btn small accessibilityRole="link" onPress={() => (PREVIEW ? say(true) : Linking.openURL(link))}>{children}</Btn>{said && <T kind="small" accessibilityLiveRegion="polite">In the real app, this opens the document.</T>}</View>;
}
const s = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 62, paddingVertical: 11, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: c.soft } });
