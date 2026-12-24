import type {
  PullRequestStatus,
  ReadPullRequestResponse,
} from '@porcelain/contracts/projects';

export type PullRequestRead = ReadPullRequestResponse;

type LinkedPullRequest = Extract<
  ReadPullRequestResponse,
  { kind: 'available' }
>['pullRequest'];
type PullCheck = Pick<
  LinkedPullRequest['checks'][number],
  'name' | 'status' | 'conclusion'
>;
type GitHubUnavailableReason = Extract<
  ReadPullRequestResponse,
  { kind: 'unavailable' }
>['reason'];

export type PullRequestState = 'open' | 'draft' | 'merged' | 'closed';

export function pullRequestState(pull: {
  state: 'open' | 'closed' | 'merged';
  draft: boolean;
}): PullRequestState {
  return pull.state === 'open' && pull.draft ? 'draft' : pull.state;
}

const pullRequestStateLabels: Record<PullRequestState, string> = {
  open: 'Open',
  draft: 'Draft',
  merged: 'Merged',
  closed: 'Closed',
};

export function pullRequestStateLabel(pull: {
  state: 'open' | 'closed' | 'merged';
  draft: boolean;
}) {
  return pullRequestStateLabels[pullRequestState(pull)];
}

export type PullChecksTone = 'passed' | 'running' | 'failed' | 'none';
const failedConclusions = new Set([
  'FAILURE',
  'ERROR',
  'CANCELLED',
  'TIMED_OUT',
  'ACTION_REQUIRED',
  'STARTUP_FAILURE',
  'STALE',
]);

function checkOutcome(check: PullCheck): Exclude<PullChecksTone, 'none'> {
  if (check.status !== 'COMPLETED' || check.conclusion === 'EXPECTED')
    return 'running';
  return failedConclusions.has(check.conclusion ?? '') ? 'failed' : 'passed';
}

function isSkipped(check: PullCheck) {
  return check.conclusion === 'SKIPPED' || check.conclusion === 'NEUTRAL';
}

export function pullRequestChecks(
  checks: readonly PullCheck[],
  truncated: boolean,
  summary?: string,
): { tone: PullChecksTone; label: string; short: string } {
  const total = `${checks.length}${truncated ? '+' : ''}`;
  if (truncated) {
    const rollup = pullRequestRollup(summary);
    return rollup.tone === 'none'
      ? {
          tone: 'none',
          label: `${total} checks listed, result incomplete`,
          short: 'Checks incomplete',
        }
      : { tone: rollup.tone, label: rollup.label, short: rollup.label };
  }
  if (checks.length === 0)
    return { tone: 'none', label: 'No checks', short: 'No checks' };
  const checksLabel = `${checks.length} ${checks.length === 1 ? 'check' : 'checks'}`;
  const failed = checks.filter((check) => checkOutcome(check) === 'failed');
  if (failed.length > 0)
    return {
      tone: 'failed',
      label: `${failed.length} of ${checksLabel} failed`,
      short: `${failed.length} failed`,
    };
  const running = checks.filter((check) => checkOutcome(check) === 'running');
  if (running.length > 0)
    return {
      tone: 'running',
      label: `${running.length} of ${checksLabel} running`,
      short: `${running.length} running`,
    };
  const skipped = checks.filter(isSkipped).length;
  if (skipped === checks.length)
    return {
      tone: 'none',
      label: `${checksLabel} skipped`,
      short: `${skipped} skipped`,
    };
  const passed = checks.length - skipped;
  const passedLabel = `${passed} ${passed === 1 ? 'check' : 'checks'}`;
  return {
    tone: 'passed',
    label: `${passedLabel} passed${skipped > 0 ? `, ${skipped} skipped` : ''}`,
    short: passedLabel,
  };
}

export function withPullRequestStatus(
  pull: LinkedPullRequest,
  status: PullRequestStatus | undefined,
): LinkedPullRequest {
  if (!status) return pull;
  return {
    ...pull,
    state: status.state,
    draft: status.draft,
    headSha: status.headSha,
    mergeable: status.mergeable,
    checks: status.checks,
    checksTruncated: status.checksTruncated,
    checksSummary: status.checksSummary,
  };
}

export function pullRequestRollup(summary: string | undefined): {
  tone: PullChecksTone;
  label: string;
} {
  if (summary === 'SUCCESS') return { tone: 'passed', label: 'Checks passing' };
  if (summary === 'FAILURE' || summary === 'ERROR')
    return { tone: 'failed', label: 'Checks failing' };
  if (summary === 'PENDING' || summary === 'EXPECTED')
    return { tone: 'running', label: 'Checks running' };
  return { tone: 'none', label: 'No checks' };
}

type GitHubUnavailableAction =
  | { kind: 'settings'; label: 'Choose an account' }
  | { kind: 'install'; label: 'How to install'; url: string }
  | { kind: 'copy'; label: 'Copy gh auth login'; text: 'gh auth login' }
  | { kind: 'retry'; label: 'Try again' };

export function githubUnavailable(reason: GitHubUnavailableReason): {
  description: string;
  action: GitHubUnavailableAction;
} {
  switch (reason) {
    case 'no-access':
      return {
        description:
          'The chosen or detected GitHub account cannot open this repository. Choose another account or reset the choice in Settings › Changes & Git.',
        action: { kind: 'settings', label: 'Choose an account' },
      };
    case 'gh-not-installed':
      return {
        description: 'The GitHub CLI (gh) is not installed on this computer.',
        action: {
          kind: 'install',
          label: 'How to install',
          url: 'https://cli.github.com',
        },
      };
    case 'no-accounts':
      return {
        description:
          'No GitHub account is signed in. Run gh auth login on this computer.',
        action: {
          kind: 'copy',
          label: 'Copy gh auth login',
          text: 'gh auth login',
        },
      };
    case 'rate-limited':
      return {
        description: 'GitHub rate limit reached.',
        action: { kind: 'retry', label: 'Try again' },
      };
    case 'offline':
      return {
        description: 'GitHub can’t be reached.',
        action: { kind: 'retry', label: 'Try again' },
      };
    case 'invalid-response':
      return {
        description: 'GitHub’s answer was unreadable.',
        action: { kind: 'retry', label: 'Try again' },
      };
    case 'pull-request-not-found':
      return {
        description:
          'GitHub could not find this pull request. It may have been removed or become unavailable to this account. You can still read local changes.',
        action: { kind: 'retry', label: 'Try again' },
      };
    case 'not-github':
      return {
        description: 'This repository has no GitHub remote.',
        action: { kind: 'retry', label: 'Try again' },
      };
  }
}

export function pullRequestMergeable(mergeable: string): {
  label: string;
  tone: 'passed' | 'failed' | 'none';
} {
  if (mergeable === 'MERGEABLE')
    return { label: 'No conflicts', tone: 'passed' };
  if (mergeable === 'CONFLICTING')
    return { label: 'Conflicts', tone: 'failed' };
  return { label: 'Not known yet', tone: 'none' };
}

export type PullRequestMergeMethod = 'merge' | 'squash' | 'rebase';

const mergeMethodLabels: Record<PullRequestMergeMethod, string> = {
  merge: 'Create a merge commit',
  squash: 'Squash and merge',
  rebase: 'Rebase and merge',
};

export function pullRequestMergeMethods(pull: {
  readonly mergeMethods?: readonly PullRequestMergeMethod[] | undefined;
}) {
  return (pull.mergeMethods ?? ['merge', 'squash', 'rebase']).map((method) => ({
    method,
    label: mergeMethodLabels[method],
  }));
}

export function mergeFailureMessage(error: unknown) {
  return error instanceof Error && error.message
    ? error.message
    : 'The merge could not be completed. Check the pull request before trying again.';
}

export type PullRequestMergeReview = {
  readonly headOid: string;
  readonly undecidedCallStep: number | 'reading' | 'unreadable' | undefined;
  readonly undecidedCalls?: number | undefined;
  readonly callsNeedingCommit?: readonly number[] | undefined;
};

export function pullRequestMergeBlock(
  pull: Pick<
    LinkedPullRequest,
    | 'state'
    | 'draft'
    | 'mergeable'
    | 'checks'
    | 'checksTruncated'
    | 'checksSummary'
    | 'baseBranch'
    | 'headSha'
  > & {
    readonly mergeMethods?: readonly PullRequestMergeMethod[] | undefined;
  },
  review?: PullRequestMergeReview,
): string | undefined {
  if (pull.state === 'merged') return 'Already merged.';
  if (pull.state === 'closed') return 'This pull request is closed.';
  if (pull.draft) return 'It is a draft. Mark it ready for review on GitHub.';
  if (pull.mergeMethods?.length === 0)
    return 'This repository allows no merge method.';
  if (pull.mergeable === 'CONFLICTING')
    return `It conflicts with ${pull.baseBranch}.`;
  const checks = pullRequestChecks(
    pull.checks,
    pull.checksTruncated,
    pull.checksSummary,
  );
  if (checks.tone === 'failed' || checks.tone === 'running')
    return checks.tone === 'failed'
      ? `${checks.label.replace(/^Checks failing$/, 'Checks are failing')}.`
      : `${checks.label.replace(/^Checks running$/, 'Checks are still running')}.`;
  if (!review || review.headOid !== pull.headSha) return undefined;
  if (review.undecidedCallStep === 'reading')
    return 'Reading your decisions on the calls.';
  if (review.undecidedCallStep === 'unreadable')
    return 'Your decisions on the calls could not be read.';
  if (review.undecidedCallStep !== undefined)
    return `Your call in step ${review.undecidedCallStep} is not decided yet.`;
  const needsCommit = review.callsNeedingCommit?.[0];
  if (needsCommit !== undefined)
    return `Your call in step ${needsCommit} needs a new commit.`;
  return undefined;
}

export function pullReviewState(
  state: string | undefined,
): { label: string; tone: 'passed' | 'failed' | 'none' } | undefined {
  if (state === 'APPROVED') return { label: 'Approved', tone: 'passed' };
  if (state === 'CHANGES_REQUESTED')
    return { label: 'Changes requested', tone: 'failed' };
  if (state === 'DISMISSED') return { label: 'Dismissed', tone: 'none' };
  return undefined;
}

export function pullRequestNumber(url: string): number | undefined {
  const match = /\/pull\/([1-9][0-9]*)$/.exec(url);
  return match ? Number(match[1]) : undefined;
}

export function pullRequestRepository(url: string): string | undefined {
  return /^https:\/\/github\.com\/([^/]+\/[^/]+)\/pull\//.exec(url)?.[1];
}

export type PullRepository = LinkedPullRequest['repository'];

export function samePullRepository(
  displayed: PullRepository,
  repository: PullRepository,
) {
  return (
    displayed.owner.toLowerCase() === repository.owner.toLowerCase() &&
    displayed.repo.toLowerCase() === repository.repo.toLowerCase()
  );
}

export type PullRequestPage = {
  readonly pull: LinkedPullRequest | undefined;
  readonly problem: GitHubUnavailableReason | 'failed' | undefined;
  readonly reading: boolean;
  readonly reviewable: boolean;
};

export function pullRequestPageView(input: {
  readonly read: PullRequestRead | undefined;
  readonly failed: boolean;
  readonly waiting: boolean;
  readonly previous: LinkedPullRequest | undefined;
}): PullRequestPage {
  const read = input.read;
  const refused = read?.kind === 'unavailable' ? read.reason : undefined;
  return {
    pull: read?.kind === 'available' ? read.pullRequest : input.previous,
    problem: input.failed ? 'failed' : refused,
    reading: input.waiting,
    reviewable:
      read?.kind === 'available' &&
      read.pullRequest.state === 'open' &&
      read.pullRequest.author?.toLowerCase() !== read.account.toLowerCase(),
  };
}

export function pullRequestPageProblem(
  problem: NonNullable<PullRequestPage['problem']>,
): string {
  return problem === 'failed'
    ? 'The pull request could not be read.'
    : githubUnavailable(problem).description;
}

export type PullRequestCommentDraft = {
  readonly repository: PullRepository;
  readonly body: string;
};

export function editPullRequestCommentDraft(
  draft: PullRequestCommentDraft | undefined,
  repository: PullRepository,
  body: string,
): PullRequestCommentDraft | undefined {
  if (body === '') return undefined;
  return { repository: draft ? draft.repository : repository, body };
}

export function pullRequestCommentBlock(
  draft: PullRequestCommentDraft | undefined,
  repository: PullRepository,
): string | undefined {
  if (draft && !samePullRepository(draft.repository, repository))
    return 'This draft belongs to a different repository. Copy or clear it before commenting here.';
  return undefined;
}

export function pullRequestConversation(
  timeline: LinkedPullRequest['timeline'],
) {
  const reviews = new Set(
    timeline.filter((item) => item.kind === 'review').map((item) => item.id),
  );
  return timeline
    .filter(
      (item) =>
        item.kind !== 'review-comment' ||
        item.reviewId === undefined ||
        !reviews.has(item.reviewId),
    )
    .map((item) => {
      const comments =
        item.kind === 'review'
          ? timeline.filter(
              (comment) =>
                comment.kind === 'review-comment' &&
                comment.reviewId === item.id,
            )
          : [];
      return {
        item,
        comments: comments.filter((comment) => !comment.resolved),
        resolved: comments.filter((comment) => comment.resolved),
      };
    });
}

export function resolvedCommentsLabel(
  comments: LinkedPullRequest['timeline'],
): string {
  const count =
    comments.length === 1
      ? '1 resolved comment'
      : `${comments.length} resolved comments`;
  const paths = [...new Set(comments.flatMap(({ path }) => path ?? []))];
  const file = paths[0]?.split('/').at(-1);
  if (file === undefined) return count;
  const others = paths.length - 1;
  if (others > 0)
    return `${count} on ${file} and ${others} other ${others === 1 ? 'file' : 'files'}`;
  const lines = [...new Set(comments.map(({ line }) => line))];
  return lines.length === 1 && lines[0] !== undefined
    ? `${count} on ${file}, line ${lines[0]}`
    : `${count} on ${file}`;
}

export function conversationCount(
  pull: Pick<LinkedPullRequest, 'timeline' | 'olderConversation'>,
) {
  return `${pull.timeline.length}${pull.olderConversation ? '+' : ''}`;
}

export const OLDER_CONVERSATION = 'Older comments and reviews are on GitHub.';

export function pullRequestBaseRef(baseBranch: string) {
  return `refs/remotes/origin/${baseBranch}`;
}

type PullRequestHead = {
  readonly headBranch: string;
  readonly crossRepository?: boolean | undefined;
};

function headIsBranch(pull: PullRequestHead, branch: string | undefined) {
  return pull.crossRepository !== true && pull.headBranch === branch;
}

export function pullRequestBase(
  pullRequests:
    | readonly (PullRequestHead & {
        readonly baseBranch: string;
        readonly state: string;
      })[]
    | undefined,
  branch: string | undefined,
): string | undefined {
  const pull =
    branch === undefined
      ? undefined
      : pullRequests?.find(
          (entry) => headIsBranch(entry, branch) && entry.state === 'open',
        );
  return pull && pullRequestBaseRef(pull.baseBranch);
}

export type PullRequestNote = {
  readonly kind: 'draft' | 'failed' | 'conflicts';
  readonly text: string;
};

function pullRequestNotes(pull: {
  readonly draft: boolean;
  readonly mergeable?: string | undefined;
  readonly checksSummary?: string | undefined;
}): PullRequestNote[] {
  const notes: PullRequestNote[] = [];
  if (pull.draft) notes.push({ kind: 'draft', text: 'Draft' });
  if (pullRequestRollup(pull.checksSummary).tone === 'failed')
    notes.push({ kind: 'failed', text: 'Checks failed' });
  if (pull.mergeable === 'CONFLICTING')
    notes.push({ kind: 'conflicts', text: 'Conflicts' });
  return notes;
}

export function pullRequestWorktreeChoices(
  pullRequests: readonly {
    readonly number: number;
    readonly title: string;
    readonly state: string;
    readonly headBranch: string;
    readonly baseBranch: string;
    readonly author?: string | undefined;
    readonly crossRepository?: boolean | undefined;
    readonly draft: boolean;
    readonly mergeable?: string | undefined;
    readonly checksSummary?: string | undefined;
  }[],
  worktrees: readonly {
    readonly id: string;
    readonly available: boolean;
    readonly branch?: string | undefined;
  }[],
) {
  return pullRequests
    .filter((pull) => pull.state === 'open')
    .map((pull) => ({
      number: pull.number,
      title: pull.title,
      headBranch: pull.headBranch,
      baseBranch: pull.baseBranch,
      author: pull.author,
      worktreeId: worktrees.find(
        (worktree) => worktree.available && worktree.branch === pull.headBranch,
      )?.id,
      fork: pull.crossRepository === true,
      notes: pullRequestNotes(pull),
    }));
}

export function pullRequestWorktreeFailure(error: unknown) {
  return error instanceof Error && error.message !== ''
    ? error.message
    : 'The worktree could not be created. Try again.';
}

export function pullRequestCheckout(
  projects: readonly {
    readonly id: string;
    readonly available: boolean;
    readonly worktrees: readonly {
      readonly id: string;
      readonly available: boolean;
      readonly branch?: string | undefined;
    }[];
  }[],
  projectId: string,
  pull: PullRequestHead,
): { projectId: string; worktreeId: string } | undefined {
  const project = projects.find(
    (entry) => entry.id === projectId && entry.available,
  );
  const worktree = project?.worktrees.find(
    (entry) => entry.available && headIsBranch(pull, entry.branch),
  );
  return worktree ? { projectId, worktreeId: worktree.id } : undefined;
}

export function worktreePullRequest<
  P extends PullRequestHead & { readonly state: string },
>(
  pulls: readonly P[],
  checkout: { readonly branch: string | undefined; readonly main: boolean },
): P | undefined {
  return pulls.find(
    (pull) =>
      headIsBranch(pull, checkout.branch) &&
      (!checkout.main || pull.state === 'open'),
  );
}

export function callNotesAtHead(
  review: PullRequestMergeReview | undefined,
  headSha: string,
): readonly { readonly step: number; readonly state: string }[] {
  if (review?.headOid !== headSha) return [];
  const undecided = review.undecidedCallStep;
  const needsCommit = review.callsNeedingCommit?.[0];
  return [
    ...(typeof undecided === 'number'
      ? [{ step: undecided, state: 'is not decided yet' }]
      : []),
    ...(needsCommit === undefined
      ? []
      : [{ step: needsCommit, state: 'needs a new commit' }]),
  ];
}

export function pullRequestActionFailure(error: unknown) {
  return error instanceof Error && error.message
    ? error.message
    : 'GitHub did not take the request. Try again.';
}

export function mergeConfirmation(pull: {
  readonly number: number;
  readonly headBranch: string;
  readonly baseBranch: string;
  readonly headSha: string;
}) {
  return {
    title: `Merge pull request #${pull.number}?`,
    description: `${pull.headBranch} at ${pull.headSha.slice(0, 7)} goes into ${pull.baseBranch} on GitHub. A merge cannot be undone.`,
  };
}
