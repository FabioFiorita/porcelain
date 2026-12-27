import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup } from 'effect/http-api';
import {
  BranchBaseNotFoundError,
  CommitNotFoundError,
  UnbornBranchError,
  UnrelatedBranchError,
} from '@porcelain/changes/errors';
import { OverviewNotFoundError } from '@porcelain/walkthroughs/errors';
import {
  claimDraftSchema,
  walkthroughOverviewSchema,
} from '@porcelain/walkthroughs/models';
import { branchRefSchema } from '../shared/branch-ref.ts';
import { gitReadFailures } from '../shared/git-read-failures.ts';
import { porcelainApi } from '../shared/http-api.ts';
import { PairedRequest } from '../shared/http-caller.ts';
import { httpFailure } from '../shared/http-failure.ts';
import { worktreeFailures } from '../shared/worktree-failures.ts';
import { worktreeParamsSchema } from '../shared/worktree-params.ts';

export const MAX_PAGE_LENGTH = 8 * 1024 * 1024;

export const UNEXPLAINED_CLAIM = 'unexplained';
const CLAIM_ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
export const claimDraftsSchema = Schema.Array(claimDraftSchema).check(
  Schema.isMinLength(1),
  Schema.isMaxLength(100),
  Schema.makeFilter((claims) => {
    const wrong = claims.find(({ id }) => !CLAIM_ID.test(id));
    if (wrong)
      return `Claim id "${wrong.id}" needs small letters, digits and hyphens, at most 60`;
    if (claims.some(({ id }) => id === UNEXPLAINED_CLAIM))
      return `Claim id "${UNEXPLAINED_CLAIM}" stands for the files no claim explains`;
    const empty = claims.find(({ parts }) => parts.length === 0);
    if (empty) return `Claim "${empty.id}" needs at least one part`;
    return (
      new Set(claims.map(({ id }) => id)).size === claims.length ||
      'Each claim needs its own id'
    );
  }),
);

const pageParamsSchema = Schema.Struct({
  ...worktreeParamsSchema.fields,
  pageId: Schema.String.check(Schema.isMinLength(1)),
});
export const walkthroughPageSchema = Schema.Struct({ html: Schema.String });
const worktreePathQuerySchema = Schema.Struct({
  path: Schema.String.check(Schema.isMinLength(1)),
});
const addOverviewRequestSchema = Schema.Struct({
  html: Schema.optional(
    Schema.String.check(
      Schema.isMinLength(1),
      Schema.isMaxLength(MAX_PAGE_LENGTH),
    ),
  ),
  claims: Schema.optional(claimDraftsSchema),
  base: Schema.optional(branchRefSchema),
});
const addOverviewResponseSchema = Schema.Struct({
  claims: Schema.Int,
  files: Schema.Int,
  baseRef: Schema.optional(Schema.String),
  unexplained: Schema.Array(Schema.String),
  warnings: Schema.Array(Schema.String),
});
const readOverviewResponseSchema = Schema.Struct({
  ...walkthroughOverviewSchema.fields,
  command: Schema.String,
});
const removeOverviewQuerySchema = Schema.Struct({
  part: Schema.optional(Schema.Literals(['page', 'claims'])),
});
export type ReadOverviewResponse = typeof readOverviewResponseSchema.Type;
export type RemoveOverviewQuery = typeof removeOverviewQuerySchema.Type;
export type WalkthroughPageParams = typeof pageParamsSchema.Type;
export type WalkthroughPage = typeof walkthroughPageSchema.Type;
export type WorktreePathQuery = typeof worktreePathQuerySchema.Type;
export type AddOverviewRequest = typeof addOverviewRequestSchema.Type;
export type AddOverviewResponse = typeof addOverviewResponseSchema.Type;

const readFailures = [...worktreeFailures, ...gitReadFailures] as const;
const notFound = httpFailure(OverviewNotFoundError, 'NotFound');

export class WalkthroughOverviewApi extends porcelainApi.add(
  HttpApiGroup.make('walkthroughOverview')
    .add(
      HttpApiEndpoint.get(
        'readWalkthroughOverview',
        '/api/worktrees/:worktreeId/walkthrough-overview',
        {
          disableCodecs: true,
          params: worktreeParamsSchema,
          success: readOverviewResponseSchema,
          error: readFailures,
        },
      ),
      HttpApiEndpoint.get(
        'readWalkthroughPage',
        '/api/worktrees/:worktreeId/walkthrough-overview/pages/:pageId',
        {
          disableCodecs: true,
          params: pageParamsSchema,
          success: walkthroughPageSchema,
          error: [...readFailures, notFound],
        },
      ),
      HttpApiEndpoint.delete(
        'removeWalkthroughOverview',
        '/api/worktrees/:worktreeId/walkthrough-overview',
        {
          disableCodecs: true,
          params: worktreeParamsSchema,
          query: removeOverviewQuerySchema.fields,
          success: walkthroughOverviewSchema,
          error: readFailures,
        },
      ),
      HttpApiEndpoint.post(
        'checkWalkthroughClaims',
        '/api/worktrees/:worktreeId/walkthrough-overview/check',
        {
          disableCodecs: true,
          params: worktreeParamsSchema,
          success: walkthroughOverviewSchema,
          error: [...readFailures, notFound],
        },
      ),
    )
    .middleware(PairedRequest),
) {}

export class OwnerOverviewApi extends porcelainApi.add(
  HttpApiGroup.make('ownerOverview')
    .add(
      HttpApiEndpoint.put('addOverview', '/worktree-walkthrough', {
        disableCodecs: true,
        query: worktreePathQuerySchema.fields,
        payload: addOverviewRequestSchema,
        success: addOverviewResponseSchema,
        error: [
          ...readFailures,
          httpFailure(BranchBaseNotFoundError, 'NotFound'),
          httpFailure(CommitNotFoundError, 'NotFound'),
          httpFailure(UnbornBranchError, 'Conflict'),
          httpFailure(UnrelatedBranchError, 'Conflict'),
        ],
      }),
      HttpApiEndpoint.delete('removeOverview', '/worktree-walkthrough', {
        disableCodecs: true,
        query: worktreePathQuerySchema.fields,
        success: walkthroughOverviewSchema,
        error: readFailures,
      }),
    )
    .middleware(PairedRequest),
) {}
