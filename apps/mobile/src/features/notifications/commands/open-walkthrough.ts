import { Effect, Option, Schema } from 'effect';
import { Atom } from 'effect/reactivity';
import { connectionErrorMessage } from '@porcelain/client/access/rules';
import { ProjectSelectionCommands } from '@porcelain/client/projects';
import { notify } from '../../../shared/application/notify';
import {
  tabOpener,
  type Navigation,
} from '../../../shared/application/open-tab';
import {
  clientRuntime,
  selectionState,
  shellStartup,
} from '../../../shared/application/store';
import {
  onNotificationOpened,
  showNotificationsUnless,
} from '../adapters/push-notifications';
import { notifiedWalkthroughSchema } from '../rules/notified-walkthrough';

const read = Schema.decodeUnknownOption(notifiedWalkthroughSchema);

function selected(data: unknown) {
  const { currentEnvironmentId, selections } = selectionState.value;
  return Option.exists(
    read(data),
    ({ environmentId, worktreeId }) =>
      environmentId === currentEnvironmentId &&
      selections[environmentId]?.worktreeId === worktreeId,
  );
}

const selectNotified = clientRuntime.fn(
  ({ data, onSelected }: { data: unknown; onSelected: () => void }, get) =>
    Effect.gen(function* () {
      const walkthrough = read(data);
      if (Option.isNone(walkthrough)) return;
      yield* get.result(shellStartup);
      const selection = yield* ProjectSelectionCommands;
      yield* selection.execute({ kind: 'workspace', ...walkthrough.value });
      onSelected();
    }).pipe(
      Effect.catch((error) =>
        Effect.sync(() =>
          get.set(notify, {
            kind: 'notice',
            title: connectionErrorMessage(error),
          }),
        ),
      ),
    ),
);

export const openNotifiedWalkthrough = Atom.family((navigation: Navigation) =>
  Atom.make((get) => {
    const { registry } = get;
    const openTab = tabOpener(navigation);
    const onSelected = () => openTab('walkthrough', 'over-everything');
    get.mount(selectNotified);
    get.addFinalizer(showNotificationsUnless(selected));
    get.addFinalizer(
      onNotificationOpened((data) =>
        registry.set(selectNotified, { data, onSelected }),
      ),
    );
  }),
);
