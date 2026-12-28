// The two budgets (module 'two_budgets'). One bar says it all: how much of the full price is money you have to find, and how much is what
// you bring. Every category under it is cut the same way, on the same scale.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import * as B from '../../../web/src/lib/twoBudgets.js';
import { get, post, PREVIEW, put } from '../lib/api';
import { aPaper, bPaper } from '../lib/binderPapers';
import { answerLine, basis, makeBudgets, mathOf, stateLine } from '../lib/budgets';
import { todayIs } from '../lib/dates';
import { savedWord } from '../lib/draft';
import { useAction, useDraft } from '../lib/hooks';
import { cash } from '../lib/money';
import { pageHtml } from '../lib/paperHtml';
import { printPage } from '../lib/print';
import { c } from '../theme';
import { Ask } from './DayExtras';
import { Icon } from './icons';
import { Row, SaveSheet } from './MoneyParts';
import Paper from './Paper';
import { Clash, useOpen } from './Plan';
import { Chip, Chips, Stepper } from './PrevisParts';
import { Btn, ErrorNote, Loading, T } from './ui';

/** Kept where the project keeps things, so the screen and the panel beside it hold the same budget. */
export const budgetsFor = (x) => (x.kept[`budgets:${x.project.id}`] ??= makeBudgets(x.project.id, { get, put }));
export const useBudgetsBeside = (x) => { const p = budgetsFor(x); return { ...useDraft(p.d), ...p }; };

const AMBER = '#f2b66a'; const PARTS = [['b', c.gold, 'Cash you need'], ['have', c.delivery, 'You have it'], ['better', c.prep, 'You got a lower price'], ['without', c.line, 'You do without']];
/** One price, cut into how it's covered. Gold is the only part that's cash. */
function Cover({ x, scale, height = 12 }) {
  if (!scale) return null; const pct = (n) => `${(Math.max(0, n) / scale) * 100}%`;
  return <View accessible={false} aria-hidden style={{ height, flexDirection: 'row', borderRadius: 3, overflow: 'hidden', backgroundColor: c.desk }}>{PARTS.map(([k, color]) => (x[k] > 0 ? <View key={k} style={{ width: pct(x[k]), backgroundColor: color, borderRightWidth: 1, borderRightColor: c.panel }} /> : null))}</View>;
}
const partsOf = (lines) => { const p = { b: 0, have: 0, better: 0, without: 0 }; for (const { l, a, b } of lines) { p.b += b; if (l.b === 'have') p.have += a; else if (l.b === 'without') p.without += a; else if (l.b === 'price') p.better += Math.max(0, a - b); } return p; };

export default function Budgets({ x }) {
  const p = useOpen(budgetsFor(x)); const { now, all, ui } = p; const a = useAction(); const [room, setRoom] = useState(0); const [only, setOnly] = useState(''); const [sheet, setSheet] = useState(''); const [ask, setAsk] = useState(false); const [said, say] = useState(''); const { card } = x;
  if (!now || !all) return p.error ? <><ErrorNote error={p.error} /><Btn onPress={p.d.reload}>Try again</Btn></> : <Loading />;
  const { shoot } = all; const t = B.addUp(now, shoot); const n = now.lines.length; const roomy = room >= 640; const tight = room > 0 && room < 420;
  if (sheet) return <OnPaper x={x} kind={sheet} now={now} shoot={shoot} onBack={() => setSheet('')} />;
  const fresh = n ? B.offersOf({ scenes: all.scenes, shoot, now }).filter((g) => B.FROM_SCRIPT.includes(g.id)).flatMap((g) => g.lines) : []; const add = () => { const l = B.newLine({ cat: 'Other' }); p.act({ lines: [...now.lines, l] }, 'adding a line'); card.show({ kind: 'line', id: l.id }); };
  const keep = { price: (l) => l.rate === null, open: (l) => B.isOpen(l) }[only]; const cats = t.cats.map((k) => ({ ...k, shown: keep ? k.lines.filter(({ l }) => keep(l)) : k.lines })).filter((k) => k.shown.length); const scale = Math.max(...t.cats.map((k) => k.a), 0);
  const usePlan = () => a.run(async () => { await p.d.save(); await post(`/api/projects/${x.project.id}/budgets/plan`); await p.d.reload(); setAsk(false); say('The Budget Report now measures spending against your B budget.'); });
  return (
    <View key="budgets" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ gap: 20, maxWidth: 980 }}>
      <View style={s.head}><T kind="title" accessibilityRole="header" style={{ flexGrow: 1 }}>Two budgets</T>
        {ui.undo ? <Pressable accessibilityRole="button" accessibilityLabel={`Undo ${ui.undo}`} onPress={p.undo} hitSlop={8} style={({ hovered }) => [s.undo, hovered && { backgroundColor: c.raised }]}><Icon name="undo" size={18} color={c.muted} /></Pressable> : null}
        {n > 0 && <T kind="small" accessibilityLiveRegion="polite" style={{ minWidth: 48, textAlign: 'right' }}>{ui.clash ? 'Not saved' : savedWord(p)}</T>}</View>
      {ui.clash && <Clash clash={ui.clash} settle={p.settle} names={B.NAMES} own={[]} />}
      {p.saveError && !ui.clash && <View style={s.line}><T color={c.bad} style={{ flexShrink: 1 }}>{p.saveError.message}</T><Btn small onPress={p.d.save}>Try again</Btn></View>}
      {!n ? <Start x={x} p={p} add={add} /> : (
        <>
          <View style={{ gap: 14 }}>
            <View style={s.figures}>
              <Figure room={room} label="A budget" cents={t.A} say="Everything at full price. This is the one investors see." /><Figure room={room} label="B budget" cents={t.B} color={c.gold} say="The cash you need to make it." /><Figure room={room} wide={tight} label="You bring" cents={t.gap} color="#8cc79d" say="What the film gets that nobody has to pay for." />
            </View>
            {t.A > 0 && <Cover x={{ ...t.parts, b: t.B }} scale={t.A} height={30} />}
            {t.gap > 0 && <View style={s.key}>{PARTS.map(([k, color, word]) => { const v = k === 'b' ? t.B : t.parts[k]; return v > 0 ? <View key={k} style={s.keyOne}><View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: color }} /><T kind="small">{word}, {cash(v)}</T></View> : null; })}</View>}
          </View>
          <View style={{ gap: 4 }}><T color={t.noPrice || t.open ? AMBER : c.ok}>{stateLine(t, n)}</T><T kind="small">{basis(shoot)}</T></View>
          {fresh.length > 0 && <View style={s.note}><View style={{ flex: 1, minWidth: 200 }}><T kind="strong">{fresh.length === 1 ? 'One thing' : `${fresh.length} things`} in the breakdown {fresh.length === 1 ? 'isn\'t' : 'aren\'t'} on the budget yet</T><T kind="small" numberOfLines={2}>{fresh.slice(0, 6).map((l) => l.name).join(', ')}{fresh.length > 6 ? ' and more' : ''}</T></View><Btn small onPress={() => card.show({ kind: 'fill', id: 'fill' })}>Look at {fresh.length === 1 ? 'it' : 'them'}</Btn></View>}
          <View style={s.line}><Btn main onPress={add}>Add a line</Btn><Btn onPress={() => card.show({ kind: 'fill', id: 'fill' })}>Add from the film</Btn></View>
          {(t.noPrice > 0 || t.open > 0) && <Chips><Chip on={!only} onPress={() => setOnly('')}>All {n}</Chip>{t.noPrice > 0 && <Chip on={only === 'price'} onPress={() => setOnly('price')}>No price yet {t.noPrice}</Chip>}{t.open > 0 && <Chip on={only === 'open'} onPress={() => setOnly('open')}>No B answer yet {t.open}</Chip>}</Chips>}
          {keep && !cats.length && <T>None left. <T color={c.gold} accessibilityRole="button" onPress={() => setOnly('')}>Show every line</T></T>}
          {cats.map((k) => (
            <View key={k.cat}>
              <View style={{ gap: 6, paddingHorizontal: 8, paddingBottom: 6 }}><View style={s.catHead}><T kind="h2" accessibilityRole="header" style={{ flexGrow: 1 }}>{k.cat}</T><T kind="small">{k.a === k.b ? cash(k.a) : `${cash(k.b)} of ${cash(k.a)}`}</T></View>{k.a > 0 && <Cover x={partsOf(k.lines)} scale={scale} />}</View>
              {k.shown.map(({ l, a: full, b }) => {
                const said1 = answerLine(l); const could = !said1 && all.list.length ? B.couldCover(l, all.list)[0] : null;
                return (
                  <Row key={l.id} on={card.open?.id === l.id} onPress={() => card.show({ kind: 'line', id: l.id })}>
                    <View style={{ flex: 1, minWidth: 0, gap: 1 }}><T>{l.name || 'A line with no name yet'}</T><T kind="small">{mathOf(l, shoot)}</T>{said1 || could ? <T kind="small" color={said1 ? c.muted : c.gold}>{said1 || (could.kind === 'person' ? `${could.name} does this` : `You've got ${could.name}`)}</T> : null}</View>
                    {l.rate === null ? <T kind="small" color={AMBER} style={{ width: tight ? 74 : 96, textAlign: 'right' }}>No price yet</T> : roomy ? <><Num label="A" cents={full} /><Num label="B" cents={b} color={B.isOpen(l) ? c.faint : c.gold} /></> : <View style={{ width: 96 }}><T style={{ textAlign: 'right' }} color={B.isOpen(l) ? c.faint : c.gold}>{cash(b)}</T>{b !== full && <T kind="small" style={{ textAlign: 'right' }}>of {cash(full)}</T>}</View>}
                  </Row>);
              })}
            </View>
          ))}
          <View style={s.end}>
            <Stepper label="Cushion for surprises" less="Smaller cushion" more="Bigger cushion" shown={`${now.cushion}%`} onStep={(by) => p.act({ cushion: Math.max(0, Math.min(50, now.cushion + by * 5)) }, 'changing the cushion')} style={{ width: 190 }} />
            <T kind="small" style={{ flex: 1, minWidth: 200 }}>Something always costs more than you planned. This adds {cash(t.over.a)} to the A budget and {cash(t.over.b)} to the B. Investors expect to see it, and they call it a contingency.</T>
          </View>
          <View style={{ gap: 10 }}>
            <T kind="h2" accessibilityRole="header">Take it with you</T>
            <View style={s.line}><Btn onPress={() => setSheet('a')}>Budget for investors</Btn><Btn onPress={() => setSheet('b')}>B budget on paper</Btn><SaveSheet path={`/api/projects/${x.project.id}/budgets.csv`} name="two-budgets.csv">Both as a spreadsheet</SaveSheet></View>
            <T kind="small">The one for investors has only the A budget on it, and says nothing about the B.</T>
          </View>
          {all.reportOn && (
            <View style={{ gap: 8 }}>
              <T kind="h2" accessibilityRole="header">Spend against it</T>
              <T style={{ maxWidth: 640 }}>{all.inPlan?.lines ? `Your B budget is in the Budget Report, ${cash(all.inPlan.cents)} across ${all.inPlan.lines} ${all.inPlan.lines === 1 ? 'line' : 'lines'}.${all.inPlan.cents !== t.B ? ' It has changed here since.' : ''}` : 'Put your B budget in the Budget Report, and approved hours and receipts are counted against it.'}</T>
              {ask ? <Ask title="Make the B budget the plan?" yes={a.busy ? 'Working on it' : 'Yes, use it'} busy={a.busy} onYes={usePlan} onNo={() => setAsk(false)}><T kind="small">Each line that costs cash goes in the Budget Report. Lines you added there yourself stay as they are.{t.open ? ` ${t.open === 1 ? 'One line goes' : `${t.open} lines go`} in at full price, because nobody has answered ${t.open === 1 ? 'it' : 'them'} yet.` : ''}</T></Ask> : (!all.inPlan?.lines || all.inPlan.cents !== t.B) && t.B > 0 && <Btn onPress={() => { say(''); setAsk(true); }}>{all.inPlan?.lines ? 'Update the Budget Report' : 'Use it in the Budget Report'}</Btn>}
              {said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error} />
            </View>
          )}
        </>
      )}
    </View>
  );
}
// Always side by side, because they're one sum. On a small phone the difference goes underneath.
const Figure = ({ label, cents, color, say, room, wide }) => <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: wide ? '100%' : room < 420 ? '40%' : 0, maxWidth: wide ? undefined : 260 }}><T kind="small">{label}</T><T kind="title" color={color} style={room < 560 ? { fontSize: 27, lineHeight: 33 } : { fontSize: 34, lineHeight: 40 }}>{cash(cents)}</T><T kind="small">{say}</T></View>;
const Num = ({ label, cents, color }) => <View style={{ width: 92 }}><T kind="small" style={{ textAlign: 'right' }} color={c.faint}>{label}</T><T style={{ textAlign: 'right' }} color={color}>{cash(cents)}</T></View>;

function Start({ x, p, add }) {
  const offers = B.offersOf({ scenes: p.all.scenes, shoot: p.all.shoot, now: p.now }); const script = offers.some((g) => B.FROM_SCRIPT.includes(g.id));
  return (
    <View style={{ gap: 16, maxWidth: 620 }}>
      <T>One list, priced twice. The A budget is what the film costs if you pay full price for everything, and it's the one you show investors. The B budget is what it costs you, once you count the camera you own, the diner you can borrow and the friends who said yes.</T>
      <T>{script ? 'Your breakdown already says who and what the film needs. Start from that, and add the prices as you find them.' : 'There\'s no script breakdown yet, so this starts with a small crew, the equipment and what every shoot has to pay for. The cast, places and props join in once the script is broken down.'}</T>
      <View style={s.line}><Btn main onPress={() => x.card.show({ kind: 'fill', id: 'fill' })}>{script ? 'Fill it from your breakdown' : 'Fill in the usual lines'}</Btn><Btn onPress={add}>Start with one line</Btn></View>
      <T kind="small">The app never makes up a price. You type what things cost where you are.</T>
    </View>
  );
}

function OnPaper({ x, kind, now, shoot, onBack }) {
  const a = useAction(); const [said, say] = useState(''); const blocks = (kind === 'a' ? aPaper : bPaper)({ project: x.project, studio: x.studio, today: todayIs() }, now, shoot); const name = `${x.project.title}, ${kind === 'a' ? 'budget' : 'B budget'}`;
  const print = () => (PREVIEW ? say('In the real app, this opens the print window, where you can also save a PDF.') : a.run(() => printPage(pageHtml(name, blocks))));
  return <View style={{ gap: 14, maxWidth: 820 }}><View style={[s.line, { justifyContent: 'space-between' }]}><Btn small quiet onPress={onBack}>Back to the budgets</Btn><Btn small main onPress={print}>Print or save as PDF</Btn></View>{said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error} /><Paper label={name} blocks={blocks} /></View>;
}
const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 }, undo: { width: 36, height: 36, borderRadius: 5, alignItems: 'center', justifyContent: 'center' }, line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 10 },
  figures: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 22, rowGap: 14 }, key: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 5 }, keyOne: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  note: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: 14, borderRadius: 6, borderWidth: 1, borderColor: c.line, backgroundColor: c.head }, catHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 12 }, end: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: c.line },
});
