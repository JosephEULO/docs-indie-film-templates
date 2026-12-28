// The vision book for an idea that isn't a project yet.
import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useLayout } from '../../../../lib/hooks';
import { nameOf } from '../../../../lib/story';
import { studioBar } from '../../../../lib/youGot';
import PageBar from '../../../../components/PageBar';
import Vision, { useBook } from '../../../../components/Vision';
import { VisionPanel, visionTitle } from '../../../../components/VisionCard';
import Workspace from '../../../../components/Workspace';

export default function VisionScreen() { const { id, item } = useLocalSearchParams(); return <Open key={item} id={id} itemId={item} />; }

function Open({ id, itemId }) {
  const p = useBook(itemId); const { layout } = useLayout(); const [open, show] = useState(null); const { all } = p;
  return (
    <Workspace title={all ? nameOf(all.item) : 'Story Department'} under={all?.studio.name} back={{ to: `/studio/${id}/story/${itemId}`, label: 'Back to the idea' }} beside="right"
      right={open ? { label: visionTitle(open), icon: 'card', wide: true, now: open.id, onClose: () => { if (layout !== 'desk') show(null); }, body: <VisionPanel key={open.id} p={p} open={open} show={show} /> } : null}
      bar={all?.pagesOn ? (x) => <PageBar current="story" to={studioBar(id, { story: true, list: all.listOn })} {...x} /> : null}>
      <Vision p={p} sel={open?.id} pick={show} />
    </Workspace>
  );
}
