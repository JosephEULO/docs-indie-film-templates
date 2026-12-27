// Someone's own copy of a call sheet, wherever they opened it from: the link they were sent, or their dashboard.
import { useState } from 'react';
import { View } from 'react-native';
import { get, post, PREVIEW } from '../lib/api';
import { useAction, useLayout, useLoad } from '../lib/hooks';
import { sheetBlocks } from '../lib/paper';
import { pageHtml } from '../lib/paperHtml';
import { printPage } from '../lib/print';
import PhoneSheet from './PhoneSheet';
import { Btn, ErrorNote, Loading } from './ui';

export default function SheetPage({ path, insets }) {
  const { layout } = useLayout(); const a = useAction(); const [yes, setYes] = useState(false); const r = useLoad(() => get(path), [path]); const p = r.data;
  if (!p) return r.error ? <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 12 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />;
  return (
    <PhoneSheet p={p} id={p.you.personId} layout={layout} insets={insets} confirmed={yes || Boolean(p.you.confirmedAt)} busy={a.busy} error={a.error}
      onConfirm={() => a.run(async () => { await post(`${path}/confirm`); setYes(true); })}
      onPrint={PREVIEW ? undefined : () => a.run(() => printPage(pageHtml(`${p.project.title}, day ${p.sheet.dayNumber}`, sheetBlocks(p, p.you.personId))))} />
  );
}
