import { Effect, Layer, Schema } from 'effect';
import {
  captureGitPlatform,
  postGitHubPullRequestReview,
  readGitHubApi,
} from '@porcelain/git/discovery';
import {
  GitHubReadError,
  PullRequestReviewFailedError,
  ReviewChangedError,
} from '@porcelain/reviews/errors';
import type { PullRequestFile } from '@porcelain/reviews/models';
import { PullRequestReviewer } from '@porcelain/reviews/ports';
import type { Limits } from '../../config/limits.ts';
import { refusedWrite } from './github-write-refusal.ts';
import { lacksAccess, type GitHubAccessMemo } from './github-access-memo.ts';

const FILES_PER_PAGE = 100;
const MAX_FILE_PAGES = 30;

const oid = Schema.String.check(Schema.isPattern(/^[0-9a-f]{40}$/));
const compareSchema = Schema.fromJsonString(
  Schema.Struct({ merge_base_commit: Schema.Struct({ sha: oid }) }),
);
const pullSchema = Schema.fromJsonString(
  Schema.Struct({
    base: Schema.Struct({
      sha: oid,
      ref: Schema.String.check(Schema.isMinLength(1)),
    }),
    head: Schema.Struct({ sha: oid }),
    user: Schema.NullOr(Schema.Struct({ login: Schema.String })),
  }),
);
const filesSchema = Schema.fromJsonString(
  Schema.Array(
    Schema.Struct({
      filename: Schema.String,
      patch: Schema.optional(Schema.String),
    }),
  ),
);

const BRANCH_QUERY = `query PullRequestOfBranch($owner: String!, $repo: String!, $branch: String!) {
  repository(owner: $owner, name: $repo) {
    pullRequests(first: 50, headRefName: $branch, states: [OPEN], orderBy: {field: UPDATED_AT, direction: DESC}) {
      nodes { number title url isCrossRepository }
    }
  }
}`;
const branchSchema = Schema.fromJsonString(
  Schema.Struct({
    data: Schema.Struct({
      repository: Schema.Struct({
        pullRequests: Schema.Struct({
          nodes: Schema.Array(
            Schema.Struct({
              number: Schema.Int,
              title: Schema.String,
              url: Schema.String,
              isCrossRepository: Schema.Boolean,
            }),
          ),
        }),
      }),
    }),
  }),
);

const DECISION_QUERY = `query PullRequestDecision($owner: String!, $repo: String!, $number: Int!, $author: String!) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $number) {
      reviews(last: 1, author: $author, states: [APPROVED, CHANGES_REQUESTED, DISMISSED]) {
        nodes { state commit { oid } }
      }
    }
  }
}`;
const decisionSchema = Schema.fromJsonString(
  Schema.Struct({
    data: Schema.Struct({
      repository: Schema.Struct({
        pullRequest: Schema.Struct({
          reviews: Schema.Struct({
            nodes: Schema.Array(
              Schema.Struct({
                state: Schema.Literals([
                  'APPROVED',
                  'CHANGES_REQUESTED',
                  'DISMISSED',
                ]),
                commit: Schema.NullOr(Schema.Struct({ oid })),
              }),
            ),
          }),
        }),
      }),
    }),
  }),
);

const unavailable = (error: {
  readonly reason: GitHubReadError['reason'] | 'not-found';
}) =>
  new GitHubReadError({
    reason: error.reason === 'not-found' ? 'invalid-response' : error.reason,
  });

export const ghPullRequestReviewerLayer = (
  limits: Limits['git'],
  access: GitHubAccessMemo,
) =>
  Layer.effect(
    PullRequestReviewer,
    Effect.gen(function* () {
      const provide = yield* captureGitPlatform();
      const read = Effect.fn('PullRequestReviewer.read')(function* <T>(
        target: { account: string; owner: string; repo: string },
        request: Pick<
          Parameters<typeof readGitHubApi>[0],
          'endpoint' | 'query' | 'variables'
        >,
        schema: Schema.Codec<T, string>,
      ) {
        const json = yield* readGitHubApi(
          { account: target.account, ...request },
          limits,
        ).pipe(
          provide,
          access.forgetWhenRefused(target, lacksAccess),
          Effect.mapError(unavailable),
        );
        return yield* Schema.decodeEffect(schema)(json).pipe(
          Effect.mapError(
            () => new GitHubReadError({ reason: 'invalid-response' }),
          ),
        );
      });
      const readFiles = Effect.fn('PullRequestReviewer.readFiles')(function* (
        target: { account: string; owner: string; repo: string },
        pull: string,
      ) {
        const files: PullRequestFile[] = [];
        for (let page = 1; page <= MAX_FILE_PAGES; page += 1) {
          const batch = yield* read(
            target,
            {
              endpoint: `${pull}/files?per_page=${FILES_PER_PAGE}&page=${page}`,
            },
            filesSchema,
          );
          for (const file of batch)
            files.push({ path: file.filename, patch: file.patch });
          if (batch.length < FILES_PER_PAGE) break;
        }
        return files;
      });
      return PullRequestReviewer.of({
        openOfBranch: Effect.fn('PullRequestReviewer.openOfBranch')(
          function* (input) {
            const { data } = yield* read(
              input,
              {
                endpoint: 'graphql',
                query: BRANCH_QUERY,
                variables: {
                  owner: input.owner,
                  repo: input.repo,
                  branch: input.branch,
                },
              },
              branchSchema,
            );
            return data.repository.pullRequests.nodes.find(
              (pull) => !pull.isCrossRepository,
            );
          },
        ),
        diff: Effect.fn('PullRequestReviewer.diff')(function* (input) {
          const root = `repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}`;
          const pull = `${root}/pulls/${input.number}`;
          const mergeBase = (base: string, head: string) =>
            read(
              input,
              {
                endpoint: `${root}/compare/${base}...${head}?per_page=1&page=2`,
              },
              compareSchema,
            ).pipe(Effect.map((result) => result.merge_base_commit.sha));
          const before = yield* read(input, { endpoint: pull }, pullSchema);
          const [mergeBaseOid, files] = yield* Effect.all(
            [
              mergeBase(before.base.sha, before.head.sha),
              readFiles(input, pull),
            ],
            { concurrency: 2 },
          );
          const after = yield* read(input, { endpoint: pull }, pullSchema);
          if (
            before.base.ref !== after.base.ref ||
            before.head.sha !== after.head.sha ||
            (before.base.sha !== after.base.sha &&
              (yield* mergeBase(after.base.sha, after.head.sha)) !==
                mergeBaseOid)
          )
            return yield* new ReviewChangedError({
              message:
                'The pull request changed while reading its files. Preview the review again.',
            });
          return {
            author: before.user?.login,
            comparison: {
              headOid: before.head.sha,
              baseRef: before.base.ref,
              mergeBaseOid,
            },
            files,
          };
        }),
        decision: Effect.fn('PullRequestReviewer.decision')(function* (input) {
          const { data } = yield* read(
            input,
            {
              endpoint: 'graphql',
              query: DECISION_QUERY,
              variables: {
                owner: input.owner,
                repo: input.repo,
                number: input.number,
                author: input.account,
              },
            },
            decisionSchema,
          );
          const latest = data.repository.pullRequest.reviews.nodes.at(-1);
          if (!latest?.commit || latest.state === 'DISMISSED') return undefined;
          return {
            verdict:
              latest.state === 'APPROVED'
                ? ('approve' as const)
                : ('request-changes' as const),
            commitId: latest.commit.oid,
          };
        }),
        post: (input) =>
          postGitHubPullRequestReview(input, limits).pipe(
            provide,
            access.forgetWhenRefused(input, lacksAccess),
            Effect.map((url) => ({ url })),
            Effect.mapError(
              (error) =>
                new PullRequestReviewFailedError({
                  message:
                    error._tag === 'GitHubWriteUncertainError'
                      ? 'GitHub may have received this review. Check the pull request before posting again.'
                      : refusedWrite(error).message,
                }),
            ),
          ),
      });
    }),
  );
