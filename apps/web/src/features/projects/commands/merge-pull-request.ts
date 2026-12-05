import { useAtomSet, useAtomValue } from '@effect/atom-react';
import { Exit } from 'effect';
import {
  pullRequestActions,
  submitPullRequestMerge,
} from '@porcelain/client/projects';
import type { MergePullRequestRequest } from '@porcelain/contracts/projects';
import type { Connection as RuntimeConnection } from '@/shared/workspace/connection';
import { notify } from '@/shared/views/notify';

export function useMergePullRequest(
  connection: RuntimeConnection,
  projectId: string,
  number: number,
  onMerged: () => void,
) {
  const target = { connection, projectId, number };
  const run = useAtomSet(submitPullRequestMerge(target), {
    mode: 'promiseExit',
  });
  return {
    ...useAtomValue(pullRequestActions(target)).merge,
    submit: async (payload: MergePullRequestRequest) => {
      const exit = await run(payload);
      if (!Exit.isSuccess(exit)) return;
      onMerged();
      notify(exit.value);
    },
  };
}
