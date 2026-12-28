// Call Sheets: one for each shoot day. The sheet itself sits in the middle, the way a viewer does, and what fills it in is in the panel
// beside it. On a phone the two take turns.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { get, post, PREVIEW } from '../lib/api';
import { clock, many } from '../lib/calls';
import { asTyped, dayOf } from '../lib/day';
import { savedWord } from '../lib/draft';
import { useAction, useDraft, useLayout, useLoad } from '../lib/hooks';
import { reportBlocks, sheetBlocks } from '../lib/paper';
import { pageHtml } from '../lib/paperHtml';
import { printPage } from '../lib/print';
import { day as dayText } from '../lib/schedule';
import { c, f } from '../theme';
import { Tag } from './CastParts';
import DayPanel from './DayPanel';
import { useAddon } from './DayExtras';
import { DayField, Pick, Pop } from './forms';
import Paper from './Paper';
import PhoneSheet from './PhoneSheet';
import { Btn, Choice, ErrorNote, Field, Loading, T } from './ui';

export default function Calls({ x }) {
  const { project, tick } = x; const { day } = useLocalSearchParams();
  const r = useLoad(() => get(`/api/projects/${project.id}/callsheets`).then((d) => d.sheets), [project.id, tick]);
  if (!r.data) return r.error ? <><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></> : <Loading />;
  return day ? <Day key={day} x={x} id={day} sheets={r.data} /> : <Days x={x} sheets={r.data} />;
}
const isOut = (s) => s.status === 'published';

function Days({ x, sheets }) {
  const { project, canEdit, modules, card } = x; const router = useRouter(); const a = useAction(); const on = modules.find((m) => m.id === 'cs_templates')?.on;
  const kits = useLoad(() => (on && canEdit ? get(`/api/projects/${project.id}/cs-templates`).then((d) => d.templates, () => []) : Promise.resolve([])), [project.id, on, canEdit]);
  const plus = canEdit && modules.find((m) => m.id === 'cs_plus')?.on; const others = useAddon(plus ? `/api/projects/${project.id}/shoot-days` : null, [project.id, plus, sheets.length]).data?.days ?? []; const [copy, setCopy] = useState(null);
  useEffect(() => { card.show(null); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const go = (id) => router.push(`${x.to('calls')}?day=${id}`); const make = (path, body) => a.run(async () => { const o = await post(`/api/projects/${project.id}/callsheets${path}`, body); x.changed(); go(o.id); });
  return (
    <View style={{ gap: 18, maxWidth: 820 }}>
      <View style={s.head}><T kind="title" accessibilityRole="header">Call Sheets</T>{canEdit && <View style={s.line}>{plus && sheets.length > 0 && <Btn disabled={a.busy} onPress={() => setCopy({ from: sheets.at(-1).id, date: '', kind: 'next' })}>Copy a day</Btn>}<Btn main={!sheets.length} disabled={a.busy} onPress={() => make('', {})}>New shoot day</Btn></View>}</View>
      <ErrorNote error={a.error} />
      {!sheets.length && <View style={{ gap: 6, maxWidth: 480 }}><T kind="h2">No shoot days yet</T><T>Make one for each day you shoot. It fills in from your cast, crew, script and shot list, and everyone gets their own link with their own call time.</T></View>}
      <View>{sheets.map((d) => (
        <Pressable key={d.id} accessibilityRole="link" onPress={() => go(d.id)} style={({ hovered }) => [s.day, hovered && { backgroundColor: c.head }]}>
          <Text style={s.no}>{d.day_number}</Text>
          <View style={{ flex: 1 }}><T kind="strong">Day {d.day_number} of {d.total_days}</T><T kind="small">{[d.shoot_date ? dayText(d.shoot_date) : 'No date yet', d.unit].filter(Boolean).join(', ')}</T></View>
          <Tag tone={isOut(d) ? 'ok' : ''}>{isOut(d) ? `Sent, version ${d.version}` : 'Not sent yet'}</Tag>
        </Pressable>))}</View>
      {others.length > 0 && <View style={{ gap: 2 }}><T kind="h2" accessibilityRole="header">Your other films on these days</T>{others.map((o) => <View key={o.projectId + o.dayNumber + o.date} style={s.other}><View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 220 }}><T kind="strong">{dayText(o.date)}: {o.title}, day {o.dayNumber}</T><T kind="small">{[`${clock(o.general)} to ${clock(o.wrap)}`, o.location].filter(Boolean).join(', ')}</T></View>{o.both.length > 0 && <Tag tone="warn">{o.both.length > 3 ? `${o.both.length} people are on both` : `${o.both.join(', ')} on both`}</Tag>}</View>)}</View>}
      {copy && <CopyDay sheets={sheets} copy={copy} set={setCopy} busy={a.busy} error={a.error} onGo={() => make('/copy', { from: copy.from, date: copy.kind === 'unit' ? undefined : copy.date, sameDay: copy.kind === 'unit', unit: copy.kind === 'unit' ? copy.unit : undefined })} />}
      {canEdit && kits.data?.length > 0 && <Pick label="Start the next day from a studio template" empty="Pick a template" value="" options={kits.data.map((k) => [k.id, k.name])} onChange={(templateId) => make('/from-template', { templateId })} disabled={a.busy} style={{ marginTop: 0, maxWidth: 340 }} />}
    </View>
  );
}

/** A new day from an earlier one, or a second unit shooting beside it. */
function CopyDay({ sheets, copy, set, busy, error, onGo }) {
  const unit = copy.kind === 'unit';
  return (
    <Pop pad title="Copy a day" onClose={() => set(null)}>
      <View style={{ gap: 12 }}>
        <Pick label="Copy from" value={copy.from} options={sheets.map((z) => [z.id, `Day ${z.day_number}${z.shoot_date ? `, ${dayText(z.shoot_date)}` : ''}`])} onChange={(from) => set({ ...copy, from })} style={{ marginTop: 0 }} />
        <Choice label="What to make" options={[['next', 'A new day'], ['unit', 'A second unit']]} value={copy.kind} onChange={(kind) => set({ ...copy, kind, unit: copy.unit ?? 'Second unit' })} />
        {unit ? <Field label="Unit name" value={copy.unit} maxLength={40} onChangeText={(v) => set({ ...copy, unit: v })} style={{ marginTop: 0 }} /> : <DayField label="Shoot date" value={copy.date} onChange={(date) => set({ ...copy, date })} style={{ marginTop: 0 }} />}
        <T kind="small">{unit ? 'It shoots on the same day with a call sheet of its own.' : 'The times, places, layout and reminders come along.'} Scenes, visitors, files and the hospital check start fresh.</T>
        <Btn main disabled={busy} onPress={onGo}>Make it</Btn><ErrorNote error={error} />
      </View>
    </Pop>
  );
}

function Day({ x, id, sheets }) {
  const { card, canEdit, to } = x; const router = useRouter(); const { layout } = useLayout(); const big = layout === 'desk' || layout === 'two-pane'; const d = dayOf(x.kept, id); const s1 = useDraft(d.sheet); const rep = useDraft(d.report); const p = useAction(); const [said, say] = useState('');
  const { all, now, ui } = s1; const report = ui.view === 'report' && all?.reportOn; const no = all?.sheet.dayNumber ?? sheets.find((z) => z.id === id)?.day_number;
  useEffect(() => { d.sheet.reload(); }, [d]);
  const show = (view = ui.view) => card.show({ id, name: view === 'report' ? 'Production report' : canEdit ? 'Fill in the day' : 'Who has it' });
  useEffect(() => { if (big) show(); else card.show(null); }, [big, id]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!all || !now) return s1.error ? <><ErrorNote error={s1.error} /><Btn onPress={d.sheet.reload}>Try again</Btn></> : <Loading />;
  const turn = async () => { const view = report ? 'sheet' : 'report'; say(''); if (view === 'report') { await d.sheet.save(); d.report.reload(); } d.sheet.look({ view }); if (big) show(view); };
  const fill = [['fill', canEdit || report ? 'Fill in' : 'Who has it']]; const sights = report ? [['paper', 'Report']] : [['paper', 'Call sheet'], ['phone', 'On a phone']]; const options = big ? sights : [...fill, ...sights]; const see = options.some(([k]) => k === ui.see) ? ui.see : options[0][0];
  const sheet = asTyped(s1); const blocks = report ? (rep.all && rep.now ? reportBlocks({ ...rep.all, actuals: rep.now }) : null) : sheetBlocks(sheet); const word = report ? (rep.all?.report.status === 'locked' ? 'Locked' : rep.all?.report.exists || rep.dirty || rep.saving ? savedWord(rep) : 'Nothing saved yet') : savedWord(s1);
  const print = () => (PREVIEW ? say('In the real app, this opens the print window, where you can also save a PDF.') : p.run(() => printPage(pageHtml(`${sheet.project.title}, day ${no}${report ? ', production report' : ''}`, blocks))));
  return (
    <View style={{ gap: 14 }}>
      <View style={s.head}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}><Btn small quiet style={{ marginLeft: -12, alignSelf: 'center' }} accessibilityRole="link" onPress={() => router.navigate(to('calls'))}>All days</Btn>
          {sheets.length > 1 ? <Pick label="Shoot day" bare value={id} options={sheets.map((z) => [z.id, `Day ${z.day_number}${z.shoot_date ? `, ${dayText(z.shoot_date)}` : ''}${z.unit ? `, ${z.unit}` : ''}`])} onChange={(v) => router.navigate(`${to('calls')}?day=${v}`)} style={{ marginTop: 0, width: 222 }} /> : <T kind="strong">Day {no}</T>}</View>
        <T kind="small" accessibilityLiveRegion="polite" color={(report ? rep : s1).saveError ? c.bad : undefined}>{word}</T>
      </View>
      {(report ? rep : s1).saveError && <View style={s.line}><ErrorNote error={(report ? rep : s1).saveError} /><Btn small onPress={(report ? d.report : d.sheet).save}>Save again</Btn></View>}
      <View style={s.line}>
        {options.length > 1 && <View style={{ flexGrow: 1, minWidth: options.length > 2 ? 280 : 200, maxWidth: 380 }}><Choice label="What to show" options={options} value={see} onChange={(v) => d.sheet.look({ see: v })} /></View>}
        {all.reportOn && <Btn small style={s.mid} onPress={turn}>{report ? 'Back to the call sheet' : 'Production report'}</Btn>}
        {see === 'paper' && blocks && <Btn small quiet style={s.mid} onPress={print}>Print or save as a PDF</Btn>}
        {big && !card.open && <Btn small main style={s.mid} onPress={() => show()}>Fill it in</Btn>}
      </View>
      {said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={p.error || (report && rep.error)} />
      {see === 'fill' ? <View style={{ maxWidth: 620 }}><DayPanel x={x} open={{ id }} /></View> : see === 'phone' ? <OnAPhone sheet={sheet} /> : blocks ? <Paper blocks={blocks} label={report ? 'Production report' : 'Call sheet'} /> : <Loading />}
    </View>
  );
}

/** What one person will see when they open their link. A look only: it doesn't count as opened or confirmed. */
function OnAPhone({ sheet }) {
  const people = [...sheet.cast.map((p) => [p.id, `${p.name}, ${p.character}`]), ...sheet.crew.map((p) => [p.id, `${p.name}, ${p.role}`]), ...sheet.team.map((p) => [`team:${p.id}`, `${p.name}, ${p.title}`])]; const [who, setWho] = useState(people[0]?.[0]); const [yes, setYes] = useState(false);
  if (!who) return <T>No one is on this sheet yet. Cast and crew appear once they've signed.</T>;
  return (
    <View style={{ gap: 12, alignItems: 'center' }}>
      <Pick label={`See it as (${many(people.length, 'person', 'people')} on it)`} value={who} options={people} onChange={(v) => { setWho(v); setYes(false); }} style={{ marginTop: 0, width: '100%', maxWidth: 390 }} />
      <View style={s.phone}><PhoneSheet key={who} p={sheet} id={who} layout="compact" confirmed={yes} onConfirm={() => setYes(true)} /></View>
      <T kind="small">This is only a look. Nothing is sent, opened or confirmed.</T>
    </View>
  );
}
const s = StyleSheet.create({
  mid: { alignSelf: 'center' },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  other: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, minHeight: 52, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.soft },
  day: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 66, paddingHorizontal: 10, marginHorizontal: -10, borderBottomWidth: 1, borderBottomColor: c.soft, borderRadius: 4 }, no: { fontFamily: f.display, fontSize: 34, lineHeight: 38, minWidth: 34, color: c.fg },
  phone: { width: '100%', maxWidth: 390, height: 680, borderRadius: 26, borderWidth: 6, borderColor: c.line, overflow: 'hidden' },
});
