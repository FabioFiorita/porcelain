import { Atom } from 'effect/reactivity';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import { requestApi } from '../../../shared/api/client.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';
import type { PageActivity } from '../../projects/ports/page-activity.ts';
import { walkthroughStanding } from '../queries/standing.ts';
import { walkthroughInView, walkthroughViewKey } from '../store/started.ts';

const markOpened = Atom.family(
  ({ connection, scope, runId }: WorktreeSelection & { runId: string }) =>
    clientRuntime(connection).atom(
      requestApi(connection, (api) =>
        api.walkthroughs.openWalkthrough({
          params: { worktreeId: scope.worktreeId, runId },
        }),
      ),
    ),
);

const pageActive = Atom.family((activity: PageActivity) =>
  Atom.readable((get) => {
    get.addFinalizer(
      activity.subscribe(() => get.setSelf(activity.isActive())),
    );
    return activity.isActive();
  }),
);

export const viewWalkthrough = Atom.family(
  ({
    activity,
    connection,
    scope,
  }: WorktreeSelection & { activity: PageActivity }) =>
    Atom.make((get) => {
      if (!get(pageActive(activity))) return;
      const selection = { connection, scope };
      const key = walkthroughViewKey(selection);
      const inView = get.once(walkthroughInView);
      inView.key = key;
      get.addFinalizer(() => {
        if (inView.key === key) inView.key = undefined;
      });
      const standing = get(walkthroughStanding(selection));
      if (standing && standing.state !== 'writing' && !standing.opened)
        get(markOpened({ ...selection, runId: standing.runId }));
    }),
);
