import { DateTime, Option } from 'effect';
import { githubDescription } from './github-description.ts';
import type {
  GitHubPullRequest,
  GitHubPullSummary,
  PullRequest,
  PullRequestSummary,
} from '../models/pull-request.ts';

export function mapPullRequestSummary(
  raw: GitHubPullSummary,
): PullRequestSummary {
  const rollup = raw.commits.nodes[0]?.commit.statusCheckRollup;
  const state =
    raw.state === 'OPEN'
      ? 'open'
      : raw.state === 'MERGED'
        ? 'merged'
        : 'closed';
  return {
    number: raw.number,
    title: raw.title,
    url: raw.url,
    state,
    draft: raw.isDraft,
    author: raw.author?.login ?? undefined,
    headBranch: raw.headRefName,
    baseBranch: raw.baseRefName,
    ...(raw.isCrossRepository === true ? { crossRepository: true } : {}),
    ...(raw.mergeable === undefined ? {} : { mergeable: raw.mergeable }),
    updatedAt: raw.updatedAt,
    checksSummary: rollup?.state ?? undefined,
    checksTruncated: false,
  };
}
export function mapPullRequestChecks(raw: GitHubPullRequest) {
  const rollup = raw.commits.nodes[0]?.commit.statusCheckRollup;
  const checks = (rollup?.contexts.nodes ?? []).map((check) =>
    check.__typename === 'CheckRun'
      ? {
          name: check.name,
          status: check.status,
          conclusion: check.conclusion ?? undefined,
          detailsUrl: check.detailsUrl ?? undefined,
          durationMs:
            check.status === 'COMPLETED'
              ? checkDuration(
                  check.startedAt ?? undefined,
                  check.completedAt ?? undefined,
                )
              : undefined,
        }
      : {
          name: check.context,
          status: check.state === 'PENDING' ? 'PENDING' : 'COMPLETED',
          conclusion: check.state === 'PENDING' ? undefined : check.state,
          detailsUrl: check.targetUrl ?? undefined,
        },
  );
  return {
    checks,
    checksSummary: rollup?.state ?? undefined,
    checksTruncated: rollup?.contexts.pageInfo.hasNextPage ?? false,
  };
}

export function mapPullRequest(raw: GitHubPullRequest): PullRequest {
  const checkData = mapPullRequestChecks(raw);
  const resolved = new Set(
    raw.reviewThreads.nodes
      .filter((thread) => thread.isResolved)
      .flatMap((thread) => thread.comments.nodes.map(({ id }) => id)),
  );
  const timeline: PullRequest['timeline'][number][] = raw.comments.nodes.map(
    (comment) => ({
      id: comment.id,
      kind: 'comment',
      author: comment.author?.login ?? undefined,
      authorAvatarUrl: comment.author?.avatarUrl ?? undefined,
      time: comment.createdAt,
      body: comment.body,
      url: comment.url,
      reviewState: undefined,
      path: undefined,
      line: undefined,
      originalLine: undefined,
    }),
  );
  for (const review of raw.reviews.nodes) {
    const time =
      review.submittedAt ??
      review.createdAt ??
      review.comments.nodes[0]?.createdAt;
    if (time !== undefined)
      timeline.push({
        id: review.id,
        kind: 'review',
        author: review.author?.login ?? undefined,
        authorAvatarUrl: review.author?.avatarUrl ?? undefined,
        time,
        body: review.body,
        url: review.url,
        reviewState: review.state,
        path: undefined,
        line: undefined,
        originalLine: undefined,
      });
    for (const comment of review.comments.nodes)
      timeline.push({
        id: comment.id,
        kind: 'review-comment',
        reviewId: review.id,
        resolved: resolved.has(comment.id),
        diffHunk: comment.diffHunk,
        author: comment.author?.login ?? undefined,
        authorAvatarUrl: comment.author?.avatarUrl ?? undefined,
        time: comment.createdAt,
        body: comment.body,
        url: comment.url,
        reviewState: undefined,
        path: comment.path,
        line: comment.line ?? undefined,
        originalLine: comment.originalLine ?? undefined,
      });
  }
  timeline.sort(
    (a, b) => a.time.localeCompare(b.time) || a.id.localeCompare(b.id),
  );
  return {
    ...mapPullRequestSummary(raw),
    description: githubDescription(raw.body, raw.bodyHTML),
    createdAt: raw.createdAt,
    authorAvatarUrl: raw.author?.avatarUrl ?? undefined,
    baseBranch: raw.baseRefName,
    headSha: raw.headRefOid,
    headRepository: raw.headRepository?.url,
    mergeable: raw.mergeable,
    mergeMethods: raw.allowedMergeMethods,
    labels: raw.labels.nodes,
    ...checkData,
    timeline,
    olderConversation:
      raw.comments.pageInfo.hasPreviousPage ||
      raw.reviews.pageInfo.hasPreviousPage,
    truncated:
      raw.labels.pageInfo.hasNextPage ||
      raw.reviews.nodes.some(
        (review) => review.comments.pageInfo.hasNextPage,
      ) ||
      checkData.checksTruncated,
  };
}

export function recentPullRequestCutoff(now: number): string {
  return new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
}

function checkDuration(
  startedAt: string | undefined,
  completedAt: string | undefined,
): number | undefined {
  if (typeof startedAt !== 'string' || typeof completedAt !== 'string')
    return undefined;
  const started = Option.getOrUndefined(DateTime.make(startedAt));
  const completed = Option.getOrUndefined(DateTime.make(completedAt));
  if (started === undefined || completed === undefined) return undefined;
  const durationMs =
    DateTime.toEpochMillis(completed) - DateTime.toEpochMillis(started);
  return durationMs >= 0 ? durationMs : undefined;
}
