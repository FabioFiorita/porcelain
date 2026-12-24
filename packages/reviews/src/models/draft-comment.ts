import { Schema } from 'effect';
import type { GitHubRepository } from './pull-request.ts';

export const commentSideSchema = Schema.Literals(['additions', 'deletions']);
export type CommentSide = typeof commentSideSchema.Type;

export const commentSurfaceSchema = Schema.Literals([
  'branch-file',
  'change',
  'file',
]);
export const draftCommentAnchorSchema = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal('lines'),
    path: Schema.String,
    side: commentSideSchema,
    surface: Schema.optional(commentSurfaceSchema),
    start: Schema.Int,
    end: Schema.Int,
    text: Schema.String,
    unique: Schema.optional(Schema.Boolean),
  }),
  Schema.Struct({ kind: Schema.Literal('file'), path: Schema.String }),
  Schema.Struct({ kind: Schema.Literal('step'), title: Schema.String }),
  Schema.Struct({
    kind: Schema.Literal('node'),
    title: Schema.String,
    node: Schema.String,
  }),
]);
export type DraftCommentAnchor = typeof draftCommentAnchorSchema.Type;

const draftCommentPublicationSchema = Schema.Union([
  Schema.Struct({ status: Schema.Literal('draft') }),
  Schema.Struct({
    status: Schema.Literal('published'),
    url: Schema.String,
    publishedAt: Schema.String,
  }),
]);

const draftCommentSchema = Schema.Struct({
  id: Schema.String,
  anchor: draftCommentAnchorSchema,
  text: Schema.String,
  headOid: Schema.String,
  createdAt: Schema.String,
  updatedAt: Schema.String,
  publication: draftCommentPublicationSchema,
});
export type DraftComment = typeof draftCommentSchema.Type;

export const draftCommentViewSchema = Schema.Struct({
  ...draftCommentSchema.fields,
  outdated: Schema.Boolean,
  movedFrom: Schema.optional(
    Schema.Struct({ start: Schema.Int, end: Schema.Int }),
  ),
});
export type DraftCommentView = typeof draftCommentViewSchema.Type;

export type DraftCommentKey = {
  readonly worktreeId: string;
  readonly branch: string;
};

export type StoredDraftComment = DraftComment & DraftCommentKey;

export type PullRequestFile = {
  readonly path: string;
  readonly patch: string | undefined;
};

export type PullRequestComparison = {
  readonly headOid: string;
  readonly mergeBaseOid: string;
  readonly baseRef: string;
};
export type PullRequestDiff = {
  readonly author?: string | undefined;
  readonly comparison: PullRequestComparison;
  readonly files: readonly PullRequestFile[];
};

export const reviewVerdictSchema = Schema.Literals([
  'comment',
  'approve',
  'request-changes',
]);
export type ReviewVerdict = typeof reviewVerdictSchema.Type;
export type ReviewDecision = Exclude<ReviewVerdict, 'comment'>;

export const reviewDecidingSchema = Schema.Literals([
  'allowed',
  'own-pull-request',
  'other-commit',
]);
export type ReviewDeciding = typeof reviewDecidingSchema.Type;

const reviewSideSchema = Schema.Literals(['LEFT', 'RIGHT']);

export const inlineReviewCommentSchema = Schema.Struct({
  id: Schema.String,
  path: Schema.String,
  side: reviewSideSchema,
  startLine: Schema.optional(Schema.Int),
  line: Schema.Int,
  body: Schema.String,
});
export type InlineReviewComment = typeof inlineReviewCommentSchema.Type;

export const generalReviewCommentSchema = Schema.Struct({
  id: Schema.String,
  location: Schema.String,
  reason: Schema.Literals([
    'not-in-pull-request',
    'outdated',
    'file',
    'step',
    'node',
  ]),
  body: Schema.String,
});
export type GeneralReviewComment = typeof generalReviewCommentSchema.Type;

export type ReviewPlan = {
  readonly inline: readonly InlineReviewComment[];
  readonly general: readonly GeneralReviewComment[];
};

export type PreparedReview = {
  readonly worktreeId: string;
  readonly target: GitHubRepository & {
    readonly account: string;
    readonly number: number;
  };
  readonly commitId: string;
  readonly verdict: ReviewVerdict;
  readonly review: {
    readonly body: string;
    readonly comments: readonly Omit<InlineReviewComment, 'id'>[];
    readonly published: readonly {
      readonly id: string;
      readonly text: string;
    }[];
  };
};

export type PostedReview = { readonly url: string };
