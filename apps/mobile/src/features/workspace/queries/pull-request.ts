import { useAtomRefresh, useAtomValue } from '@effect/atom-react';
import { Option } from 'effect';
import { Atom, AsyncResult } from 'effect/reactivity';
import {
  artifactBody,
  listPullRequestArtifacts,
  pullRequestArtifacts,
  pullRequestPage,
  readPullRequestArtifact,
  readProjectPullRequest,
  watchProjectPullStatus,
  watchPullStatusView,
  type PageActivity,
} from '@porcelain/client/projects';
import {
  mergeButtonReason,
  mergeReadiness,
  pullRequestBlockers,
  pullRequestCheckout,
  pullRequestMergeBlock,
  callNotesAtHead,
  withPullRequestStatus,
  type PullRequestArtifact,
} from '@porcelain/client/projects/rules';
import {
  readWalkthrough,
  readWalkthroughMergeReview,
} from '@porcelain/client/walkthroughs';
import { walkthroughPhase } from '@porcelain/client/walkthroughs/rules';
import type { RuntimeConnection } from '@porcelain/client/transport';
import { useWritesBlocked } from '../../access';
import { useInventory } from '../../projects/index';

export type PullRequestRef = {
  readonly connection: RuntimeConnection;
  readonly projectId: string;
  readonly number: number;
};

export function usePullRequestPage(target: PullRequestRef) {
  return {
    ...useAtomValue(pullRequestPage(target)),
    refresh: useAtomRefresh(readProjectPullRequest(target)),
  };
}

export function usePullRequestArtifacts(target: PullRequestRef) {
  return {
    ...useAtomValue(pullRequestArtifacts(target)),
    refresh: useAtomRefresh(listPullRequestArtifacts(target)),
  };
}

export function useArtifactBody(
  target: PullRequestRef,
  artifact: PullRequestArtifact,
) {
  const input = {
    ...target,
    artifact: artifact.number,
    updatedAt: artifact.updatedAt,
  };
  return {
    content: useAtomValue(artifactBody(input)),
    retry: useAtomRefresh(readPullRequestArtifact(input)),
  };
}

function usePullRequestStatus(
  target: PullRequestRef,
  activity: PageActivity,
  repository: AvailablePull['repository'],
) {
  const input = { ...target, activity, repository };
  return {
    ...useAtomValue(watchPullStatusView(input)),
    refresh: useAtomRefresh(watchProjectPullStatus(input)),
  };
}

const inactiveWalkthrough = Atom.make(
  AsyncResult.initial<Atom.Success<ReturnType<typeof readWalkthrough>>>(),
);

type AvailablePull = Extract<
  Atom.Success<ReturnType<typeof readProjectPullRequest>>,
  { kind: 'available' }
>['pullRequest'];

export function usePullRequestMerge(
  target: PullRequestRef,
  pull: AvailablePull,
  activity: PageActivity,
) {
  const live = usePullRequestStatus(target, activity, pull.repository);
  const inventory = Option.getOrUndefined(
    AsyncResult.value(useInventory(target.connection).result),
  );
  const checkout = pullRequestCheckout(
    inventory?.projects ?? [],
    target.projectId,
    pull,
  );
  const walkthroughRead = Option.getOrUndefined(
    AsyncResult.value(
      useAtomValue(
        checkout
          ? readWalkthrough({ connection: target.connection, scope: checkout })
          : inactiveWalkthrough,
      ),
    ),
  );
  const phase = walkthroughRead ? walkthroughPhase(walkthroughRead) : undefined;
  const ready = phase?.kind === 'ready' ? phase : undefined;
  const review = useAtomValue(
    readWalkthroughMergeReview(
      checkout && ready
        ? {
            connection: target.connection,
            scope: checkout,
            runId: ready.run.id,
            headOid: ready.run.headOid,
            content: ready.content,
          }
        : undefined,
    ),
  );
  const offline = useWritesBlocked(target.connection.environmentId);
  const merged = withPullRequestStatus(pull, live.status);
  const block = offline
    ? 'The computer is offline.'
    : mergeButtonReason(
        pullRequestMergeBlock(merged, review),
        mergeReadiness({
          status: live.status,
          baseBranch: merged.baseBranch,
          mergeMethods: merged.mergeMethods,
          review,
        }).waitsFor,
      );
  return {
    ...live,
    pull: merged,
    checkout,
    walkthroughHead: ready?.run.headOid,
    review,
    blockers: live.status
      ? pullRequestBlockers(live.status, merged.baseBranch, merged.mergeMethods)
      : [],
    callNotes: callNotesAtHead(review, merged.headSha),
    block,
  };
}
