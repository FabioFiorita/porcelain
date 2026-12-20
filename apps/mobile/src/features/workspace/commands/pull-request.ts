import {
  mergePullRequestRequestSchema,
  type CommentOnPullRequestRequest,
  type MergePullRequestRequest,
} from '@porcelain/contracts/projects';
import { useAtomSet, useAtomValue } from '@effect/atom-react';
import { pullRequestTargetSchema } from '../../../shared/rules/pull-request-target';
import { Schema, Exit } from 'effect';
import {
  pullRequestComment,
  pullRequestMerge,
  pullRequestRerun,
  rerunPullRequestJobs,
  submitPullRequestComment,
  submitPullRequestMerge,
} from '@porcelain/client/projects';
import type {
  PullRequestMergeMethod,
  PullStatus,
  RerunRequest,
} from '@porcelain/client/projects/rules';
import { notify as notifyCommand } from '../../../shared/application/notify';
import { copyToClipboard } from '../../../shared/adapters/clipboard';
import { useWriteAllowed } from '../../access';
import type { PullRequestRef } from '../queries/pull-request';

export const mergeTarget = Schema.Struct({
  ...pullRequestTargetSchema.fields,
  confirmed: mergePullRequestRequestSchema.fields.confirmed,
});

export function useRerunChecks(target: PullRequestRef) {
  const run = useAtomSet(rerunPullRequestJobs(target));
  const allowed = useWriteAllowed(target.connection.environmentId);
  return {
    ...useAtomValue(pullRequestRerun(target)),
    rerun: (status: PullStatus, request: RerunRequest) => {
      if (allowed())
        run({ status, target: request.target, keys: request.keys });
    },
  };
}

export function useCommentOnPullRequest(
  target: PullRequestRef,
  onPosted: () => void,
) {
  const run = useAtomSet(submitPullRequestComment(target), {
    mode: 'promiseExit',
  });
  const notify = useAtomSet(notifyCommand);
  const allowed = useWriteAllowed(target.connection.environmentId);
  return {
    ...useAtomValue(pullRequestComment(target)),
    submit: async (
      repository: CommentOnPullRequestRequest['repository'],
      comment: string,
    ) => {
      if (!allowed()) return;
      const exit = await run({ repository, comment });
      if (!Exit.isSuccess(exit)) return;
      onPosted();
      notify({ kind: 'notice', title: exit.value.title });
    },
  };
}

export function useMergePullRequest(
  target: PullRequestRef,
  onMerged: () => void,
) {
  const run = useAtomSet(submitPullRequestMerge(target), {
    mode: 'promiseExit',
  });
  const notify = useAtomSet(notifyCommand);
  const allowed = useWriteAllowed(target.connection.environmentId);
  return {
    ...useAtomValue(pullRequestMerge(target)),
    submit: async (
      method: PullRequestMergeMethod,
      confirmed: MergePullRequestRequest['confirmed'],
    ) => {
      if (!allowed()) return;
      const exit = await run({ method, confirmed });
      if (!Exit.isSuccess(exit)) return;
      onMerged();
      notify({ kind: 'notice', title: exit.value.title });
    },
  };
}

export function useCopyLog() {
  const notify = useAtomSet(notifyCommand);
  return (text: string) =>
    copyToClipboard(text).then(
      () => notify({ kind: 'copy', target: 'log lines' }),
      () => undefined,
    );
}
