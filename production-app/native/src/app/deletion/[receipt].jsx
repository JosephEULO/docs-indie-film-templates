// The link someone kept when they asked to delete their account. It works without signing in, and says only whether it's done and when.
import { ScrollView } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { get } from '../../lib/api';
import { dayOf } from '../../lib/account';
import { useLayout, useLoad } from '../../lib/hooks';
import { Btn, ErrorNote, Loading, T } from '../../components/ui';

const SAY = {
  waiting: (r) => ['Not erased yet', `You asked on ${dayOf(r.requestedAt)}. The account is erased on ${dayOf(r.finishBy)}. To keep it, sign in before then and open Your account.`],
  done: (r) => ['Your account is erased', `It was done on ${dayOf(r.finishedAt)}. Agreements you signed and pay records stay with the productions they belong to.`],
  cancelled: (r) => ['The account was kept', `The request was taken back on ${dayOf(r.finishedAt)}, so nothing was erased.`],
};
export default function Receipt() {
  const { receipt } = useLocalSearchParams(); const { insets } = useLayout(); const r = useLoad(() => get(`/api/deletion-receipt/${encodeURIComponent(receipt)}`), [receipt]); const [title, line] = r.data ? SAY[r.data.status]?.(r.data) ?? SAY.waiting(r.data) : [];
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignSelf: 'center', width: '100%', maxWidth: 520, padding: 24, paddingTop: insets.top + 24, gap: 10 }}>
      <T kind="small">ifc production</T>
      {r.data ? <><T kind="title" accessibilityRole="header">{title}</T><T>{line}</T></> : r.error ? <><T kind="title" accessibilityRole="header">Can't show that</T><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></> : <Loading />}
    </ScrollView>
  );
}
