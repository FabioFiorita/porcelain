import type { CommentOnPullRequestRequest } from '@porcelain/contracts/projects';
import { useAtomSet, useAtomValue } from '@effect/atom-react';
import { Exit } from 'effect';
import {
  pullRequestComment,
  pullRequestRerun,
  rerunPullRequestJobs,
  submitPullRequestComment,
} from '@porcelain/client/projects';
import type {
  PullRequestRerunTarget,
  PullStatus,
} from '@porcelain/client/projects/rules';
import type { Connection } from '@/shared/workspace/connection';
import { notify } from '@/shared/views/notify';

export function useRerunChecks(
  connection: Connection,
  projectId: string,
  number: number,
) {
  const target = { connection, projectId, number };
  const run = useAtomSet(rerunPullRequestJobs(target), {
    mode: 'promiseExit',
  });
  return {
    pending: useAtomValue(pullRequestRerun(target)).pending,
    rerun: async (
      status: PullStatus,
      rerunTarget: PullRequestRerunTarget,
      keys: readonly string[],
    ) => {
      const exit = await run({ status, target: rerunTarget, keys });
      if (Exit.isSuccess(exit) && exit.value) notify(exit.value);
    },
  };
}

export function useCommentOnPullRequest(
  connection: Connection,
  projectId: string,
  number: number,
  onPosted: () => void,
) {
  const target = { connection, projectId, number };
  const run = useAtomSet(submitPullRequestComment(target), {
    mode: 'promiseExit',
  });
  return {
    ...useAtomValue(pullRequestComment(target)),
    submit: async (
      repository: CommentOnPullRequestRequest['repository'],
      comment: string,
    ) => {
      const exit = await run({ repository, comment });
      if (!Exit.isSuccess(exit)) return;
      onPosted();
      notify(exit.value);
    },
  };
}

export async function copyLog(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    notify({ title: 'Copied the log lines', type: 'success' });
  } catch {
    notify({ title: 'Could not copy the log lines', type: 'error' });
  }
}
