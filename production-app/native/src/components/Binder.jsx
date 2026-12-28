// The production binder (module 'binder'): the whole project in folders, drawn as the dividers of a binder with their index tabs down
// the right side. Someone picks the folders, and the app packs them into one ZIP here, from what they can already open.
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { cleanFootage, LIMITS } from '../../../web/src/lib/binderRules.js';
import { get, getBytes, getFile, getOwnBytes, post, PREVIEW, put } from '../lib/api';
import { fill, FOLDERS, pack, sizeOf } from '../lib/binder';
import { many, when } from '../lib/calls';
import { todayIs } from '../lib/dates';
import { useAction } from '../lib/hooks';
import { saveFile } from '../lib/saveFile';
import { c, f } from '../theme';
import { Icon } from './icons';
import { Btn, ErrorNote, Field, Loading, T } from './ui';

const ALL = FOLDERS.map((x) => x.id); const newId = () => `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export default function Binder({ x }) {
  const { project, studio, modules, work, kept, isProducer } = x; const spot = `binder:${project.id}`; const [room, setRoom] = useState(0); const a = useAction(); const alive = useRef(true); useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const [pick, setPick] = useState(kept[spot]?.pick ?? ALL); const [open, setOpen] = useState(null); const [step, setStep] = useState(null); const [made1, setMade] = useState(kept[spot]?.made ?? null); const [said, say] = useState('');
  if (!isProducer) return <View style={{ gap: 4 }}><T kind="title" accessibilityRole="header">Production binder</T><T>Only producers can take the binder, because it has pay and personal details in it.</T></View>;
  if (!work.data) return work.error ? <><ErrorNote error={work.error} /><Btn onPress={work.reload}>Try again</Btn></> : <Loading />;
  const d = work.data; const keep = (p) => { kept[spot] = { ...kept[spot], ...p }; }; const wide = room >= 780;
  const made = made1?.from === d.version ? made1 : null;   // a ZIP packed before the footage list changed is out of date
  const choose = (list) => { setPick(list); keep({ pick: list, made: null }); setMade(null); say(''); };
  const save = async (m) => say(PREVIEW ? `In the real app, this saves ${m.name}.zip.` : await saveFile(`${m.name}.zip`, m.zip, 'application/zip'));
  const make = () => a.run(async () => {
    say(''); setMade(null); setStep({ n: 0, of: pick.length, id: pick[0] });
    try {
      const b = await fill({ project, studio, modules, today: todayIs(), footage: d.footage, pick, api: { get, getFile, getBytes, getOwnBytes }, step: setStep }); const zip = await pack(b);
      const m = { from: d.version, name: b.name, zip, left: b.left, files: Object.fromEntries(b.folders.map((o) => [o.id, o.files.map(({ path, pages }) => ({ path, pages }))])) }; keep({ made: m }); if (!alive.current) return;
      setMade(m); setStep(null); post(`/api/projects/${project.id}/binder/taken`, { folders: pick }).then(x.changed, () => {}); await save(m);
    } finally { setStep(null); }
  });
  const count = made ? 1 + Object.values(made.files).reduce((n, l) => n + l.length, 0) : 0;
  const take = (
    <View style={{ gap: 10 }}>
      {step ? <Packing step={step} />
        : made ? <><T kind="h2" accessibilityLiveRegion="polite">Packed: {many(count, 'file')}, {sizeOf(made.zip.length)}</T><View style={s.row}><Btn main onPress={() => a.run(() => save(made))}>Save the ZIP</Btn><Btn quiet onPress={make}>Pack it again</Btn></View></>
          : <Btn main disabled={!pick.length || a.busy} onPress={make}>{pick.length === ALL.length ? 'Pack the whole binder' : pick.length ? `Pack ${many(pick.length, 'folder')}` : 'Pick a folder first'}</Btn>}
      {said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error} />
      {made?.left.length > 0 && <View style={s.left}><T kind="strong">Left out</T>{made.left.map((l) => <T key={l.what} kind="small">{l.what}: {l.why}</T>)}</View>}
      <T kind="small">It has pay, agreements and personal details in it, so keep it somewhere private. A copy straight to Google Drive comes with the Google connection.</T>
    </View>);
  const list = (
    <View style={s.binder}>
      {FOLDERS.map((o) => <Divider key={o.id} o={o} what={o.what(d.has, d)} on={pick.includes(o.id)} open={open === o.id} files={made?.files[o.id]} busy={Boolean(step)} now={step?.id === o.id}
        onPick={() => choose(ALL.filter((id) => (id === o.id ? !pick.includes(id) : pick.includes(id))))} onOpen={() => setOpen(open === o.id ? null : o.id)} />)}
    </View>);
  return (
    <View key="binder" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ gap: 18, maxWidth: 1080 }}>
      <View style={{ gap: 4 }}><T kind="title" accessibilityRole="header">Production binder</T><T style={{ maxWidth: 620 }}>Everything the app holds for {project.title}, as folders in one ZIP. Papers come as PDFs, and the script in every format.</T>
        {d.taken && <T kind="small">Last taken {when(d.taken.at)}{d.taken.by ? ` by ${d.taken.by}` : ''}.</T>}</View>
      <ErrorNote error={work.error} />
      {!room ? null : wide ? <View style={{ flexDirection: 'row', gap: 28, alignItems: 'flex-start' }}><View style={{ flex: 1, minWidth: 0 }}>{list}</View><View style={{ width: 320, gap: 28 }}>{take}<Footage x={x} d={d} /></View></View>
        : <>{take}{list}<Footage x={x} d={d} /></>}
    </View>
  );
}

/** One divider. The box takes the folder or leaves it, and the rest of the row shows what's inside. */
function Divider({ o, what, on, open, files, busy, now, onPick, onOpen }) {
  return (
    <View style={[s.sheet, !on && { opacity: 0.55 }]}>
      <View style={[s.page, now && { backgroundColor: c.goldWash }]}>
        <Pressable accessibilityRole="checkbox" accessibilityLabel={`Take ${o.name}`} aria-checked={on} accessibilityState={{ checked: on, disabled: busy }} disabled={busy} onPress={onPick} style={s.tick}><View style={[s.box, on && { backgroundColor: c.gold, borderColor: c.gold }]}>{on && <Icon name="done" size={16} color={c.goldInk} />}</View></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`${o.name}, ${what || 'nothing here yet'}`} aria-expanded={open} accessibilityState={{ expanded: open }} onPress={onOpen} style={({ hovered }) => [s.body, hovered && { backgroundColor: '#ffffff08' }]}>
          <Text maxFontSizeMultiplier={1.4} style={s.name}>{o.name}</Text><T kind="small">{what || 'Nothing here yet'}</T>
        </Pressable>
      </View>
      <View aria-hidden style={[s.tab, { backgroundColor: c[o.page] }]}><Text maxFontSizeMultiplier={1.2} style={s.num}>{o.name.slice(0, 2)}</Text></View>
      {open && <View style={s.inside}><T>{o.about}</T>
        {files?.map((x) => <View key={x.path} style={s.file}><Text style={s.path}>{x.path}</Text>{x.pages > 0 && <T kind="small">{many(x.pages, 'page')}</T>}</View>)}{files && !files.length && <T kind="small">Nothing was in this one.</T>}</View>}
    </View>
  );
}
function Packing({ step }) {
  const o = FOLDERS.find((k) => k.id === step.id); const pct = step.of ? Math.round((step.n / step.of) * 100) : 0;
  return <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} style={{ gap: 8 }}><T kind="h2">{o ? `Packing ${o.name}` : 'Closing the ZIP'}</T><View style={s.track}><View style={{ width: `${Math.max(pct, 3)}%`, height: 6, borderRadius: 3, backgroundColor: c.gold }} /></View></View>;
}

/** Footage never goes in the ZIP. This is where someone says where it lives, a line for each drive or card. */
function Footage({ x, d }) {
  const { project, kept } = x; const key = `footage:${project.id}`; const [at, setAt] = useState(kept[key] ?? null); const a = useAction(); const put1 = (n) => { kept[key] = n; setAt(n); };
  const send = (footage) => a.run(async () => { try { await put(`/api/projects/${project.id}/binder/footage`, { footage: cleanFootage(footage), baseVersion: d.version }); put1(null); x.changed(); } catch (e) { if (e.data?.code === 'conflict') x.changed(); throw e; } });
  const isNew = at && !d.footage.some((l) => l.id === at.id); const save = () => send(isNew ? [...d.footage, at] : d.footage.map((l) => (l.id === at.id ? at : l)));
  const form = at && (
    <View key={at.id} style={s.form}>
      <Field label="What is it?" placeholder="Day 1, camera originals" maxLength={LIMITS.what} value={at.what} onChangeText={(what) => put1({ ...at, what })} style={{ marginTop: 0 }} /><Field label="Where is it stored?" placeholder="Blue drive, at the studio" maxLength={LIMITS.where} value={at.where} onChangeText={(where) => put1({ ...at, where })} />
      <Field label="Note" multiline maxLength={LIMITS.note} value={at.note} onChangeText={(note) => put1({ ...at, note })} />
      <View style={[s.row, { marginTop: 12 }]}><Btn small disabled={a.busy || !(at.what.trim() || at.where.trim())} onPress={save}>Save</Btn><Btn small quiet onPress={() => put1(null)}>Cancel</Btn>{!isNew && <Btn small quiet disabled={a.busy} onPress={() => send(d.footage.filter((l) => l.id !== at.id))}>Take it off the list</Btn>}</View>
    </View>);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ gap: 2 }}><T kind="h2" accessibilityRole="header">Where the footage is</T><T kind="small">Footage is too big to pack, so the binder lists where to find it.</T></View>
      {d.footage.map((l) => (at?.id === l.id ? form : (
        <Pressable key={l.id} accessibilityRole="button" accessibilityLabel={`Change ${l.what || l.where}`} onPress={() => put1({ ...l })} style={({ hovered }) => [s.line, hovered && { backgroundColor: c.head }]}>
          <T kind="strong">{l.what || 'Not named'}</T><T>{l.where || 'Nobody has said where'}</T>{l.note ? <T kind="small">{l.note}</T> : null}
        </Pressable>)))}
      {isNew && form}<ErrorNote error={a.error} />
      {!at && d.footage.length < LIMITS.lines && <Btn small onPress={() => put1({ id: newId(), what: '', where: '', note: '' })}>{d.footage.length ? 'Add another' : 'Say where it is'}</Btn>}
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  binder: { gap: 3 }, sheet: { paddingRight: 34 }, page: { flexDirection: 'row', backgroundColor: c.head, borderRadius: 3, minHeight: 64 },
  tick: { width: 48, alignItems: 'center', justifyContent: 'center' }, box: { width: 24, height: 24, borderRadius: 4, borderWidth: 1.5, borderColor: c.faint, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 2, paddingVertical: 10, paddingRight: 14 }, name: { fontFamily: f.display, fontSize: 18, lineHeight: 22, color: c.fg },
  tab: { position: 'absolute', right: 0, top: 6, width: 34, height: 52, borderTopRightRadius: 7, borderBottomRightRadius: 7, alignItems: 'center', justifyContent: 'center' }, num: { fontFamily: f.display, fontSize: 17, color: '#fff' },
  inside: { backgroundColor: c.head, paddingLeft: 48, paddingRight: 14, paddingBottom: 12, marginTop: -4, gap: 6 }, file: { flexDirection: 'row', gap: 12, justifyContent: 'space-between' }, path: { flex: 1, fontFamily: f.body, fontSize: 13, lineHeight: 19, color: c.fg },
  track: { height: 6, borderRadius: 3, backgroundColor: c.raised, overflow: 'hidden' }, left: { gap: 4, borderLeftWidth: 3, borderLeftColor: c.bad, paddingLeft: 12 },
  line: { gap: 1, paddingVertical: 10, paddingHorizontal: 8, marginHorizontal: -8, borderTopWidth: 1, borderTopColor: c.soft }, form: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: c.soft },
});
