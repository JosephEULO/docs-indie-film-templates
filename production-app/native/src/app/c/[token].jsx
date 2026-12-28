// The link in someone's call sheet message. No account needed: the link went only to them.
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useLayout } from '../../lib/hooks';
import SheetPage from '../../components/SheetPage';

export default function MySheet() {
  const { token } = useLocalSearchParams(); const { insets } = useLayout();
  return <View style={{ flex: 1, paddingTop: insets.top }}><SheetPage path={`/api/c/${token}`} insets={insets} /></View>;
}
