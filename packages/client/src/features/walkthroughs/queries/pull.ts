import { Option } from 'effect';
import { AsyncResult, Atom } from 'effect/reactivity';
import type { RuntimeConnection } from '../../../shared/api/connection.ts';
import {
  readProjectPullRequest,
  readProjectPullRequests,
  readProjectPullStatus,
} from '../../projects/queries/pull-requests.ts';
import { readInventory } from '../../projects/queries/inventory.ts';
import {
  withPullRequestStatus,
  worktreePullRequest,
} from '../../projects/rules/pull-request.ts';
import { pullRequestToLookUp } from '../../projects/rules/pull-request-picker.ts';
import { walkthroughPullRequest } from '../rules/walkthrough.ts';

type PullSelection = {
  readonly connection: RuntimeConnection;
  readonly projectId: string;
  readonly worktreeId: string;
  readonly branch: string | undefined;
  readonly pullRequestNumber: number | undefined;
};

export const readWalkthroughPull = Atom.family(
  ({
    connection,
    projectId,
    worktreeId,
    branch,
    pullRequestNumber,
  }: PullSelection) =>
    Atom.make((get) => {
      const inventory = Option.getOrUndefined(
        AsyncResult.value(get(readInventory(connection))),
      );
      const main =
        inventory?.projects
          .find((project) => project.id === projectId)
          ?.worktrees.find((worktree) => worktree.id === worktreeId)?.main ??
        false;
      const pulls = Option.getOrUndefined(
        AsyncResult.value(
          get(readProjectPullRequests({ connection, projectId })),
        ),
      );
      const listed = pulls?.kind === 'available' ? pulls.pullRequests : [];
      const pull = walkthroughPullRequest(
        listed,
        { pullRequestNumber },
        worktreePullRequest(listed, { branch, main }),
      );
      const number =
        pull?.number ??
        (pulls && pullRequestToLookUp(pulls, pullRequestNumber));
      if (number === undefined) return undefined;
      const target = { connection, projectId, number };
      const read = Option.getOrUndefined(
        AsyncResult.value(get(readProjectPullRequest(target))),
      );
      if (read?.kind !== 'available')
        return {
          number,
          detail: undefined,
          status: undefined,
          statusUnread: false,
        };
      const statusResult = get(
        readProjectPullStatus({
          ...target,
          repository: read.pullRequest.repository,
        }),
      );
      const statusRead = Option.getOrUndefined(AsyncResult.value(statusResult));
      const status =
        statusRead?.kind === 'available' ? statusRead.status : undefined;
      return {
        number,
        detail: withPullRequestStatus(read.pullRequest, status),
        status,
        statusUnread:
          (AsyncResult.isFailure(statusResult) && !statusResult.waiting) ||
          (statusRead !== undefined && statusRead.kind !== 'available'),
      };
    }),
);

export type WalkthroughPull = Atom.Type<ReturnType<typeof readWalkthroughPull>>;
