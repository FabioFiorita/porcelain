import { router } from 'expo-router';
import { Effect, Option, Schema } from 'effect';
import { Atom } from 'effect/reactivity';
import { connectionErrorMessage } from '@porcelain/client/access/rules';
import { ProjectSelectionCommands } from '@porcelain/client/projects';
import { notify } from '../../../shared/application/notify';
import {
  clientRuntime,
  selectionState,
  shellStartup,
} from '../../../shared/application/store';
import { tabHref } from '../../../shared/rules/tab-href';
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

const open = clientRuntime.fn((data: unknown, get) =>
  Effect.gen(function* () {
    const walkthrough = read(data);
    if (Option.isNone(walkthrough)) return;
    yield* get.result(shellStartup);
    const selection = yield* ProjectSelectionCommands;
    yield* selection.execute({ kind: 'workspace', ...walkthrough.value });
    router.dismissTo(tabHref('walkthrough'));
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

export const openNotifiedWalkthrough = Atom.make((get) => {
  const { registry } = get;
  get.mount(open);
  get.addFinalizer(showNotificationsUnless(selected));
  get.addFinalizer(onNotificationOpened((data) => registry.set(open, data)));
});
