// Someone's own copy of a call sheet, wherever they opened it from: the link they were sent, or their dashboard.
import { useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { get, post, PREVIEW, SITE } from '../lib/api';
import { useAction, useLayout, useLoad } from '../lib/hooks';
import { sheetBlocks } from '../lib/paper';
import { pageHtml } from '../lib/paperHtml';
import { printPage } from '../lib/print';
import PhoneSheet from './PhoneSheet';
import { Btn, ErrorNote, Loading } from './ui';

export default function SheetPage({ path, insets }) {
  const { layout } = useLayout(); const a = useAction(); const [mine, set] = useState({}); const r = useLoad(() => get(path), [path]); const p = r.data;
  if (!p) return r.error ? <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 12 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />;
  const you = { ...p.you, ...mine }; const own = p.plusOn && !p.test; const link = path.startsWith('/api/c/');
  return (
    <PhoneSheet p={{ ...p, you }} id={you.personId} layout={layout} insets={insets} confirmed={Boolean(you.confirmedAt)} declined={you.declined} busy={a.busy} error={a.error}
      onConfirm={() => a.run(async () => { await post(`${path}/confirm`); set((m) => ({ ...m, confirmedAt: new Date().toISOString(), declined: null })); })}
      onDecline={own ? (reason) => a.run(async () => { const o = await post(`${path}/answer`, { reason }); set((m) => ({ ...m, confirmedAt: null, declined: o.declined })); return true; }) : undefined}
      onShare={own ? (share) => a.run(async () => { const o = await post(`${path}/contact`, { share }); set((m) => ({ ...m, shares: o.shares })); r.reload(); }) : undefined}
      onCalendar={own && link && !PREVIEW ? () => Linking.openURL(`${Platform.OS === 'web' ? '' : SITE}${path}/day.ics`) : undefined}
      onPrint={PREVIEW ? undefined : () => a.run(() => printPage(pageHtml(`${p.project.title}, day ${p.sheet.dayNumber}`, sheetBlocks(p, p.you.personId))))} />
  );
}
