import { useState } from 'react';
import { useAtomRef, useAtomValue } from '@effect/atom-react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { useNavigate, useRouter } from '@tanstack/react-router';
import {
  deleteWorktree,
  readInventory,
  recoverWorktreeBranchSwitch,
  switchWorktreeBranch,
  readWorktreeBranchSwitch,
  type WorktreeCleanupRequest,
  type WorktreeCleanupPlan,
} from '@porcelain/client/projects';
import type { Connection } from '@/shared/workspace/connection';
import { useLocalConnection } from '@/features/access';
import { useCommand } from '@/shared/lib/use-command';
import { worktreeLocation } from './worktree-location';

type Selection = {
  connection: Connection;
  scope: { projectId: string; worktreeId: string };
};

export function useDeleteWorktreeAction(
  selection: Selection,
  onDone: () => void,
) {
  const [result, run] = useCommand(deleteWorktree(selection));
  const local = useLocalConnection();
  const router = useRouter();
  const navigate = useNavigate();
  const inventory = useAtomValue(readInventory(selection.connection));
  const { projectId } = selection.scope;
  const main = Option.getOrUndefined(AsyncResult.value(inventory))
    ?.projects.find((project) => project.id === projectId)
    ?.worktrees.find((worktree) => worktree.main && worktree.available);
  return {
    result,
    submit: (
      request: WorktreeCleanupRequest,
      onPlan: (plan: WorktreeCleanupPlan) => void,
      onFailure: () => void,
    ) =>
      run(request).then(async (answer) => {
        if (!answer.deleted) {
          onPlan(answer.plan);
          return;
        }
        onDone();
        const params = router.state.matches.at(-1)?.params;
        if (
          !answer.plan.worktreePath ||
          !params ||
          !('worktreeId' in params) ||
          !('projectId' in params) ||
          params.worktreeId !== selection.scope.worktreeId ||
          params.projectId !== selection.scope.projectId
        )
          return;
        const environmentId =
          'environmentId' in params
            ? params.environmentId
            : local?.environmentId;
        if (environmentId !== selection.connection.environmentId) return;
        const remote =
          environmentId === local?.environmentId ? null : environmentId;
        await navigate({
          ...(main && environmentId
            ? worktreeLocation({ remote, projectId, worktreeId: main.id })
            : { to: '/' }),
          replace: true,
        });
      }, onFailure),
  };
}

export function useSwitchWorktreeBranchAction(selection: Selection) {
  const [result, run] = useCommand(switchWorktreeBranch(selection));
  const [recovered, recover] = useCommand(
    recoverWorktreeBranchSwitch(selection),
  );
  const [recovering, setRecovering] = useState(false);
  const { unresolved } = useAtomRef(readWorktreeBranchSwitch(selection));
  return {
    result: recovering ? recovered : result,
    pending: result.waiting || recovered.waiting,
    unresolved,
    submit: (chosen: string | undefined, onDone: () => void) => {
      setRecovering(unresolved);
      let request;
      if (unresolved) request = recover(undefined);
      else if (chosen) request = run(chosen);
      else return;
      return request.then(
        (receipt) => {
          if (receipt.state === 'succeeded' || receipt.state === 'no-change')
            onDone();
        },
        () => undefined,
      );
    },
  };
}
