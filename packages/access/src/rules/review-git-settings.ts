import type {
  ReviewGitSettings,
  ReviewGitSettingsSnapshot,
} from '../models/review-git-settings.ts';

export const startingReviewGitSettings: ReviewGitSettingsSnapshot = {
  revision: 0,
  settings: {
    pullStrategy: 'merge',
    collapseSpecs: true,
    archiveDeleteWorktree: true,
    archiveDeleteLocalBranch: true,
    archiveDeleteRemoteBranch: false,
  },
};

export function changedReviewGitSettings(
  current: ReviewGitSettingsSnapshot,
  change: Partial<ReviewGitSettings>,
): ReviewGitSettingsSnapshot {
  return {
    revision: current.revision + 1,
    settings: { ...current.settings, ...change },
  };
}

export function checksRemote(settings: ReviewGitSettingsSnapshot): boolean {
  return settings.settings.checkRemote !== false;
}
