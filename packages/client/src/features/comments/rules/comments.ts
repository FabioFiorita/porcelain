import type {
  CommentsResponse,
  PublishReviewRequest,
  ReviewPreviewResponse,
  ReviewVerdict,
} from '@porcelain/contracts/comments';

export type DraftComment = CommentsResponse['comments'][number];
export type CommentAnchor = DraftComment['anchor'];

export function openComments(
  view: CommentsResponse | undefined,
): readonly DraftComment[] {
  return (view?.comments ?? []).filter(
    (comment) => comment.publication.status === 'draft',
  );
}

export function anchorPath(anchor: CommentAnchor): string | undefined {
  return anchor.kind === 'lines' || anchor.kind === 'file'
    ? anchor.path
    : undefined;
}

export function commentCountsByPath(
  view: CommentsResponse | undefined,
): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const comment of openComments(view)) {
    const path = anchorPath(comment.anchor);
    if (path !== undefined) counts.set(path, (counts.get(path) ?? 0) + 1);
  }
  return counts;
}

export function commentsAt(
  view: CommentsResponse | undefined,
  match: (anchor: CommentAnchor) => boolean,
): readonly DraftComment[] {
  return openComments(view).filter((comment) => match(comment.anchor));
}

function lineRangeLabel(start: number, end: number): string {
  return start === end ? `Line ${start}` : `Lines ${start}–${end}`;
}

export function anchorLabel(anchor: CommentAnchor): string {
  switch (anchor.kind) {
    case 'lines':
      return `${anchor.path}, ${anchor.side === 'deletions' ? 'removed ' : ''}${lineRangeLabel(anchor.start, anchor.end).toLowerCase()}`;
    case 'file':
      return anchor.path;
    case 'step':
      return `Step: ${anchor.title}`;
    case 'node':
      return `${anchor.node}: ${anchor.title}`;
  }
}

export const READING_PULL_REQUEST = 'Reading the pull request from GitHub…';

export function reviewUnavailableText(
  reason: Extract<ReviewPreviewResponse, { kind: 'unavailable' }>['reason'],
): string {
  switch (reason) {
    case 'no-pull-request':
      return 'This branch has no open pull request. Push it and open one, or copy the comments for an agent.';
    case 'not-github':
      return 'This project is not on GitHub.';
    case 'gh-not-installed':
      return 'Install the GitHub CLI (gh) on the connected computer to post reviews.';
    case 'no-accounts':
    case 'no-access':
      return 'Sign in to GitHub with gh on the connected computer to post reviews.';
    case 'rate-limited':
      return 'GitHub is rate limiting requests. Try again in a few minutes.';
    case 'pull-request-not-found':
      return 'The pull request could not be found.';
    case 'offline':
    case 'invalid-response':
      return 'GitHub could not be reached. Try again.';
  }
}

export function commentSpread(comments: readonly DraftComment[]): string {
  const files = new Set(
    comments.flatMap((comment) => {
      const path = anchorPath(comment.anchor);
      return path === undefined ? [] : [path];
    }),
  ).size;
  const elsewhere = comments.filter(
    (comment) => anchorPath(comment.anchor) === undefined,
  ).length;
  return [
    files > 0 ? `on ${files} ${files === 1 ? 'file' : 'files'}` : '',
    elsewhere > 0 ? `${elsewhere} on the Walkthrough` : '',
  ]
    .filter(Boolean)
    .join(', ');
}

export function draftCountLabel(count: number): string {
  return count === 1 ? '1 draft comment' : `${count} draft comments`;
}

export function postedComments(
  view: CommentsResponse | undefined,
): readonly DraftComment[] {
  return (view?.comments ?? []).filter(
    (comment) => comment.publication.status === 'published',
  );
}

type ReviewPreview = Extract<ReviewPreviewResponse, { kind: 'available' }>;

export function inlineReviewLocation(
  comment: ReviewPreview['inline'][number],
): string {
  const start = comment.startLine === undefined ? '' : `${comment.startLine}-`;
  const removed = comment.side === 'LEFT' ? ' (removed)' : '';
  return `${comment.path}:${start}${comment.line}${removed}`;
}

const BODY_REASON: Record<
  ReviewPreview['general'][number]['reason'],
  string | undefined
> = {
  'not-in-pull-request': 'not in the pull request diff',
  outdated: 'outdated',
  file: 'whole file',
  step: undefined,
  node: undefined,
};

export function generalReviewNote(
  reason: ReviewPreview['general'][number]['reason'],
): string | undefined {
  return BODY_REASON[reason];
}

function reviewBodies(
  preview: ReviewPreview,
): Readonly<Record<string, string>> {
  return Object.fromEntries(
    [...preview.inline, ...preview.general].map((comment) => [
      comment.id,
      comment.body,
    ]),
  );
}

function publishableBodies(
  bodies: Readonly<Record<string, string>>,
): Readonly<Record<string, string>> | undefined {
  const trimmed = Object.entries(bodies).map(
    ([id, text]) => [id, text.trim()] as const,
  );
  return trimmed.some(([, text]) => text.length === 0)
    ? undefined
    : Object.fromEntries(trimmed);
}

export type ReviewForm = {
  readonly summary: string;
  readonly bodies: Readonly<Record<string, string>>;
};

export type KeptReview = {
  readonly summary: string;
  readonly bodies: Readonly<
    Record<string, { readonly from: string; readonly text: string }>
  >;
};

export function reviewFormFrom(
  preview: ReviewPreview,
  kept: KeptReview,
): ReviewForm {
  return {
    summary: kept.summary,
    bodies: Object.fromEntries(
      Object.entries(reviewBodies(preview)).map(([id, text]) => {
        const written = kept.bodies[id];
        return [id, written?.from === text ? written.text : text];
      }),
    ),
  };
}

export function keepReview(
  preview: ReviewPreview,
  form: ReviewForm,
): KeptReview {
  const original = reviewBodies(preview);
  return {
    summary: form.summary,
    bodies: Object.fromEntries(
      Object.entries(form.bodies).flatMap(([id, text]) => {
        const from = original[id];
        return from === undefined || from === text
          ? []
          : [[id, { from, text }]];
      }),
    ),
  };
}

export function reviewFormEdited(
  form: ReviewForm,
  preview: ReviewPreview,
): boolean {
  const original = reviewBodies(preview);
  return (
    form.summary.trim() !== '' ||
    Object.entries(form.bodies).some(([id, text]) => original[id] !== text)
  );
}

export function withReviewBody(
  form: ReviewForm,
  id: string,
  text: string,
): ReviewForm {
  return { ...form, bodies: { ...form.bodies, [id]: text } };
}

const VERDICTS = [
  {
    verdict: 'comment',
    label: 'Comment',
    action: 'Post review',
    posted: 'Review posted',
  },
  {
    verdict: 'approve',
    label: 'Approve',
    action: 'Approve',
    posted: 'Pull request approved',
  },
  {
    verdict: 'request-changes',
    label: 'Request changes',
    action: 'Request changes',
    posted: 'Changes requested',
  },
] as const satisfies readonly {
  verdict: ReviewVerdict;
  label: string;
  action: string;
  posted: string;
}[];

export type PostedReview = {
  readonly url: string;
  readonly title: string;
  readonly detail: string | undefined;
};

export function reviewVerdicts(preview: ReviewPreview) {
  const own = preview.deciding === 'own-pull-request';
  return VERDICTS.filter(({ verdict }) => !own || verdict === 'comment').map(
    (entry) => ({
      ...entry,
      disabled: entry.verdict !== 'comment' && preview.deciding !== 'allowed',
    }),
  );
}

export function postedReview(
  preview: ReviewPreview,
  verdict: ReviewVerdict,
  url: string,
): PostedReview {
  return {
    url,
    title: VERDICTS.find((entry) => entry.verdict === verdict)!.posted,
    detail: hasComments(preview)
      ? 'The comments are marked as posted.'
      : undefined,
  };
}

function hasComments(preview: ReviewPreview): boolean {
  return preview.inline.length + preview.general.length > 0;
}

function verdictLacksWords(
  form: ReviewForm,
  preview: ReviewPreview,
  verdict: ReviewVerdict,
): boolean {
  if (verdict === 'approve' || hasComments(preview)) return false;
  return verdict === 'comment' || form.summary.trim() === '';
}

export function reviewVerdictNote(
  form: ReviewForm,
  preview: ReviewPreview,
  verdict: ReviewVerdict,
): string {
  const head = preview.comparison.headOid.slice(0, 7);
  if (preview.deciding === 'other-commit')
    return `This worktree is at ${preview.readOid.slice(0, 7)} and the pull request is at ${head}. Read ${head} here to approve it or request changes.`;
  if (verdictLacksWords(form, preview, verdict))
    return verdict === 'comment'
      ? 'There are no draft comments to post.'
      : 'Requesting changes needs a summary or a comment.';
  if (verdict === 'approve') return `Approves commit ${head}.`;
  if (verdict === 'request-changes')
    return `Requests changes to commit ${head}.`;
  return preview.deciding === 'own-pull-request'
    ? 'This is your own pull request, so GitHub only takes comments.'
    : 'Posts the comments without approving or requesting changes.';
}

export function reviewRequest(
  form: ReviewForm,
  preview: ReviewPreview,
  verdict: ReviewVerdict,
): PublishReviewRequest | undefined {
  const bodies = publishableBodies(form.bodies);
  if (bodies === undefined || verdictLacksWords(form, preview, verdict))
    return undefined;
  const { owner, repo, number } = preview.pullRequest;
  return {
    pullRequest: { owner, repo, number },
    comparison: preview.comparison,
    verdict,
    summary: form.summary,
    bodies,
  };
}

const MAX_FAILURE_LENGTH = 300;

export function commentFailureText(error: unknown, fallback: string): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string' &&
    error.message.length > 0 &&
    error.message.length < MAX_FAILURE_LENGTH
  )
    return error.message;
  return fallback;
}

export function quotedAnswer(question: string, answer: string): string {
  return `> ${question.replaceAll('\n', '\n> ')}\n\n${answer}`;
}
