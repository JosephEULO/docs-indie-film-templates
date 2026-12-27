// The panel beside the Budget Report: one line of the plan, to add, change or take off.
import { useState } from 'react';
import { View } from 'react-native';
import { del, patch, post } from '../lib/api';
import { useAction } from '../lib/hooks';
import { boxed, cash } from '../lib/money';
import { useKept } from '../lib/project';
import { c } from '../theme';
import { Ask } from './DayExtras';
import { Pick } from './forms';
import { Btn, ErrorNote, Fact, Field, Loading, T } from './ui';

export const budgetTitle = (o) => (o.id === 'new-line' ? 'New budget line' : 'Budget line');
export default function BudgetCard({ x, open }) {
  const { project, card, changed, work } = x; const d = work.data; const a = useAction(); const [said, say] = useState(''); const [sure, setSure] = useState(false); const [v, set, clear] = useKept(x, `line:${open.id === 'new-line' ? project.id : open.id}`, null);
  if (!d) return <Loading />;
  const line = d.categories.flatMap((k) => k.lines).find((l) => l.id === open.id); if (!line && open.id !== 'new-line') return work.loading ? <Loading /> : <T>That isn't here any more.</T>;
  const now = v ?? { category: line?.category ?? 'Camera', name: line?.name ?? '', planned: boxed(line?.plannedCents) }; const put1 = (n) => { say(''); set({ ...now, ...n }); };
  const save = () => a.run(async () => { if (line) await patch(`/api/budget-lines/${line.id}`, now); else await post(`/api/projects/${project.id}/budget/lines`, now); clear(); say(line ? 'Saved.' : `Added ${now.name.trim()}. Add another, or close this.`); changed(); });
  return (
    <View style={{ gap: 14 }}>
      {line && <View><Fact k="Planned" v={cash(line.plannedCents)} /><Fact k="Spent" v={cash(line.actualCents)} /><Fact k={line.remainingCents < 0 ? 'Over by' : 'Left'} v={cash(Math.abs(line.remainingCents))} /></View>}
      <View>
        <Field label="What it's for" maxLength={120} placeholder="Camera package rental" value={now.name} onChangeText={(name) => put1({ name })} style={{ marginTop: 0 }} />
        <Pick label="Category" value={now.category} options={d.categoryList.map((k) => [k, k])} onChange={(category) => put1({ category })} />
        <Field label="Planned ($)" keyboardType="decimal-pad" placeholder="1500.00" value={now.planned} onChangeText={(planned) => put1({ planned })} />
      </View>
      <ErrorNote error={a.error} />{said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}
      <Btn main disabled={!v || a.busy || now.name.trim().length < 2} onPress={save}>{line ? 'Save changes' : 'Add the line'}</Btn>
      {line && (sure ? <Ask title={`Take off "${line.name}"?`} yes="Take it off" no="Keep it" busy={a.busy} onNo={() => setSure(false)} onYes={() => a.run(async () => { await del(`/api/budget-lines/${line.id}`); clear(); card.show(null); changed(); })}><T kind="small">What was spent on it stays in {line.category}.</T></Ask> : <Btn small quiet style={{ marginLeft: -12 }} onPress={() => setSure(true)}>Take this line off</Btn>)}
    </View>
  );
}
