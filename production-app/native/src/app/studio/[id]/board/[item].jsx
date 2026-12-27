// The story board for an idea that isn't a project yet.
import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useLayout } from '../../../../lib/hooks';
import { nameOf } from '../../../../lib/story';
import { studioBar } from '../../../../lib/youGot';
import Board from '../../../../components/Board';
import { BoardPanel, boardTitle } from '../../../../components/BoardCard';
import PageBar from '../../../../components/PageBar';
import { usePlan } from '../../../../components/Plan';
import Workspace from '../../../../components/Workspace';

export default function BoardScreen() { const { id, item } = useLocalSearchParams(); return <Open key={item} id={id} itemId={item} />; }

function Open({ id, itemId }) {
  const p = usePlan(itemId); const router = useRouter(); const { layout } = useLayout(); const [open, show] = useState(null); const { all } = p; const plan = `/studio/${id}/plan/${itemId}`;
  return (
    <Workspace title={all ? nameOf(all.item) : 'Story Department'} under={all?.studio.name} back={{ to: plan, label: 'Back to the logline and beats' }} beside="right"
      right={open ? { label: boardTitle(open), icon: 'card', wide: true, now: open.id, onClose: () => { if (layout !== 'desk') show(null); }, body: <BoardPanel key={open.id} p={p} open={open} show={show} /> } : null}
      bar={all?.pagesOn ? (x) => <PageBar current="story" to={studioBar(id, { story: true, list: all.listOn })} {...x} /> : null}>
      <Board p={p} sel={open?.id} pick={show} onPlan={() => router.navigate(plan)} />
    </Workspace>
  );
}
