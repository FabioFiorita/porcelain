import { Schema } from 'effect';
import {
  BRANCH_BASES,
  COMMIT_FILES,
  COMMIT_MODEL_LENGTH,
} from '../shared/limits.ts';
import { nullableAsUndefined } from '../shared/schema.ts';
import { branchRefSchema } from '../shared/branch-ref.ts';
import { fingerprintSchema } from '../shared/fingerprint.ts';
import { oidSchema } from '../shared/oid.ts';
import { worktreeIdSchema } from '../shared/schema.ts';
import { comparisonPathsSchema, comparisonPatchesSchema } from './git-diff.ts';

const branchBaseSchema = Schema.Struct({ ref: Schema.String, oid: oidSchema });

const branchFileSchema = Schema.Struct({
  path: Schema.String,
  oldPath: nullableAsUndefined(Schema.String),
  newPath: nullableAsUndefined(Schema.String),
  status: Schema.Literals([
    'added',
    'deleted',
    'modified',
    'renamed',
    'type-changed',
  ]),
  oldOid: Schema.optional(oidSchema),
  newOid: Schema.optional(oidSchema),
  oldMode: Schema.String,
  newMode: Schema.String,
  fingerprint: fingerprintSchema,
});

export const readBranchChangesQuerySchema = Schema.Struct({
  base: Schema.optional(branchRefSchema),
});
export const readBranchChangesResponseSchema = Schema.Struct({
  worktreeId: worktreeIdSchema,
  head: Schema.Struct({
    oid: oidSchema,
    branch: nullableAsUndefined(Schema.String),
  }),
  base: nullableAsUndefined(branchBaseSchema),
  mergeBaseOid: nullableAsUndefined(oidSchema),
  commits: Schema.Number.check(Schema.isInt()).check(
    Schema.isGreaterThanOrEqualTo(0),
  ),
  files: Schema.Array(branchFileSchema).check(Schema.isMaxLength(COMMIT_FILES)),
});

export const organizeBranchDiffRequestSchema = Schema.Struct({
  base: Schema.optional(branchRefSchema),
  model: Schema.String.check(Schema.isMinLength(1)).check(
    Schema.isMaxLength(COMMIT_MODEL_LENGTH),
  ),
});
export const organizeBranchDiffResponseSchema = Schema.Struct({
  worktreeId: worktreeIdSchema,
  headOid: oidSchema,
  mergeBaseOid: nullableAsUndefined(oidSchema),
  groups: Schema.Array(
    Schema.Struct({
      title: Schema.String,
      why: Schema.String,
      look: Schema.Boolean,
      paths: Schema.Array(Schema.String),
    }),
  ).check(Schema.isMaxLength(COMMIT_FILES)),
});

export const readBranchDiffsRequestSchema = Schema.Struct({
  baseOid: oidSchema,
  headOid: oidSchema,
  paths: comparisonPathsSchema,
  hideWhitespace: Schema.optional(Schema.Boolean),
});
export const readBranchDiffsResponseSchema = Schema.Struct({
  diffs: comparisonPatchesSchema,
});

export const listBranchBasesResponseSchema = Schema.Struct({
  defaultRef: nullableAsUndefined(Schema.String),
  bases: Schema.Array(
    Schema.Struct({
      ref: Schema.String,
      name: Schema.String,
      remote: Schema.Boolean,
    }),
  ).check(Schema.isMaxLength(BRANCH_BASES)),
});

export type ReadBranchChangesQuery = typeof readBranchChangesQuerySchema.Type;
export type ReadBranchChangesResponse =
  typeof readBranchChangesResponseSchema.Type;
export type OrganizeBranchDiffRequest =
  typeof organizeBranchDiffRequestSchema.Type;
export type OrganizeBranchDiffResponse =
  typeof organizeBranchDiffResponseSchema.Type;
export type ReadBranchDiffsRequest = typeof readBranchDiffsRequestSchema.Type;
export type ReadBranchDiffsResponse = typeof readBranchDiffsResponseSchema.Type;
export type ListBranchBasesResponse = typeof listBranchBasesResponseSchema.Type;
