import { Atom } from 'effect/reactivity';
import {
  finishedWalkthrough,
  startedWalkthroughs,
  walkthroughInView,
  walkthroughViewKey,
  type StartedWalkthrough,
} from '@porcelain/client/walkthroughs';
import { notify } from '@/shared/views/notify';

export const finishedNotice = (
  started: StartedWalkthrough,
  onOpen: () => void,
) =>
  Atom.make((get) => {
    const state = get(finishedWalkthrough(started));
    if (state === undefined) return;
    if (get.once(walkthroughInView).key !== walkthroughViewKey(started))
      notify({
        title: state === 'ready' ? 'Walkthrough ready' : 'Walkthrough failed',
        description: started.branch,
        type: state === 'ready' ? 'success' : 'error',
        actionProps: { children: 'Open', onClick: onOpen },
      });
    get.set(
      startedWalkthroughs,
      get
        .once(startedWalkthroughs)
        .filter(({ runId }) => runId !== started.runId),
    );
  });
