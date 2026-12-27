import { COMMIT_MESSAGE_BYTES } from '@porcelain/contracts/shared';
import { useAtom, useAtomSet } from '@effect/atom-react';
import { Atom, AsyncResult } from 'effect/reactivity';
import { Cause, Effect } from 'effect';
import { useState } from 'react';
import type {
  FormAction,
  ActionInput,
  GitNotice,
  GitScope,
  GitActionStatus,
} from '@porcelain/client/git-actions/rules';
import {
  doneNotice,
  expectationFor,
  gitErrorMessage,
  receiptFailed,
} from '@porcelain/client/git-actions/rules';
import { lookAgainGitAction } from '@porcelain/client/git-actions';
import { useGitAction } from './run-action';
import { type ConnectionContext } from '@/shared/workspace/connection';

export function useActionForm(
  scope: GitScope,
  action: FormAction,
  context: ConnectionContext,
  {
    expectedStatus,
    branch,
    onBusy,
    onDone,
    onLookAgain,
  }: {
    expectedStatus: GitActionStatus;
    branch: GitActionStatus['branch'];
    onBusy: (busy: boolean) => void;
    onDone: (notice: GitNotice) => void;
    onLookAgain?: (() => Promise<void>) | undefined;
  },
) {
  const git = useGitAction(scope, action, context);
  const [lookCommand] = useState(() =>
    Atom.fn(
      (input: {
        read: Effect.Effect<void, Cause.UnknownError>;
        startNew: ReturnType<ReturnType<typeof useGitAction>['startNew']>;
      }) => lookAgainGitAction(input.read, input.startNew),
    ),
  );
  const [look, reread] = useAtom(lookCommand, { mode: 'promiseExit' });
  const resetLook = useAtomSet(lookCommand);
  const busy = git.execution.waiting || git.recovered.waiting || look.waiting;
  const uncertain = Boolean(git.operation && !git.canStartNew);
  const failure = (result: AsyncResult.AsyncResult<unknown, unknown>) =>
    AsyncResult.isFailure(result) ? Cause.squash(result.cause) : null;
  const readLook = onLookAgain
    ? Effect.tryPromise({
        try: onLookAgain,
        catch: (cause) => new Cause.UnknownError(cause, gitErrorMessage(cause)),
      })
    : Effect.void;
  const finish = (
    input: ActionInput | undefined,
    receipt: Effect.Success<ReturnType<typeof git.recover>>,
  ) =>
    Effect.sync(() => {
      if (!input || input.action === 'switch' || input.action === 'discard')
        return;
      if (receiptFailed(receipt)) return;
      onDone(doneNotice(input, receipt.state, branch));
    });
  return {
    operation: git.operation,
    messageLimit: COMMIT_MESSAGE_BYTES,
    outcome: git.operation?.receipt,
    busy,
    uncertain,
    error: failure(look) ?? failure(git.recovered) ?? failure(git.execution),
    onSubmit: (input: ActionInput) => {
      if (busy || uncertain) return;
      onBusy(true);
      resetLook(Atom.Reset);
      git.reset();
      Effect.runFork(
        git
          .run(
            input,
            expectationFor(
              expectedStatus,
              expectedStatus.files?.map((file) => file.path) ?? [],
              undefined,
              true,
            ),
          )
          .pipe(
            Effect.ensuring(Effect.sync(() => onBusy(false))),
            Effect.flatMap((receipt) => finish(input, receipt)),
            Effect.ignore,
          ),
      );
    },
    lookAgain: () => {
      if (!onLookAgain || busy) return;
      git.reset();
      void reread({
        read: readLook,
        startNew: git.startNew(),
      });
    },
    checkOutcome: () => {
      git.reset();
      resetLook(Atom.Reset);
      const input = git.operation?.request.input;
      Effect.runFork(
        git.recover().pipe(
          Effect.flatMap((receipt) => finish(input, receipt)),
          Effect.ignore,
        ),
      );
    },
  };
}
