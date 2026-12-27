import { useState } from 'react';
import { View } from 'react-native';
import { post } from '../lib/api';
import { useAction } from '../lib/hooks';
import { useSession } from '../lib/session';
import { Btn, ErrorNote, Field, T } from './ui';

export function NewStudio({ onMade }) {
  const { me } = useSession(); const [name, setName] = useState(''); const a = useAction();
  if (!me.canCreateStudios) return <T kind="small">Ask a Super Admin for access to start a studio. You can still work on projects you're invited to.</T>;
  const make = () => a.run(async () => { const r = await post('/api/studios', { name: name.trim() }); setName(''); onMade(r.id); });
  return <View style={{ alignSelf: 'stretch' }}><Field label="Studio name" value={name} onChangeText={setName} maxLength={80} placeholder="First Frame Films" onSubmitEditing={() => name.trim() && make()} /><Btn style={{ marginTop: 12 }} disabled={a.busy || !name.trim()} onPress={make}>{a.busy ? 'Creating…' : 'Create studio'}</Btn><ErrorNote error={a.error} /></View>;
}
export function RequestAccess() {
  const { me, reload } = useSession(); const [note, setNote] = useState(''); const [at, setAt] = useState(me.accessRequestedAt); const a = useAction();
  if (at) return <T>We have your request. You'll be able to start a studio here once you're invited.</T>;
  return <View style={{ alignSelf: 'stretch' }}><Field label="What would you like to make? (optional)" value={note} onChangeText={setNote} multiline maxLength={500} /><Btn main style={{ marginTop: 12 }} disabled={a.busy} onPress={() => a.run(async () => { const r = await post('/api/access/request', { note }); if (r.open) reload(); else setAt(r.requestedAt); })}>{a.busy ? 'Sending…' : 'Request access'}</Btn><ErrorNote error={a.error} /></View>;
}
