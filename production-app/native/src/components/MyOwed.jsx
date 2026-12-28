// What somebody was promised and what they've been paid, on their own page (module 'obligations'). Only they and the producers see it. It never
// says what the film earned, and only they can say a payment arrived.
import { StyleSheet, View } from 'react-native';
import * as O from '../../../web/src/lib/obligations.js';
import { post } from '../lib/api';
import { useAction } from '../lib/hooks';
import { cash } from '../lib/money';
import { day } from '../lib/schedule';
import { c } from '../theme';
import { Tag } from './CastParts';
import { useAddon } from './DayExtras';
import { Btn, ErrorNote, T } from './ui';

export default function MyOwed({ id }) {
  const r = useAddon(`/api/me/work/${id}/obligations`, [id]); const a = useAction(); const d = r.data; if (r.error) return <ErrorNote error={r.error} />; if (!d || (!d.promises.length && !d.payments.length)) return null;
  const got = (payment) => a.run(async () => { await post(`/api/me/work/${id}/obligations/got`, { payment }); await r.reload(); });
  return (
    <View style={s.panel}><T kind="h2" accessibilityRole="header">What you&apos;re owed later</T>
      {d.promises.map((p, i) => <View key={i} style={s.item}><T>{O.promiseToYou(p, cash)}</T>{p.paid ? <T kind="small">{cash(p.paid)} paid so far</T> : null}</View>)}
      {d.payments.map((p) => <View key={p.id} style={s.row}><View style={{ flex: 1, minWidth: 140 }}><T kind="strong">{p.step === 'work' ? 'Work in return, done' : cash(p.cents)}</T><T kind="small">{[day(p.on), p.step !== 'work' && p.how && O.word(O.HOW, p.how)].filter(Boolean).join(', ')}</T></View>{p.got ? <Tag tone="ok">You got it</Tag> : <Btn small disabled={a.busy} onPress={() => got(p.id)}>I got it</Btn>}</View>)}
      <ErrorNote error={a.error} />
      <T kind="small">Your signed agreement decides what you&apos;re owed and when. If something looks off, ask your producer.</T>
    </View>
  );
}
const s = StyleSheet.create({ panel: { gap: 12, padding: 16, borderRadius: 6, backgroundColor: c.head }, item: { gap: 1, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: c.line }, row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: c.soft } });
