// When someone gets their copies: one set of fields, for a project's defaults and for one person.
import { StyleSheet, View } from 'react-native';
import { TRIGGERS } from '../lib/cast';
import { DayField, Pick } from './forms';
import { Field, T, Toggle } from './ui';

export default function DeliveryFields({ kind, d, change, who = '' }) {
  const num = (k, label, style) => <Field label={label} accessibilityLabel={who + label} value={String(d[k] ?? '')} onChangeText={(v) => change({ [k]: v.replace(/\D/g, '') })} keyboardType="number-pad" inputMode="numeric" maxLength={4} style={style} />;
  return (
    <View>
      <View style={s.line}><View style={{ flex: 1 }}><T kind="strong">Scenes before the full copy</T><T kind="small">{kind === 'actor' ? 'Actors usually get these sooner.' : 'Usually off for crew.'}</T></View><Toggle label={`${who}Scenes before the full copy`} on={d.scenesOn} onChange={(scenesOn) => change({ scenesOn })} /></View>
      {d.scenesOn && num('scenesDays', 'Days after their scenes are cut')}
      <Pick label="Full copy is due after" value={d.fullTrigger} options={TRIGGERS} onChange={(fullTrigger) => change({ fullTrigger })} />
      <View style={s.two}>{d.fullTrigger === 'fixed_date' ? <DayField label="Date" value={d.fixedDate || ''} onChange={(fixedDate) => change({ fixedDate })} style={s.half} /> : num('fullDays', 'Days after that', s.half)}{num('extensionDays', 'One extension, in days', s.half)}</View>
      <DayField clearable label="At the latest by (optional)" value={d.backstop || ''} onChange={(backstop) => change({ backstop: backstop || null })} />
    </View>
  );
}
const s = StyleSheet.create({ line: { flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 44 }, two: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10 }, half: { flexGrow: 1, flexBasis: 130 } });
