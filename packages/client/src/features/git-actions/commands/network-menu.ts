import { Cause, Effect, Option } from 'effect';
import { AsyncResult, Atom, AtomRegistry } from 'effect/reactivity';
import { readChanges, readGitStatus } from '../../changes/queries/changes.ts';
import { readReviewGitSettingsView } from '../../preferences/queries/review-git-settings.ts';
import {
  confirmedReviewGitSettings,
  reviewGitSettingsBlock,
} from '../../preferences/rules/review-git-settings.ts';
import type { GitConnection } from '../ports/git-connection.ts';
import type { Operation } from '../ports/operation-store.ts';
import type { GitScope } from '../rules/git-action.ts';
import { gitErrorMessage, type GitNotice } from '../rules/feedback.ts';
import { networkTitle, type NetworkAction } from '../rules/network.ts';
import { networkActionBlocker } from '../rules/network-availability.ts';
import { networkActionText } from '../rules/push-target.ts';
import {
  networkMenuAttemptNotice,
  networkMenuFeedback,
  networkMenuNotice,
  type NetworkMenuAttempt,
} from '../queries/network-menu.ts';
import {
  readGitActionCommands,
  recoverGitAction,
} from './git-action-controller.ts';
import {
  recoverNetworkAction,
  runNetworkAction,
  type GitMenuControls,
} from './git-menu.ts';

type Selection = { connection: GitConnection; scope: GitScope };

const NOT_READY = 'Git actions are not ready yet. Try again.';

export type NetworkMenuActivity = {
  running:
    | { action: NetworkAction; operation: Operation; checking: boolean }
    | undefined;
  result: GitNotice | null;
  retryAction: NetworkAction | undefined;
};

export type NetworkMenu = NetworkMenuActivity & {
  actions: Record<
    NetworkAction,
    { label: string; blocker: string | undefined; pending: boolean }
  >;
  statusFailed: boolean;
};

const key = ({ connection, scope }: Selection) => ({ connection, scope });

export const networkMenuActivity = Atom.family((selection: Selection) =>
  Atom.readable((get): NetworkMenuActivity => {
    const { connection, scope } = selection;
    get.addFinalizer(
      connection.operations.state.subscribe(() => get.refreshSelf()),
    );
    const feedback = networkMenuFeedback(
      connection.operations.state.value,
      scope,
      get(networkMenuNotice(key(selection))),
    );
    const running = feedback.running;
    return {
      running: running && {
        ...running,
        checking: get(
          recoverGitAction({ connection, scope, action: running.action }),
        ).waiting,
      },
      result: feedback.result,
      retryAction: feedback.retryAction,
    };
  }),
);

export const networkMenu = Atom.family((selection: Selection) =>
  Atom.readable((get): NetworkMenu => {
    const { connection, scope } = selection;
    const activity = get(networkMenuActivity(key(selection)));
    const status = get(readGitStatus(key(selection)));
    const settings = get(readReviewGitSettingsView(connection));
    const looked = Option.getOrUndefined(AsyncResult.value(status));
    const pullBlock = reviewGitSettingsBlock(settings);
    const state = (action: NetworkAction) => ({
      label: networkActionText(action, looked?.branch),
      ...availability(action),
    });
    const availability = (action: NetworkAction) => {
      const pending =
        !looked ||
        !AsyncResult.isSuccess(
          get(readGitActionCommands({ connection, scope, action })),
        );
      if (activity.running)
        return { pending, blocker: 'A Git action is in progress.' };
      if (AsyncResult.isFailure(status))
        return {
          pending,
          blocker: 'Read Git status again before continuing.',
        };
      return {
        pending,
        blocker:
          pending || !looked
            ? undefined
            : (networkActionBlocker(action, looked, pullBlock) ?? undefined),
      };
    };
    return {
      ...activity,
      actions: {
        fetch: state('fetch'),
        pull: state('pull'),
        push: state('push'),
      },
      statusFailed: AsyncResult.isFailure(status),
    };
  }),
);

function attemptControls(
  registry: AtomRegistry.AtomRegistry,
  selection: Selection,
  attempt: NetworkMenuAttempt,
) {
  const { connection, scope } = selection;
  let outcome: GitNotice | undefined;
  const remember = (notice: GitNotice) => {
    outcome = notice;
    const result = networkMenuAttemptNotice(
      connection.operations.state.value,
      scope,
      attempt,
      notice,
    );
    if (result) registry.set(networkMenuNotice(key(selection)), result);
  };
  const settings = registry.get(readReviewGitSettingsView(connection));
  const strategy = confirmedReviewGitSettings(settings)?.pullStrategy;
  const controls: GitMenuControls = {
    details: {
      result: registry.get(readGitStatus(key(selection))),
      read: () =>
        AtomRegistry.getResult(registry, readGitStatus(key(selection)), {
          suspendOnWaiting: true,
        }).pipe(
          Effect.mapError(
            (cause) => new Cause.UnknownError(cause, gitErrorMessage(cause)),
          ),
        ),
    },
    enableDetails: () => undefined,
    pull: strategy
      ? { kind: 'ready', strategy }
      : {
          kind: 'blocked',
          reason:
            reviewGitSettingsBlock(settings) ??
            'Changes & Git settings for this computer are unavailable.',
        },
    notify: remember,
    onProgress: () => undefined,
    onResult: remember,
  };
  return { controls, remember, outcome: () => outcome };
}

const settledStatus = Effect.fn('NetworkMenu.settledStatus')(function* (
  registry: AtomRegistry.AtomRegistry,
  selection: Selection,
) {
  const status = readGitStatus(key(selection));
  const shown = registry.get(status);
  if (AsyncResult.isSuccess(shown) && shown.waiting)
    yield* AtomRegistry.getResult(registry, status, {
      suspendOnWaiting: true,
    }).pipe(Effect.ignore);
});

const runNetwork = Effect.fn('NetworkMenu.run')(function* (
  registry: AtomRegistry.AtomRegistry,
  selection: Selection,
  action: NetworkAction,
) {
  const { connection, scope } = selection;
  const previous = networkMenuFeedback(connection.operations.state.value, scope)
    .selected?.operation;
  registry.set(networkMenuNotice(key(selection)), {
    action,
    notice: null,
    operation: previous,
  });
  const attempt: NetworkMenuAttempt = { action, previous };
  yield* settledStatus(registry, selection);
  const { blocker } = registry.get(networkMenu(key(selection))).actions[action];
  const commands = registry.get(
    readGitActionCommands({ connection, scope, action }),
  );
  const { controls, remember, outcome } = attemptControls(
    registry,
    selection,
    attempt,
  );
  if (blocker || !AsyncResult.isSuccess(commands)) {
    remember({
      title: `${networkTitle(action)} did not run`,
      description: blocker ?? NOT_READY,
      type: 'error',
    });
    return outcome();
  }
  const runner = commands.value;
  const status = controls.details.result;
  const shown = AsyncResult.isSuccess(status)
    ? status.value.branch
    : Option.getOrUndefined(
        AsyncResult.value(registry.get(readChanges(key(selection)))),
      )?.branch;
  yield* runNetworkAction(
    controls,
    {
      run: (input, expected) =>
        runner.run(input, expected, (request) => {
          attempt.request = request;
        }),
    },
    action,
    shown,
  );
  return outcome();
});

export const runNetworkMenuAction = Atom.family((selection: Selection) =>
  Atom.fn(
    (action: NetworkAction, get) => runNetwork(get.registry, selection, action),
    { concurrent: true },
  ).pipe(Atom.keepAlive),
);

export const retryNetworkMenuAction = Atom.family((selection: Selection) =>
  Atom.fn(
    Effect.fnUntraced(function* (_: void, get: Atom.FnContext) {
      const action = networkMenuFeedback(
        selection.connection.operations.state.value,
        selection.scope,
        get.registry.get(networkMenuNotice(key(selection))),
      ).retryAction;
      return action
        ? yield* runNetwork(get.registry, selection, action)
        : undefined;
    }),
    { concurrent: true },
  ).pipe(Atom.keepAlive),
);

export const checkNetworkMenuOutcome = Atom.family((selection: Selection) =>
  Atom.fn(
    Effect.fnUntraced(function* (_: void, get: Atom.FnContext) {
      const { connection, scope } = selection;
      const running = networkMenuFeedback(
        connection.operations.state.value,
        scope,
      ).running;
      if (!running) return undefined;
      const { action, operation } = running;
      const { controls, remember, outcome } = attemptControls(
        get.registry,
        selection,
        { action, previous: operation, request: operation.request },
      );
      const commands = get.registry.get(
        readGitActionCommands({ connection, scope, action }),
      );
      if (!AsyncResult.isSuccess(commands)) {
        remember({
          title: `${networkTitle(action)} outcome not confirmed`,
          description: AsyncResult.isFailure(commands)
            ? gitErrorMessage(Cause.squash(commands.cause))
            : NOT_READY,
          type: 'error',
        });
        return outcome();
      }
      yield* recoverNetworkAction(controls, commands.value, running.input);
      return outcome();
    }),
    { concurrent: true },
  ).pipe(Atom.keepAlive),
);

export const refreshNetworkMenuStatus = Atom.family((selection: Selection) =>
  Atom.fnSync((_: void, get) => get.refresh(readGitStatus(key(selection)))),
);
