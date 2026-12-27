// The panel beside Chain of Title: one person's agreement and what to fix on it, a right or release, or one of the studio's templates.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { del, patch, post } from '../lib/api';
import { agreementState, canFill, fromTemplate, itemDraft, jobOf, LEVELS, ranked, waitingFor } from '../lib/cot';
import { useAction } from '../lib/hooks';
import { useKept } from '../lib/project';
import { day } from '../lib/schedule';
import { c } from '../theme';
import { Agreement, Section, Tag } from './CastParts';
import { OpenLink } from './Cot';
import { Ask } from './DayExtras';
import { Check, DayField, Pick } from './forms';
import { Btn, ErrorNote, Fact, Field, Loading, T } from './ui';

export const cotTitle = (o) => (o.kind === 'person' ? o.name : o.id === 'new-right' ? 'New right or release' : o.id === 'new-template' ? 'New template' : o.kind === 'item' ? 'Right or release' : 'Template');
export default function CotCard({ x, open }) {
  const d = x.work.data; if (!d) return <Loading />;
  const found = { person: d.people, item: d.items, template: d.templates }[open.kind].find((z) => z.id === open.id);
  if (!found && !String(open.id).startsWith('new-')) return x.work.loading ? <Loading /> : <T>That isn't here any more.</T>;
  if (open.kind === 'person') return <Person x={x} d={d} p={found} />;
  return open.kind === 'item' ? <Item x={x} d={d} item={found} /> : <Template x={x} d={d} t={found} />;
}

function Person({ x, d, p }) {
  const { isProducer, project, changed } = x; const a = useAction(); const [word, tone] = agreementState(p);
  const act = (path, body) => a.run(async () => { await post(`/api/projects/${project.id}/cot/${path}`, { personId: p.id, ...body }); changed(); });
  const wait = waitingFor(p); const signed = p.stage !== 'not_signed';
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 4 }}><T kind="small">{jobOf(p)}</T><Tag tone={tone}>{word}</Tag>{wait ? <T>{wait}</T> : null}</View>
      <View>
        {ranked(p).map((i) => <Issue key={i.key} i={i} fill={isProducer && canFill(p, i)} may={isProducer} busy={a.busy} onFill={() => act('fix', { fields: { [i.fix.field]: true } })} onCheck={(reason) => act('override', { key: i.key, reason })} onUndo={() => act('override', { key: i.key, remove: true })} />)}
        {!p.issues.length && <T color={c.ok}>Nothing to fix.</T>}
        <ErrorNote error={a.error} />
      </View>
      {signed && p.issues.some((i) => i.fix) && <T kind="small">They've signed, so the deal memo is part of the agreement now. A change needs their acceptance.</T>}
      {x.has('cast') && <Btn onPress={() => x.go('cast', { id: p.id })}>{signed ? 'Open their card' : 'Open their deal memo'}</Btn>}
      <Section title="Agreement"><Agreement document={d.documents[p.kind]} signatures={p.signatures} /></Section>
    </View>
  );
}

function Issue({ i, fill, may, busy, onFill, onCheck, onUndo }) {
  const [why, setWhy] = useState(null); const [level, tone] = LEVELS[i.level];
  if (i.overridden) return (
    <View style={s.issue}><Tag>Marked as checked</Tag><T color={c.muted}>{i.text}</T><T kind="small">{i.overridden.by || 'A producer'}: "{i.overridden.reason}"</T>{may && <Btn small quiet style={s.pull} disabled={busy} onPress={onUndo}>Undo</Btn>}</View>
  );
  return (
    <View style={s.issue}>
      <Tag tone={tone}>{level}</Tag><T>{i.text}</T>
      {fill && <View style={{ gap: 4, marginTop: 4 }}><Btn small disabled={busy} onPress={onFill}>{`Fill in "${i.fix.value}"`}</Btn><T kind="small">From {i.fix.source}.</T></View>}
      {may && i.overridable && i.level !== 'info' && why === null && <Btn small quiet style={s.pull} onPress={() => setWhy('')}>Mark as checked</Btn>}
      {why !== null && <View><Field label="Why it's OK. This stays on the record." value={why} onChangeText={setWhy} maxLength={300} style={{ marginTop: 6 }} /><View style={[s.line, { marginTop: 8 }]}><Btn small main disabled={busy || why.trim().length < 4} onPress={() => onCheck(why.trim())}>Mark as checked</Btn><Btn small quiet onPress={() => setWhy(null)}>Cancel</Btn></View></View>}
    </View>
  );
}

function Remove({ what, ask, yes, note, busy, onYes }) {
  const [sure, setSure] = useState(false);
  return sure ? <Ask title={ask} yes={yes} no="Keep it" busy={busy} onNo={() => setSure(false)} onYes={onYes}>{note ? <T kind="small">{note}</T> : null}</Ask> : <Btn small quiet style={s.pull} onPress={() => setSure(true)}>{what}</Btn>;
}

function Item({ x, d, item }) {
  const { canEdit, isProducer, project, changed, card } = x; const a = useAction(); const [said, say] = useState(''); const [v, set, clear] = useKept(x, `right:${item?.id ?? project.id}`, null); const now = v ?? itemDraft(item);
  const put1 = (p) => { say(''); set({ ...now, ...p }); }; const box = (k, label, p) => <Field label={label} value={now[k]} onChangeText={(t) => put1({ [k]: t })} {...p} />; const from = d.templates.find((t) => t.id === now.templateId);
  if (!canEdit) return <View><T kind="h2">{item.title}</T><Fact k="Kind" v={d.categories[item.category]} /><Fact k="Granted by" v={item.party} /><Fact k="Status" v={d.statuses[item.status]} /><Fact k="Signed" v={day(item.signed_on)} /><Fact k="Expires" v={day(item.expires_on)} /><Fact k="Terms" v={item.terms} /><Fact k="Note" v={item.note} /><OpenLink link={item.link}>Open the signed copy</OpenLink></View>;
  const save = () => a.run(async () => {
    const { templateId, ...body } = now;
    if (item) { await patch(`/api/cot/items/${item.id}`, body); clear(); say('Saved.'); } else { const r = await post(`/api/projects/${project.id}/cot/items`, { ...body, templateId }); clear(); card.show({ kind: 'item', id: r.id }); }
    changed();
  });
  return (
    <View style={{ gap: 18 }}>
      <View>
        {!item && d.templates.length > 0 && <Pick label="Start from a studio template" value={now.templateId} options={[['', 'No template'], ...d.templates.map((t) => [t.id, t.name])]} onChange={(id) => { say(''); set(fromTemplate(now, d.templates.find((t) => t.id === id))); }} style={{ marginTop: 0 }} />}
        {from?.link ? <View style={{ gap: 6, marginTop: 8 }}><T kind="small">Fill it in and get it signed, then link the signed copy below.</T><OpenLink link={from.link}>Open the template</OpenLink></View> : null}
        {box('title', 'What it covers', { maxLength: 160, placeholder: 'Diner location release' })}
        <Pick label="Kind" value={now.category} options={Object.entries(d.categories)} onChange={(category) => put1({ category })} />
        {box('party', 'Who grants it', { maxLength: 160, placeholder: 'The owner, the band, the writer' })}
        <Pick label="Status" value={now.status} options={Object.entries(d.statuses)} onChange={(status) => put1({ status })} />
        <View style={s.two}><DayField label="Signed on" value={now.signedOn} onChange={(signedOn) => put1({ signedOn })} style={s.half} /><DayField label="Expires, if it does" value={now.expiresOn} onChange={(expiresOn) => put1({ expiresOn })} style={s.half} /></View>
        {(now.signedOn || now.expiresOn) && <View style={s.line}>{now.signedOn ? <Btn small quiet style={s.pull} onPress={() => put1({ signedOn: '' })}>Clear signed day</Btn> : null}{now.expiresOn ? <Btn small quiet style={!now.signedOn && s.pull} onPress={() => put1({ expiresOn: '' })}>Clear expiry</Btn> : null}</View>}
        {box('terms', 'Terms', { maxLength: 500, placeholder: 'Territory, length, media, fee' })}
        {box('link', 'Link to the signed copy', { maxLength: 1000, placeholder: 'https://', autoCapitalize: 'none', autoCorrect: false, keyboardType: 'url', hint: 'A Google Drive or Dropbox link works.' })}
        {box('note', 'Note', { maxLength: 500 })}
        <ErrorNote error={a.error} />{said ? <T color={c.ok} accessibilityLiveRegion="polite" style={{ marginTop: 10 }}>{said}</T> : null}
        <View style={[s.line, { marginTop: 14 }]}><Btn main disabled={!v || a.busy || now.title.trim().length < 2} onPress={save}>{item ? 'Save changes' : 'Add it'}</Btn></View>
      </View>
      {item && <OpenLink link={item.link}>Open the signed copy</OpenLink>}
      {item && isProducer && <Remove what="Take this off the list" ask={`Take "${item.title}" off the list?`} yes="Take it off" note="The signed copy itself isn't touched." busy={a.busy} onYes={() => a.run(async () => { await del(`/api/cot/items/${item.id}`); clear(); card.show(null); changed(); })} />}
    </View>
  );
}

const BLANK = { name: '', category: 'location', link: '', lawyerApproved: false, note: '' };
function Template({ x, d, t }) {
  const { project, isProducer, changed, card } = x; const a = useAction(); const [v, set, clear] = useKept(x, `template:${project.id}`, null); const now = v ?? BLANK; const box = (k, label, p) => <Field label={label} value={now[k]} onChangeText={(w) => set({ ...now, [k]: w })} {...p} />;
  if (t) return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 4 }}><T kind="h2">{t.name}</T><T kind="small">{d.categories[t.category]}</T><Tag tone={t.lawyer_approved ? 'ok' : 'warn'}>{t.lawyer_approved ? 'Lawyer-approved' : 'Not marked as lawyer-approved'}</Tag>{t.note ? <T>{t.note}</T> : null}</View>
      <OpenLink link={t.link}>Open the document</OpenLink><ErrorNote error={a.error} />
      {isProducer && <Remove what="Remove this template" ask={`Remove "${t.name}"?`} yes="Remove it" note="It goes for every project in the studio. Rights that started from it stay." busy={a.busy} onYes={() => a.run(async () => { await del(`/api/cot/templates/${t.id}`); card.show(null); changed(); })} />}
    </View>
  );
  return (
    <View>
      {box('name', 'Name', { maxLength: 120, placeholder: 'Location release (our lawyer, 2026)', style: { marginTop: 0 } })}
      <Pick label="Kind" value={now.category} options={Object.entries(d.categories)} onChange={(category) => set({ ...now, category })} />
      {box('link', 'Link to the document', { maxLength: 1000, placeholder: 'https://', autoCapitalize: 'none', autoCorrect: false, keyboardType: 'url' })}
      <View style={{ marginTop: 8 }}><Check label="A lawyer approved this document" on={now.lawyerApproved} onChange={(lawyerApproved) => set({ ...now, lawyerApproved })} /></View>
      {box('note', 'Note', { maxLength: 300 })}<ErrorNote error={a.error} />
      <Btn main style={{ marginTop: 14 }} disabled={a.busy || now.name.trim().length < 2} onPress={() => a.run(async () => { const r = await post(`/api/projects/${project.id}/cot/templates`, now); clear(); card.show({ kind: 'template', id: r.id }); changed(); })}>Add the template</Btn>
    </View>
  );
}
const s = StyleSheet.create({ line: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, two: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10 }, half: { flexGrow: 1, flexBasis: 140 }, pull: { marginLeft: -12 }, issue: { gap: 4, paddingVertical: 12, borderTopWidth: 1, borderTopColor: c.soft } });
