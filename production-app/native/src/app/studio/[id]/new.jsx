// Setting up a project, six short steps. On a Mac the steps are on the left, the project so far on the right, and its schedule draws
// itself underneath as the dates go in. Nothing is made until the last step.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { get, post } from '../../../lib/api';
import { useAction, useLayout, useLoad } from '../../../lib/hooks';
import { day } from '../../../lib/schedule';
import { dateTrouble, fresh, KEY_DATES, NO_NAME, offered, PHASES, setupBody, startsIn, STEPS, TYPES } from '../../../lib/setup';
import { c, f as font } from '../../../theme';
import { DayField } from '../../../components/forms';
import { Icon } from '../../../components/icons';
import { Btn, Choice, ErrorNote, Fact, Field, Loading, T, Toggle } from '../../../components/ui';
import Schedule from '../../../components/Schedule';
import Workspace from '../../../components/Workspace';

const kept = {};   // what's filled in for each studio, so leaving by mistake loses nothing
const TITLES = ['What are you making?', 'Which phases will you run here?', 'Key dates', 'Agreements and signing', 'Modules', 'Ready to make it?'];

export default function NewProject() {
  const { id } = useLocalSearchParams(); const router = useRouter(); const { layout } = useLayout(); const a = useAction();
  const st = useLoad(() => get(`/api/studios/${id}`), [id]); const [at, setAt] = useState(kept[id]?.at ?? 0); const [d, setD] = useState(kept[id]?.d ?? fresh);
  const back = { to: `/studio/${id}`, label: 'Back to the studio' };
  if (!st.data) return <Workspace title="New project" back={back}>{st.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={st.error} /><Btn onPress={st.reload}>Try again</Btn></View> : <Loading />}</Workspace>;

  const { studio, role, asAdmin, modules } = st.data; const canEdit = asAdmin || ['owner', 'producer', 'editor'].includes(role);
  if (!canEdit) return <Workspace title="New project" under={studio.name} back={back}><View style={{ padding: 24 }}><T>An owner, a producer or an editor of this studio sets up its projects.</T></View></Workspace>;
  const list = offered(modules); const docusign = modules?.some((m) => m.id === 'docusign' && m.appOn); const desk = layout === 'desk'; const beside = desk || layout === 'two-pane'; const wrong = dateTrouble(d.dates);
  const go = (n) => { kept[id] = { at: n, d }; setAt(n); }; const set = (q) => { const n = { ...d, ...q }; kept[id] = { at, d: n }; setD(n); };
  const make = () => a.run(async () => { const r = await post(`/api/studios/${id}/projects`, setupBody(d)); delete kept[id]; router.replace(`/project/${r.id}`); });
  const title = d.title.trim() || NO_NAME;
  const steps = <View accessibilityRole="tablist">{STEPS.map((x, i) => (
    <Pressable key={x} accessibilityRole="tab" accessibilityLabel={`Step ${i + 1}, ${x}`} accessibilityState={{ selected: i === at }} aria-selected={i === at} onPress={() => go(i)} style={({ hovered }) => [s.step, hovered && { backgroundColor: c.raised }, i === at && { backgroundColor: c.goldWash }]}>
      <View style={[s.num, i < at && { borderColor: c.gold }, i === at && { backgroundColor: c.gold, borderColor: c.gold }]}>{i < at ? <Icon name="done" size={14} color={c.gold} /> : <Text style={[s.numText, i === at && { color: c.goldInk }]}>{i + 1}</Text>}</View><Text style={[s.stepText, i === at && { color: c.gold }]}>{x}</Text>
    </Pressable>))}</View>;
  const facts = (
    <View>
      <Fact k="Title" v={title} /><Fact k="Format" v={d.type || 'Not picked yet'} /><Fact k="Starts in" v={startsIn(d.phases)} />
      <Fact k="Phases" v={d.phases.length === 5 ? 'All five' : d.phases.map((i) => PHASES[i]).join(', ')} />
      {KEY_DATES.map(([k, l]) => <Fact key={k} k={l.replace(' (planned)', '')} v={d.dates[k] ? day(d.dates[k]) : ''} />)}
      {!Object.values(d.dates).some(Boolean) && <Fact k="Dates" v="None yet" />}
      <Fact k="Signing" v={d.signing === 'docusign' ? 'DocuSign' : 'In the app'} />
      {list.length > 0 && <Fact k="Switched off" v={list.filter((m) => d.off.includes(m.id)).map((m) => m.label).join(', ') || 'Nothing'} />}
    </View>
  );
  const row = (key, name, line, on, flip, off) => <View key={key} style={s.sw}><View style={{ flex: 1 }}><T kind="strong">{name}</T>{line ? <T kind="small">{line}</T> : null}</View><Toggle label={name} on={on} disabled={off} onChange={flip} /></View>;

  const body = [
    <View key="0" style={{ gap: 14 }}>
      <Field label="Title" value={d.title} onChangeText={(v) => set({ title: v })} maxLength={120} placeholder={NO_NAME} hint="A working title is fine, and so is none. You can change it any time in Settings." />
      <View accessibilityRole="radiogroup" accessibilityLabel="Format" style={s.tiles}>{TYPES.map(([t, l]) => <View key={t} style={{ width: layout === 'compact' ? '50%' : '33.33%', padding: 4 }}><Pressable accessibilityRole="radio" accessibilityLabel={`${t}, ${l}`} aria-checked={d.type === t} accessibilityState={{ checked: d.type === t }} onPress={() => set({ type: d.type === t ? '' : t })} style={({ hovered }) => [s.tile, hovered && { borderColor: c.faint }, d.type === t && { borderColor: c.gold, backgroundColor: c.goldWash }]}><T kind="strong" color={d.type === t ? c.gold : c.fg}>{t}</T><T kind="small">{l}</T></Pressable></View>)}</View>
    </View>,
    <View key="1"><T style={{ marginBottom: 10 }}>It starts in the earliest one you pick, which is {startsIn(d.phases)}.</T>{PHASES.map((p, i) => row(p, p, '', d.phases.includes(i), (on) => set({ phases: on ? [...d.phases, i].sort() : d.phases.filter((n) => n !== i) }), d.phases.length === 1 && d.phases[0] === i))}</View>,
    <View key="2"><T>All optional. You can change them later.</T>
      <View style={s.dates}>{KEY_DATES.map(([k, l]) => <DayField key={k} clearable label={l} value={d.dates[k] || ''} onChange={(v) => set({ dates: { ...d.dates, [k]: v } })} style={{ flexGrow: 1, flexBasis: 200 }} />)}</View>
      {wrong ? <T color="#f2b66a" style={{ marginTop: 12 }}>{wrong}</T> : null}</View>,
    <View key="3" style={{ gap: 14 }}>
      <View><T kind="strong">Actors sign the Actor's Bill of Rights.</T><T kind="strong">Crew sign the Sweat Equity Agreement.</T><T kind="small" style={{ marginTop: 4 }}>Each is used word for word as approved, with a deal memo you fill in for that person.</T></View>
      {docusign ? <Choice label="How people sign" value={d.signing} onChange={(signing) => set({ signing })} options={[['in_app', 'In the app'], ['docusign', 'DocuSign']]} /> : <T>People sign in the app. The exact file they signed is kept with their name and the time.</T>}
      <View style={s.note}><T kind="strong">When they get their copies</T><T>Actors get their scenes 14 days after they're cut, and the full copy 30 days after picture lock.</T><T>Crew get theirs 60 days after the first festival screening or public release.</T><T kind="small">You can change this for the whole project in Settings, or for one person before their memo goes out.</T></View>
    </View>,
    <View key="4"><T style={{ marginBottom: 10 }}>{list.length ? 'Everything that\'s on for the app is on for this project. Switch off what you won\'t use. You can change it any time.' : 'You can switch modules on and off once the project is made.'}</T>{list.map((m) => row(m.id, m.label, '', !d.off.includes(m.id), (on) => set({ off: on ? d.off.filter((v) => v !== m.id) : [...d.off, m.id] })))}</View>,
    <View key="5" style={{ gap: 10 }}><T>{beside && desk ? 'Everything you picked is on the right.' : 'Here\'s what you picked.'} Tap a step to change something.</T>{!desk && <View style={s.note}>{facts}</View>}{wrong ? <T color="#f2b66a">{wrong}</T> : null}</View>,
  ][at];
  return (
    <Workspace title={title} under={`New project in ${studio.name}`} back={back} left={beside ? { label: 'Set up your project', body: steps } : null} right={desk ? { label: 'So far', body: facts } : null}
      schedule={beside ? <Schedule project={{ title, dates: d.dates, created_at: new Date().toISOString() }} narrow={!desk} /> : null}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: layout === 'compact' ? 16 : 24, paddingBottom: 40 }}>
        <View style={{ maxWidth: 680, width: '100%', gap: 16 }}>
          {!beside && <View style={{ gap: 6 }}><T kind="small">Step {at + 1} of {STEPS.length}, {STEPS[at].toLowerCase()}</T><View style={{ flexDirection: 'row', gap: 4 }}>{STEPS.map((x, i) => <Pressable key={x} accessibilityRole="button" accessibilityLabel={`Go to step ${i + 1}, ${x}`} hitSlop={{ top: 14, bottom: 10 }} onPress={() => go(i)} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= at ? c.gold : c.line }} />)}</View></View>}
          <T kind="title" accessibilityRole="header">{TITLES[at]}</T>
          {body}
          <ErrorNote error={a.error} />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
            {at > 0 && <Btn onPress={() => go(at - 1)}>Back</Btn>}
            {at < STEPS.length - 1 ? <Btn main onPress={() => go(at + 1)}>Next</Btn> : <Btn main disabled={a.busy} onPress={make}>{a.busy ? 'Making it…' : 'Make the project'}</Btn>}
          </View>
        </View>
      </ScrollView>
    </Workspace>
  );
}
const s = StyleSheet.create({
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, borderRadius: 4, paddingHorizontal: 10, marginHorizontal: -6 }, stepText: { fontFamily: font.mid, fontSize: 14, color: c.fg },
  num: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }, numText: { fontFamily: font.bold, fontSize: 12.5, color: c.muted },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', margin: -4 }, tile: { minHeight: 76, padding: 12, gap: 2, borderWidth: 1, borderColor: c.line, borderRadius: 6, backgroundColor: c.head },
  sw: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 50, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.soft },
  dates: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }, note: { padding: 14, gap: 6, borderRadius: 6, backgroundColor: c.head },
});
