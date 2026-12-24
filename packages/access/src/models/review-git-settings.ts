import { Schema } from 'effect';
import type { Viewer } from './device.ts';

export const reviewGitSettingsSchema = Schema.Struct({
  pullStrategy: Schema.Literals(['merge', 'rebase']),
  collapseSpecs: Schema.Boolean,
  archiveDeleteWorktree: Schema.Boolean,
  archiveDeleteLocalBranch: Schema.Boolean,
  archiveDeleteRemoteBranch: Schema.Boolean,
  checkRemote: Schema.optional(Schema.Boolean),
});
export type ReviewGitSettings = typeof reviewGitSettingsSchema.Type;

export type ReviewGitSettingsSnapshot = {
  readonly revision: number;
  readonly settings: ReviewGitSettings;
};

export type SaveReviewGitSettingsInput = {
  viewer: Viewer;
  local: boolean;
  change: Partial<ReviewGitSettings>;
};
