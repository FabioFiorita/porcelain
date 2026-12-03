import { useAtom } from '@effect/atom-react';
import { Exit } from 'effect';
import { openPullRequestWorktree } from '@porcelain/client/projects';
import type { RuntimeConnection } from '@porcelain/client/transport';
import { useWriteAllowed } from '../../access';
import { useProjectSelectionCommands } from './selection';

export function useReviewPullRequest(
  connection: RuntimeConnection,
  projectId: string,
) {
  const [result, open] = useAtom(
    openPullRequestWorktree({ connection, projectId }),
    { mode: 'promiseExit' },
  );
  const selection = useProjectSelectionCommands();
  const allowed = useWriteAllowed(connection.environmentId);
  const select = (worktreeId: string, onDone: () => void) =>
    selection.submit(
      {
        kind: 'workspace',
        environmentId: connection.environmentId,
        projectId,
        worktreeId,
      },
      onDone,
    );
  return {
    result,
    selection: selection.result,
    pending: result.waiting || selection.pending > 0,
    submit: (
      pull: {
        number: number;
        baseBranch: string;
        worktreeId: string | undefined;
        automatic: boolean;
      },
      onDone: () => void,
    ) => {
      if (!allowed()) return;
      if (pull.worktreeId) {
        select(pull.worktreeId, onDone);
        return;
      }
      void open(pull).then((exit) => {
        if (Exit.isSuccess(exit)) select(exit.value.worktreeId, onDone);
      });
    },
  };
}
