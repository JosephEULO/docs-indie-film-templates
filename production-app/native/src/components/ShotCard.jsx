// The panel beside the Shot List: a setup's own details, one of its shots, or a new shot for it.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { del, patch, post } from '../lib/api';
import { useAction } from '../lib/hooks';
import { useKept } from '../lib/project';
import { GROUPS, setupLine, setupName, SIZES, withCamera, withGroup } from '../lib/scenes';
import { c } from '../theme';
import { Check, Pick } from './forms';
import { Btn, ErrorNote, Fact, Field, Loading, T } from './ui';

export const shotTitle = (o) => (o.id === 'new' ? `New shot, setup ${o.letter}` : o.id ? `Shot ${o.code}` : `Setup ${o.letter}`);
export default function ShotCard({ x, open }) {
  const setups = x.work.data?.setups; if (!setups) return <Loading />;
  const setup = setups.find((z) => z.id === open.setup); if (!setup) return x.work.loading ? <Loading /> : <T>That setup isn't here any more.</T>;
  if (!open.id) return <Setup x={x} setup={setup} />;
  const shot = setup.shots.find((z) => z.id === open.id); if (!shot && open.id !== 'new') return <T>That shot isn't here any more.</T>;
  return <Shot x={x} setup={setup} shot={shot} />;
}

function Remove({ what, warn, busy, onYes }) {
  const [sure, setSure] = useState(false);
  return sure ? <View style={{ gap: 10 }}><T>{warn}</T><View style={s.row}><Btn small disabled={busy} onPress={onYes}>Yes, delete it</Btn><Btn small quiet onPress={() => setSure(false)}>Keep it</Btn></View></View> : <Btn small quiet onPress={() => setSure(true)}>{what}</Btn>;
}

function Setup({ x, setup }) {
  const { canEdit, changed, card } = x; const a = useAction(); const n = setup.shots.length;
  const [d, set, clear] = useKept(x, `setup:${setup.id}`, null); const now = d ?? { sceneNumber: setup.scene_number || '', description: setup.description || '', rig: setup.rig || '', estMinutes: setup.est_minutes ? String(setup.est_minutes) : '' };
  const box = (k, label, p) => <Field label={label} value={now[k]} onChangeText={(v) => set({ ...now, [k]: v })} {...p} />;
  const save = async () => { await patch(`/api/setups/${setup.id}`, now); clear(); changed(); };
  if (!canEdit) return <View><T kind="h2">{setupName(setup)}</T><T kind="small">{setupLine(setup)}</T></View>;
  return (
    <View style={{ gap: 18 }}>
      <View>
        {box('description', 'Where the camera is', { placeholder: 'Booth, facing the door', maxLength: 200, style: { marginTop: 0 } })}
        <View style={s.two}>{box('sceneNumber', 'Scene', { maxLength: 12, autoCorrect: false, style: s.half })}{box('estMinutes', 'Minutes', { keyboardType: 'number-pad', maxLength: 4, style: s.half })}</View>
        {box('rig', 'Rig', { placeholder: 'Sticks, dolly, gimbal', maxLength: 80 })}
        <ErrorNote error={a.error} />
        <View style={[s.row, { marginTop: 14 }]}><Btn main disabled={!d || a.busy} onPress={() => a.run(save)}>Save setup</Btn><Btn disabled={a.busy} onPress={() => a.run(async () => { if (d) await save(); card.show({ setup: setup.id, letter: setup.letter, id: 'new' }); })}>Add a shot</Btn></View>
      </View>
      <Remove what="Delete this setup" warn={`Delete setup ${setup.letter}${n ? ` and its ${n === 1 ? 'shot' : `${n} shots`}` : ''}? This can't be undone.`} busy={a.busy} onYes={() => a.run(async () => { await del(`/api/setups/${setup.id}`); clear(); card.show(null); changed(); })} />
    </View>
  );
}

const BLANK = { groupKind: 'single', size: 'MS', lens: '', description: '', cameras: ['A'], movement: '' };
function Shot({ x, setup, shot }) {
  const { canEdit, changed, card } = x; const a = useAction(); const [said, say] = useState('');
  const [d, set, clear] = useKept(x, `shot:${shot?.id ?? `new:${setup.id}`}`, null);
  const now = d ?? (shot ? { groupKind: shot.group_kind, size: shot.size || '', lens: shot.lens || '', description: shot.description || '', cameras: shot.cameras, movement: shot.movement || '' } : BLANK);
  const change = (p) => { say(''); set({ ...now, ...p }); };
  if (!canEdit) return <View><T kind="h2">{shot?.code}</T><Fact k="Size" v={shot?.size} /><Fact k="Lens" v={shot?.lens} /><Fact k="Cameras" v={shot?.cameras.join(', ')} /><Fact k="Movement" v={shot?.movement} /><Fact k="In the shot" v={shot?.description} /></View>;
  const save = () => a.run(async () => {
    if (shot) { await patch(`/api/shots/${shot.id}`, now); clear(); say('Saved.'); }
    else { const r = await post(`/api/setups/${setup.id}/shots`, now); set({ ...now, description: '' }); say(`${r.code} added. Add the next one, or close this.`); }
    changed();
  });
  const sizes = SIZES.includes(now.size) || !now.size ? SIZES : [now.size, ...SIZES];
  return (
    <View style={{ gap: 18 }}>
      <View>
        <T kind="small">Setup {setup.letter}. {setupName(setup)}</T>
        <Field label="What's in the shot" value={now.description} onChangeText={(description) => change({ description })} maxLength={300} multiline />
        <View style={s.two}><Pick label="Size" value={now.size} options={sizes.map((v) => [v, v])} onChange={(size) => change({ size })} style={s.half} /><Field label="Lens" value={now.lens} onChangeText={(lens) => change({ lens })} placeholder="50mm" maxLength={30} autoCorrect={false} style={s.half} /></View>
        <Pick label="Kind of shot" value={now.groupKind} options={GROUPS} onChange={(g) => change(withGroup(now, g))} />
        <View style={{ marginTop: 12 }}><T kind="small">Cameras</T><View style={{ flexDirection: 'row', gap: 18 }}>{['A', 'B', 'C'].map((n) => <View key={n} style={{ width: 64 }}><Check label={n} on={now.cameras.includes(n)} onChange={() => change(withCamera(now, n))} /></View>)}</View></View>
        <Field label="Movement" value={now.movement} onChangeText={(movement) => change({ movement })} placeholder="Slow push" maxLength={40} />
        <ErrorNote error={a.error} />{said ? <T color={c.ok} accessibilityLiveRegion="polite" style={{ marginTop: 10 }}>{said}</T> : null}
        <Btn main style={{ marginTop: 14 }} disabled={a.busy || (shot ? !d : !now.description.trim())} onPress={save}>{shot ? 'Save shot' : 'Add shot'}</Btn>
      </View>
      {shot && <Remove what="Delete this shot" warn={`Delete ${shot.code}? This can't be undone.`} busy={a.busy} onYes={() => a.run(async () => { await del(`/api/shots/${shot.id}`); clear(); card.show(null); changed(); })} />}
    </View>
  );
}
const s = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, two: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10 }, half: { flexGrow: 1, flexBasis: 120 } });
