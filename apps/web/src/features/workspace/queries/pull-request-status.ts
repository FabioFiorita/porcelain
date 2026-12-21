import { useAtomRefresh, useAtomValue } from '@effect/atom-react';
import { Option } from 'effect';
import { Atom, AsyncResult } from 'effect/reactivity';
import {
  watchProjectPullStatus,
  watchPullStatusView,
} from '@porcelain/client/projects';
import {
  checkCitations,
  type PullStatus,
} from '@porcelain/client/projects/rules';
import { readWalkthrough } from '@porcelain/client/walkthroughs';
import { walkthroughPhase } from '@porcelain/client/walkthroughs/rules';
import { readReviewedFiles } from '@porcelain/client/changes';
import {
  branchReviewRange,
  mergeBranchChanges,
} from '@porcelain/client/changes/rules';
import { useBranchChanges } from '@/features/changes/index';
import type { Connection } from '@/shared/workspace/connection';
import { pageActivity } from '../adapters/page-activity';

const inactiveWalkthrough = Atom.make(
  AsyncResult.initial<Atom.Success<ReturnType<typeof readWalkthrough>>>(),
);
const inactiveReviewed = Atom.make(
  AsyncResult.initial<Atom.Success<ReturnType<typeof readReviewedFiles>>>(),
);

export function usePullRequestStatus(
  connection: Connection,
  projectId: string,
  number: number,
  repository: PullStatus['repository'] | undefined,
) {
  const input = {
    connection,
    projectId,
    number,
    repository,
    activity: pageActivity,
  };
  return {
    ...useAtomValue(watchPullStatusView(input)),
    refresh: useAtomRefresh(watchProjectPullStatus(input)),
  };
}

export function useBranchStanding(
  connection: Connection,
  checkout: { projectId: string; worktreeId: string } | undefined,
) {
  const walkthroughRead = Option.getOrUndefined(
    AsyncResult.value(
      useAtomValue(
        checkout
          ? readWalkthrough({ connection, scope: checkout })
          : inactiveWalkthrough,
      ),
    ),
  );
  const phase = walkthroughRead ? walkthroughPhase(walkthroughRead) : undefined;
  const branch = Option.getOrUndefined(
    AsyncResult.value(useBranchChanges(checkout, connection, undefined).result),
  );
  const marks = Option.getOrUndefined(
    AsyncResult.value(
      useAtomValue(
        checkout && branch?.base
          ? readReviewedFiles({
              connection,
              scope: checkout,
              range: branchReviewRange(branch),
            })
          : inactiveReviewed,
      ),
    ),
  );
  const ready = phase?.kind === 'ready' ? phase : undefined;
  return {
    walkthroughHead: ready?.run.headOid,
    walkthrough: ready && {
      runId: ready.run.id,
      headOid: ready.run.headOid,
      content: ready.content,
    },
    citations: checkCitations(
      (ready?.content.stops ?? []).map((stop, index) => ({
        number: index + 1,
        names: stop.blocks.flatMap((block) =>
          block.kind === 'checks'
            ? block.checks.results.map((result) => result.name)
            : [],
        ),
      })),
    ),
    changedSinceReview:
      branch && marks
        ? mergeBranchChanges(branch.files, marks)
            .filter((item) => item.reviewStatus === 'stale')
            .map((item) => item.path)
        : [],
  };
}
