import { DateTime, Effect, Option } from 'effect';
import { AsyncResult, Atom, Reactivity } from 'effect/reactivity';
import type { WalkthroughConversationsResponse } from '@porcelain/contracts/walkthroughs';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import { requestApi } from '../../../shared/api/client.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';
import {
  commandView,
  settledFailure,
} from '../../../shared/api/command-view.ts';
import { queryKeys } from '../../../shared/api/query-keys.ts';
import { callDecision, callDecisionRequest } from '../rules/briefing.ts';
import { conversationFailure } from '../rules/conversations.ts';
import { readWalkthroughConversations } from '../queries/conversations.ts';

type CallTarget = WorktreeSelection & {
  readonly runId: string;
  readonly step: number;
  readonly call: number;
};

type Decision = WalkthroughConversationsResponse['decisions'][number];

export type WalkthroughCallDecision = {
  readonly decision:
    | (Omit<Decision, 'decidedBy'> & {
        readonly decidedBy?: Decision['decidedBy'];
      })
    | undefined;
  readonly ready: boolean;
  readonly pending: boolean;
  readonly failure: string | undefined;
};

const key = ({ connection, scope, runId, step, call }: CallTarget) => ({
  connection,
  scope: { projectId: scope.projectId, worktreeId: scope.worktreeId },
  runId,
  step,
  call,
});

const pendingDecision = Atom.family((_target: CallTarget) =>
  Atom.make<WalkthroughCallDecision['decision']>(undefined),
);

export const decideWalkthroughCall = Atom.family(
  ({ connection, scope, runId, step, call }: CallTarget) =>
    clientRuntime(connection).fn(
      Effect.fn('Walkthroughs.decideCall')(function* (
        input: {
          readonly decided: boolean;
          readonly option?: string | undefined;
        },
        get: Atom.FnContext,
      ) {
        get.set(
          pendingDecision({ connection, scope, runId, step, call }),
          input.decided
            ? {
                step,
                call,
                option: input.option,
                decidedAt: DateTime.formatIso(yield* DateTime.now),
              }
            : undefined,
        );
        const view = yield* requestApi(connection, (api) =>
          api.walkthroughs.decideWalkthroughCall({
            params: { worktreeId: scope.worktreeId, runId, step, call },
            payload: callDecisionRequest(input),
          }),
        );
        yield* Reactivity.invalidate([
          queryKeys.reviewSurface(connection.environmentId, scope, [
            'walkthrough-conversations',
          ]),
        ]);
        return view;
      }),
    ),
);

export const walkthroughCallDecision = Atom.family((target: CallTarget) =>
  commandView(
    decideWalkthroughCall(key(target)),
    (decided, get): WalkthroughCallDecision => {
      const { connection, scope, runId, step, call } = key(target);
      const read = get(
        readWalkthroughConversations({ connection, scope, runId }),
      );
      const view = Option.getOrUndefined(AsyncResult.value(read));
      const pending = get(pendingDecision(key(target)));
      const decisions =
        AsyncResult.isSuccess(decided) &&
        AsyncResult.isSuccess(read) &&
        decided.timestamp > read.timestamp
          ? decided.value.decisions
          : view?.decisions;
      return {
        decision: decided.waiting
          ? pending
          : callDecision(decisions, step, call),
        ready: view !== undefined,
        pending: decided.waiting,
        failure:
          settledFailure(decided, conversationFailure) ??
          (AsyncResult.isFailure(read)
            ? 'Decisions could not be read.'
            : undefined),
      };
    },
  ),
);
