import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { useAtomValue } from '@effect/atom-react';
import { walkthroughWriter } from '@porcelain/client/projects';
import {
  resolveCommitModel,
  type GitScope,
} from '@porcelain/client/git-actions/rules';
import { usePreferences } from '@/features/preferences/index';
import type { ConnectionContext } from '@/shared/workspace/connection';
import { useCommitModels } from './git-actions';

export function useQuickModel(scope: GitScope, context: ConnectionContext) {
  const { preferences } = usePreferences();
  const models = useCommitModels(context, scope.projectId);
  const { writer, failed } = useAtomValue(
    walkthroughWriter({
      connection: context.connection,
      scope: { projectId: scope.projectId, worktreeId: scope.worktreeId },
    }),
  );
  const known = Option.getOrUndefined(AsyncResult.value(models));
  return {
    model: resolveCommitModel(
      writer || failed || preferences.commitModel ? known : undefined,
      preferences.commitModel,
      writer?.provider,
    ),
    missing: known?.length === 0,
  };
}
