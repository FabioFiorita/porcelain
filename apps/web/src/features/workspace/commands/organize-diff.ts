import { useAtom } from '@effect/atom-react';
import { Cause, Exit } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { organizeBranchDiff } from '@porcelain/client/changes';
import {
  organizeErrorMessage,
  type ReviewScope,
} from '@porcelain/client/changes/rules';
import { useQuickModel } from '@/features/git-actions/index';
import type { ConnectionContext } from '@/shared/workspace/connection';
import { organizedDiff } from '../store';

export function useOrganizeDiff(
  scope: ReviewScope,
  context: ConnectionContext,
  base: string,
) {
  const { model, missing } = useQuickModel(scope, context);
  const [saved, save] = useAtom(organizedDiff(scope.worktreeId));
  const [result, submit] = useAtom(
    organizeBranchDiff({ connection: context.connection, scope }),
    { mode: 'promiseExit' },
  );
  return {
    organized: saved?.base === base ? saved : undefined,
    working: result.waiting,
    failure:
      AsyncResult.isFailure(result) && !result.waiting
        ? organizeErrorMessage(Cause.squash(result.cause))
        : undefined,
    missing,
    ready: model !== undefined,
    organize: async () => {
      if (model === undefined || result.waiting) return false;
      const exit = await submit({ base, model });
      if (!Exit.isSuccess(exit)) return false;
      save({ base, headOid: exit.value.headOid, groups: exit.value.groups });
      return true;
    },
  };
}
