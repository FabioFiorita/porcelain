import { Schema, SchemaTransformation } from 'effect';
import {
  CHANGE_COUNTS_PER_REQUEST,
  WORKTREE_ID_LENGTH,
} from '../shared/limits.ts';
import { worktreeIdSchema } from '../shared/schema.ts';

const WORKTREE_ID = `[0-9a-f]{${WORKTREE_ID_LENGTH}}`;
const worktreeIdListWireSchema = Schema.String.check(
  Schema.isPattern(
    new RegExp(
      `^${WORKTREE_ID}(?:,${WORKTREE_ID}){0,${CHANGE_COUNTS_PER_REQUEST - 1}}$`,
    ),
  ),
);
const worktreeIdListValueSchema = Schema.Array(worktreeIdSchema);

export const readChangeCountsQuerySchema = Schema.Struct({
  worktreeIds: worktreeIdListWireSchema.pipe(
    Schema.decodeTo(
      worktreeIdListValueSchema,
      SchemaTransformation.transform<
        typeof worktreeIdListValueSchema.Type,
        typeof worktreeIdListWireSchema.Type
      >({
        decode: (list) => list.split(','),
        encode: (ids) => ids.join(','),
      }),
    ),
  ),
});
export type ReadChangeCountsQuery = typeof readChangeCountsQuerySchema.Type;

export const readChangeCountsResponseSchema = Schema.Struct({
  environmentId: Schema.String.check(Schema.isUUID()),
  counts: Schema.Array(
    Schema.Struct({
      worktreeId: worktreeIdSchema,
      changedFiles: Schema.Number.check(Schema.isInt()).check(
        Schema.isGreaterThanOrEqualTo(0),
      ),
    }),
  ).check(Schema.isMaxLength(CHANGE_COUNTS_PER_REQUEST)),
});
export type ReadChangeCountsResponse =
  typeof readChangeCountsResponseSchema.Type;
