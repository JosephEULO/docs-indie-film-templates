// Your own call sheet, opened from your dashboard while you're signed in. The same page as the link you were sent.
import { useLocalSearchParams } from 'expo-router';
import { useLayout } from '../../lib/hooks';
import SheetPage from '../../components/SheetPage';
import Workspace from '../../components/Workspace';

export default function MyCall() {
  const { id } = useLocalSearchParams(); const { insets } = useLayout();
  return <Workspace title="Your call sheet" back={{ to: '/', label: 'Back to your dashboard' }}><SheetPage path={`/api/me/calls/${id}`} insets={{ left: 0, right: 0, bottom: insets.bottom }} /></Workspace>;
}
