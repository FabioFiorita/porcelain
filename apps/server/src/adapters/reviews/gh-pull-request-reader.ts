import {
  GitHubPullRequestNotFoundError,
  GitHubReadError,
} from '@porcelain/reviews/errors';
import { Array as Arr, Effect, Layer, Schema } from 'effect';
import {
  captureGitPlatform,
  listGitHubAccounts,
  readGitHubApi,
} from '@porcelain/git/discovery';
import { GitHubReader } from '@porcelain/reviews/ports';
import {
  githubPullRequestSchema,
  githubPullChecksSchema,
  githubPullSummarySchema,
} from '@porcelain/reviews/models';
import type { Limits } from '../../config/limits.ts';
import { lacksAccess, type GitHubAccessMemo } from './github-access-memo.ts';

const PAGE = 'pageInfo { hasNextPage }';
const NEWEST_PAGE = 'pageInfo { hasPreviousPage }';
const SUMMARY_FIELDS = `number title url state isDraft author { login avatarUrl(size: 48) } headRefName baseRefName isCrossRepository updatedAt`;
const ROLLUP_FIELDS = `commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }`;
const CHECK_FIELDS = `commits(last: 1) { nodes { commit { statusCheckRollup { state contexts(first: 100) {
    nodes { __typename ... on CheckRun { name status conclusion detailsUrl startedAt completedAt } ... on StatusContext { context state targetUrl } } ${PAGE}
  } } } } }`;
const detailQuery = `query PullRequestRead($owner: String!, $repo: String!, $number: Int!) {
  repository(owner: $owner, name: $repo) { mergeCommitAllowed squashMergeAllowed rebaseMergeAllowed pullRequest(number: $number) {
    ${SUMMARY_FIELDS} ${CHECK_FIELDS} body createdAt baseRefName headRefOid headRepository { url } mergeable bodyHTML
    labels(first: 50) { nodes { name color } ${PAGE} }
    comments(last: 50) { nodes { id author { login avatarUrl(size: 48) } createdAt body url } ${NEWEST_PAGE} }
    reviews(last: 50) { nodes { id author { login avatarUrl(size: 48) } submittedAt createdAt body url state
      comments(first: 50) { nodes { id author { login avatarUrl(size: 48) } createdAt body url path line originalLine diffHunk } ${PAGE} }
    } ${NEWEST_PAGE} }
    reviewThreads(last: 100) { nodes { isResolved comments(first: 50) { nodes { id } } } }
  } }
}`;
const CHECKS_QUERY = `query PullRequestChecks($owner: String!, $repo: String!, $number: Int!) {
  repository(owner: $owner, name: $repo) { pullRequest(number: $number) {
    number commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
  } }
}`;
const checksSchema = Schema.Struct({
  data: Schema.Struct({
    repository: Schema.Struct({
      pullRequest: Schema.NullOr(githubPullChecksSchema),
    }),
  }),
});
const NEWEST_FIRST = 'orderBy: {field: UPDATED_AT, direction: DESC}';
const BRANCHES_PER_READ = 20;
const BRANCH_READS_AT_ONCE = 5;
const listQuery = `query PullRequestList($owner: String!, $repo: String!) {
  repository(owner: $owner, name: $repo) {
    open: pullRequests(first: 100, states: [OPEN], ${NEWEST_FIRST}) { totalCount nodes { ${SUMMARY_FIELDS} ${ROLLUP_FIELDS} } ${PAGE} }
    recent: pullRequests(first: 50, states: [CLOSED, MERGED], ${NEWEST_FIRST}) { nodes { ${SUMMARY_FIELDS} ${ROLLUP_FIELDS} } ${PAGE} }
  }
}`;
const listPage = Schema.Struct({
  nodes: Schema.Array(githubPullSummarySchema),
  pageInfo: Schema.Struct({ hasNextPage: Schema.Boolean }),
});
const listSchema = Schema.Struct({
  data: Schema.Struct({
    repository: Schema.Struct({
      open: Schema.Struct({ ...listPage.fields, totalCount: Schema.Int }),
      recent: listPage,
    }),
  }),
});
const branchesSchema = Schema.Struct({
  data: Schema.Struct({
    repository: Schema.Record(
      Schema.String,
      Schema.Struct({ nodes: Schema.Array(githubPullSummarySchema) }),
    ),
  }),
});
function branchesQuery(branches: readonly string[]) {
  const variables = branches.map((_, at) => `$branch${at}: String!`).join(', ');
  const reads = branches.map(
    (_, at) =>
      `branch${at}: pullRequests(first: 10, headRefName: $branch${at}, states: [OPEN], ${NEWEST_FIRST}) { nodes { ${SUMMARY_FIELDS} ${ROLLUP_FIELDS} } }`,
  );
  return `query PullRequestsOfBranches($owner: String!, $repo: String!, ${variables}) {
  repository(owner: $owner, name: $repo) { ${reads.join('\n')} }
}`;
}
const detailSchema = Schema.Struct({
  data: Schema.Struct({
    repository: Schema.Struct({
      mergeCommitAllowed: Schema.optional(Schema.Boolean),
      squashMergeAllowed: Schema.optional(Schema.Boolean),
      rebaseMergeAllowed: Schema.optional(Schema.Boolean),
      pullRequest: Schema.NullOr(githubPullRequestSchema),
    }),
  }),
});

function allowedMergeMethods(repository: {
  readonly mergeCommitAllowed?: boolean | undefined;
  readonly squashMergeAllowed?: boolean | undefined;
  readonly rebaseMergeAllowed?: boolean | undefined;
}) {
  const allowed = [
    ['merge', repository.mergeCommitAllowed],
    ['squash', repository.squashMergeAllowed],
    ['rebase', repository.rebaseMergeAllowed],
  ] as const;
  if (allowed.some(([, value]) => value === undefined)) return undefined;
  return allowed.filter(([, value]) => value).map(([method]) => method);
}

const unavailable = (error: {
  readonly reason: GitHubReadError['reason'] | 'not-found';
}) =>
  new GitHubReadError({
    reason: error.reason === 'not-found' ? 'invalid-response' : error.reason,
  });

export const ghPullRequestReaderLayer = (
  limits: Limits['git'],
  access: GitHubAccessMemo,
) =>
  Layer.effect(
    GitHubReader,
    Effect.gen(function* () {
      const provide = yield* captureGitPlatform();
      const api = Effect.fn('GitHubReader.api')(function* (
        input: Parameters<typeof readGitHubApi>[0],
      ) {
        return yield* readGitHubApi(input, limits).pipe(provide);
      });
      const readPull = Effect.fn('GitHubReader.readPull')(function* <
        R extends { readonly pullRequest: unknown },
      >(
        input: Parameters<GitHubReader['read']>[0],
        query: string,
        schema: Schema.Codec<{ readonly data: { readonly repository: R } }>,
      ) {
        const json = yield* api({
          account: input.account,
          endpoint: 'graphql',
          query,
          variables: {
            owner: input.owner,
            repo: input.repo,
            number: input.number,
          },
        }).pipe(
          access.forgetWhenRefused(input, lacksAccess),
          Effect.mapError((error) =>
            error.reason === 'not-found'
              ? new GitHubPullRequestNotFoundError()
              : unavailable(error),
          ),
        );
        const decoded = yield* Schema.decodeEffect(
          Schema.fromJsonString(schema),
        )(json).pipe(
          Effect.mapError(
            () => new GitHubReadError({ reason: 'invalid-response' }),
          ),
        );
        return decoded.data.repository;
      });
      const readList = Effect.fn('GitHubReader.readList')(function* <R>(
        input: Parameters<GitHubReader['list']>[0],
        query: string,
        schema: Schema.Codec<{ readonly data: { readonly repository: R } }>,
        variables?: Readonly<Record<string, string>>,
      ) {
        const json = yield* api({
          account: input.account,
          endpoint: 'graphql',
          query,
          variables: { owner: input.owner, repo: input.repo, ...variables },
        }).pipe(
          access.forgetWhenRefused(input, lacksAccess),
          Effect.mapError(unavailable),
        );
        const decoded = yield* Schema.decodeEffect(
          Schema.fromJsonString(schema),
        )(json).pipe(
          Effect.mapError(
            () => new GitHubReadError({ reason: 'invalid-response' }),
          ),
        );
        return decoded.data.repository;
      });
      return GitHubReader.of({
        accounts: Effect.fn('GitHubReader.accounts')(function* (freshness) {
          const cached = freshness?.fresh ? undefined : yield* access.accounts;
          if (cached) return cached;
          const accounts = yield* listGitHubAccounts(limits).pipe(
            provide,
            Effect.mapError(unavailable),
            Effect.tapError(() => access.forgetAccounts),
          );
          yield* access.rememberAccounts(accounts);
          return accounts;
        }),
        canRead: Effect.fn('GitHubReader.canRead')(function* (input) {
          const target = {
            account: input.account,
            owner: input.owner,
            repo: input.repo,
          };
          if (!input.fresh && (yield* access.readable(target))) return true;
          const allowed = yield* api({
            account: input.account,
            endpoint: `repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}`,
          }).pipe(
            Effect.mapError(unavailable),
            Effect.as(true),
            Effect.catchIf(
              (error) => error.reason === 'no-access',
              () => Effect.succeed(false),
            ),
          );
          yield* access.rememberReadable(target, allowed);
          if (!allowed) yield* access.forgetAccounts;
          return allowed;
        }),
        read: (input) =>
          readPull(input, detailQuery, detailSchema).pipe(
            Effect.flatMap(({ pullRequest, ...repository }) =>
              pullRequest === null
                ? Effect.fail(new GitHubPullRequestNotFoundError())
                : Effect.succeed({
                    ...pullRequest,
                    allowedMergeMethods: allowedMergeMethods(repository),
                  }),
            ),
          ),
        checks: (input) =>
          readPull(input, CHECKS_QUERY, checksSchema).pipe(
            Effect.flatMap(({ pullRequest }) =>
              pullRequest === null
                ? Effect.fail(new GitHubPullRequestNotFoundError())
                : Effect.succeed(pullRequest),
            ),
          ),
        list: Effect.fn('GitHubReader.list')(function* (input) {
          const { open, recent } = yield* readList(
            input,
            listQuery,
            listSchema,
          );
          const listed = new Map(open.nodes.map((pull) => [pull.number, pull]));
          if (open.pageInfo.hasNextPage) {
            const found = new Set(
              open.nodes.flatMap((pull) =>
                pull.isCrossRepository === true ? [] : [pull.headRefName],
              ),
            );
            const missing = [...new Set(input.branches)].filter(
              (branch) => !found.has(branch),
            );
            const read = yield* Effect.forEach(
              Arr.chunksOf(missing, BRANCHES_PER_READ),
              (branches) =>
                readList(
                  input,
                  branchesQuery(branches),
                  branchesSchema,
                  Object.fromEntries(
                    branches.map((branch, index) => [`branch${index}`, branch]),
                  ),
                ),
              { concurrency: BRANCH_READS_AT_ONCE },
            );
            for (const { nodes } of read.flatMap((found) =>
              Object.values(found),
            ))
              for (const pull of nodes)
                if (pull.isCrossRepository !== true)
                  listed.set(pull.number, pull);
          }
          return {
            open: [...listed.values()],
            openCount: open.pageInfo.hasNextPage
              ? open.totalCount
              : listed.size,
            everyOpen: !open.pageInfo.hasNextPage,
            recent: recent.nodes,
            truncated: recent.pageInfo.hasNextPage,
          };
        }),
      });
    }),
  );
