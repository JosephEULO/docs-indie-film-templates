// On a project's Story page: the idea it grew from, and its working title.
import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { get, patch } from '../lib/api';
import { onNapkin } from '../lib/guide';
import { useAction, useLoad } from '../lib/hooks';
import { c } from '../theme';
import Guide, { useGuide } from './Guide';
import { Napkin, Scenes, useIdea } from './Idea';
import { Btn, ErrorNote, Field, Loading, T } from './ui';

export default function ProjectIdea({ x }) {
  const { project, isProducer, reload } = x; const router = useRouter(); const r = useLoad(() => get(`/api/projects/${project.id}/story`), [project.id]); const [title, setTitle] = useState(project.title); const a = useAction();
  if (!r.data) return r.error ? <><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></> : <Loading />;
  const { items, canEdit, guide } = r.data;
  return (
    <View style={{ gap: 18, maxWidth: 860, width: '100%' }}>
      <T kind="title" accessibilityRole="header">Idea</T>
      {items.map((i) => <One key={i.id} item={i} canEdit={canEdit} guide={guide} />)}
      {!items.length && <T style={{ maxWidth: 560 }}>This project didn't start from an idea here. Ideas and imported scripts live in your studio's Story Department. Turn one into a project and it shows up on this page.</T>}
      {isProducer && <View style={{ maxWidth: 460, gap: 10 }}><Field label="Project's working title" maxLength={120} value={title} onChangeText={setTitle} style={{ marginTop: 0 }} /><Btn small disabled={a.busy || !title.trim() || title.trim() === project.title} onPress={() => a.run(async () => { await patch(`/api/projects/${project.id}`, { title: title.trim() }); await reload(); })}>Change title</Btn><ErrorNote error={a.error} /></View>}
      <Btn quiet onPress={() => router.push(`/studio/${project.studio_id}/story`)}>Open the Story Department</Btn>
    </View>
  );
}
function One({ item, canEdit, guide }) {
  const idea = useIdea(item); const g = useGuide(item.id, { keep: (x) => idea.keep(onNapkin(x)), settle: idea.flush }); const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 14 }}>
      <Napkin item={item} idea={idea} canEdit={canEdit} noTitle /><Scenes item={item} />
      {guide?.on && canEdit && <Btn small onPress={() => setOpen(!open)} accessibilityState={{ expanded: open }}>{open ? 'Close your guide' : 'Talk it over with your guide'}</Btn>}
      {open && <Guide item={item} guide={guide} g={g} style={{ flex: 0, height: 460, borderWidth: 1, borderColor: c.line, borderRadius: 6, backgroundColor: c.head }} />}
    </View>
  );
}
