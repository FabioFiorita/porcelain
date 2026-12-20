import { Schema } from 'effect';
import { nullableAsUndefined } from '../shared/schema.ts';
import { fingerprintSchema } from '../shared/fingerprint.ts';
import { oidSchema } from '../shared/oid.ts';
import { relativePathSchema } from '../shared/relative-path.ts';
import { worktreeIdSchema } from '../shared/schema.ts';
import { gitDiffContentSchema } from './git-diff.ts';
import {
  gitBranchSummarySchema,
  gitChangeSchema,
  gitChangeSelectionSchema,
  omittedChangesSchema,
} from './git-status.ts';
import { CHANGED_PATHS, DIFFS_PER_REQUEST } from '../shared/limits.ts';

const fileChangeSchema = Schema.Struct({
  path: relativePathSchema,
  fingerprint: nullableAsUndefined(fingerprintSchema),
  comparisons: Schema.Array(gitChangeSchema).check(Schema.isMinLength(1)),
});

export const readChangesResponseSchema = Schema.Struct({
  environmentId: Schema.String.check(Schema.isUUID()),
  worktreeId: worktreeIdSchema,
  statusToken: fingerprintSchema,
  headOid: nullableAsUndefined(oidSchema),
  inProgress: nullableAsUndefined(Schema.Literals(['merge', 'rebase'])),
  mergeHeadOid: nullableAsUndefined(oidSchema),
  branch: nullableAsUndefined(gitBranchSummarySchema),
  changes: Schema.Array(fileChangeSchema).check(
    Schema.isMaxLength(CHANGED_PATHS),
  ),
  omittedChanges: Schema.optional(omittedChangesSchema),
});

export const COMPACT_CHANGES_ACCEPT =
  'application/json, application/vnd.porcelain.compact-changes+json';

const [tracked, untracked, unmerged] = gitChangeSchema.members;
const comparisonSchema = Schema.Union([
  Schema.Struct({
    ...tracked.fields,
    oldPath: Schema.optionalKey(tracked.fields.oldPath),
    newPath: Schema.optionalKey(tracked.fields.newPath),
    oldMode: Schema.optionalKey(tracked.fields.oldMode),
    newMode: Schema.optionalKey(tracked.fields.newMode),
    oldOid: Schema.optionalKey(tracked.fields.oldOid),
    newOid: Schema.optionalKey(tracked.fields.newOid),
    supported: Schema.optionalKey(tracked.fields.supported),
  }),
  untracked,
  unmerged,
]);
export const changesPayloadSchema = Schema.Struct({
  ...readChangesResponseSchema.fields,
  changes: Schema.Array(
    Schema.Struct({
      ...fileChangeSchema.fields,
      comparisons: Schema.Array(comparisonSchema).check(Schema.isMinLength(1)),
    }),
  ).check(Schema.isMaxLength(CHANGED_PATHS)),
});
export type ChangesPayload = typeof changesPayloadSchema.Type;

export const readChangeDiffsRequestSchema = Schema.Struct({
  expectedStatusToken: fingerprintSchema,
  expectedFiles: Schema.Array(
    Schema.Struct({
      path: relativePathSchema,
      fingerprint: nullableAsUndefined(fingerprintSchema),
    }),
  )
    .check(Schema.isMinLength(1))
    .check(Schema.isMaxLength(DIFFS_PER_REQUEST)),
  selections: Schema.Array(gitChangeSelectionSchema)
    .check(Schema.isMinLength(1))
    .check(Schema.isMaxLength(DIFFS_PER_REQUEST)),
});

export const readChangeDiffsResponseSchema = Schema.Struct({
  environmentId: Schema.String.check(Schema.isUUID()),
  worktreeId: worktreeIdSchema,
  statusToken: fingerprintSchema,
  diffs: Schema.Array(
    Schema.Struct({
      selection: gitChangeSelectionSchema,
      content: gitDiffContentSchema,
    }),
  ),
});

export const readChangeLinesQuerySchema = Schema.Struct({
  path: relativePathSchema,
  from: Schema.NumberFromString.check(Schema.isInt()).check(
    Schema.isGreaterThanOrEqualTo(1),
  ),
  to: Schema.NumberFromString.check(Schema.isInt()).check(
    Schema.isGreaterThanOrEqualTo(1),
  ),
  at: Schema.Literals(['head', 'worktree']),
});

export const readChangeLinesResponseSchema = Schema.Struct({
  environmentId: Schema.String.check(Schema.isUUID()),
  worktreeId: worktreeIdSchema,
  at: Schema.Literals(['head', 'worktree']),
  path: relativePathSchema,
  from: Schema.Number.check(Schema.isInt()).check(
    Schema.isGreaterThanOrEqualTo(0),
  ),
  to: Schema.Number.check(Schema.isInt()).check(
    Schema.isGreaterThanOrEqualTo(0),
  ),
  lines: Schema.Array(Schema.String),
});

export type ReadChangesResponse = typeof readChangesResponseSchema.Type;
export type ReadChangeDiffsRequest = typeof readChangeDiffsRequestSchema.Type;
export type ReadChangeDiffsResponse = typeof readChangeDiffsResponseSchema.Type;
export type ReadChangeLinesQuery = typeof readChangeLinesQuerySchema.Type;
export type ReadChangeLinesResponse = typeof readChangeLinesResponseSchema.Type;
