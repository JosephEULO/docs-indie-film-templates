// The link in someone's call sheet message. No account needed: the link went only to them.
import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { get, post, PREVIEW } from '../../lib/api';
import { useAction, useLayout, useLoad } from '../../lib/hooks';
import { sheetBlocks } from '../../lib/paper';
import { pageHtml } from '../../lib/paperHtml';
import { printPage } from '../../lib/print';
import PhoneSheet from '../../components/PhoneSheet';
import { Btn, ErrorNote, Loading } from '../../components/ui';

export default function MySheet() {
  const { token } = useLocalSearchParams(); const { layout, insets } = useLayout(); const a = useAction(); const [yes, setYes] = useState(false);
  const r = useLoad(() => get(`/api/c/${token}`), [token]); const p = r.data;
  if (!p) return r.error ? <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 12 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />;
  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <PhoneSheet p={p} id={p.you.personId} layout={layout} insets={insets} confirmed={yes || Boolean(p.you.confirmedAt)} busy={a.busy} error={a.error}
        onConfirm={() => a.run(async () => { await post(`/api/c/${token}/confirm`); setYes(true); })}
        onPrint={PREVIEW ? undefined : () => a.run(() => printPage(pageHtml(`${p.project.title}, day ${p.sheet.dayNumber}`, sheetBlocks(p, p.you.personId))))} />
    </View>
  );
}
