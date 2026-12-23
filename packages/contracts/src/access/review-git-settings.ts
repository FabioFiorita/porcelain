import { Schema, Struct } from 'effect';
import { reviewGitSettingsSchema } from '@porcelain/access/models';
import type { Principal } from './principal.ts';

export const readReviewGitSettingsResponseSchema = Schema.Struct({
  revision: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)).check(
    Schema.isLessThanOrEqualTo(Number.MAX_SAFE_INTEGER),
  ),
  settings: reviewGitSettingsSchema,
});
export const saveReviewGitSettingsRequestSchema = reviewGitSettingsSchema
  .mapFields(Struct.map(Schema.optionalKey))
  .check(Schema.isMinProperties(1));
export const saveReviewGitSettingsResponseSchema =
  readReviewGitSettingsResponseSchema;

export type ReviewGitSettings = typeof reviewGitSettingsSchema.Type;
export type ReadReviewGitSettingsResponse =
  typeof readReviewGitSettingsResponseSchema.Type;
export type SaveReviewGitSettingsRequest =
  typeof saveReviewGitSettingsRequestSchema.Type;
export type SaveReviewGitSettingsInput = {
  viewer: Principal;
  local: boolean;
  change: SaveReviewGitSettingsRequest;
};
export type SaveReviewGitSettingsResponse =
  typeof saveReviewGitSettingsResponseSchema.Type;
