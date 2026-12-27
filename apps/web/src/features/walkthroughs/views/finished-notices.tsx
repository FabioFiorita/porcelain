import { useState } from 'react';
import { useAtomMount, useAtomValue } from '@effect/atom-react';
import {
  startedWalkthroughs,
  type StartedWalkthrough,
} from '@porcelain/client/walkthroughs';
import { finishedNotice } from '../commands/finished-notice';

type Open = (started: StartedWalkthrough) => void;

function FinishedNotice({
  started,
  onOpen,
}: {
  started: StartedWalkthrough;
  onOpen: Open;
}) {
  const [notice] = useState(() =>
    finishedNotice(started, () => onOpen(started)),
  );
  useAtomMount(notice);
  return null;
}

export function FinishedWalkthroughNotices({ onOpen }: { onOpen: Open }) {
  return useAtomValue(startedWalkthroughs).map((started) => (
    <FinishedNotice key={started.runId} started={started} onOpen={onOpen} />
  ));
}
