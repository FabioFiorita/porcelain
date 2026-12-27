import { Effect } from 'effect';
import type { ReviewGitSettingsSnapshot } from '../../src/models/review-git-settings.ts';
import type { ReviewGitSettingsStore } from '../../src/ports/review-git-settings-store.ts';

export class InMemoryReviewGitSettingsStore implements ReviewGitSettingsStore {
  private snapshot: ReviewGitSettingsSnapshot | undefined;

  read(): Effect.Effect<ReviewGitSettingsSnapshot | undefined> {
    return Effect.sync(() => structuredClone(this.snapshot));
  }

  write(input: ReviewGitSettingsSnapshot): Effect.Effect<void> {
    return Effect.sync(() => {
      this.snapshot = structuredClone(input);
    });
  }
}
