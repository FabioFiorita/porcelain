import { Effect, Context, Layer } from 'effect';
import { ReviewGitSettingsTrustRequiredError } from '../errors/review-git-settings-trust-required-error.ts';
import type {
  ReviewGitSettingsSnapshot,
  SaveReviewGitSettingsInput,
} from '../models/review-git-settings.ts';
import { DeviceStore } from '../ports/device.ts';
import { ReviewGitSettingsStore } from '../ports/review-git-settings-store.ts';
import { deviceTrusted } from '../rules/device-activity.ts';
import {
  changedReviewGitSettings,
  startingReviewGitSettings,
} from '../rules/review-git-settings.ts';

export class SaveReviewGitSettingsService extends Context.Service<
  SaveReviewGitSettingsService,
  {
    readonly execute: (
      input: SaveReviewGitSettingsInput,
    ) => Effect.Effect<
      ReviewGitSettingsSnapshot,
      ReviewGitSettingsTrustRequiredError
    >;
  }
>()('@porcelain/access/SaveReviewGitSettingsService') {
  static readonly layer = Layer.effect(
    SaveReviewGitSettingsService,
    Effect.gen(function* () {
      const devices = yield* DeviceStore;
      const settings = yield* ReviewGitSettingsStore;

      return {
        execute: Effect.fn('SaveReviewGitSettingsService.execute')(function* (
          input: SaveReviewGitSettingsInput,
        ): Effect.fn.Return<
          ReviewGitSettingsSnapshot,
          ReviewGitSettingsTrustRequiredError
        > {
          const { viewer } = input;
          if (
            viewer.kind === 'device' &&
            !input.local &&
            !deviceTrusted(yield* devices.find({ deviceId: viewer.deviceId }))
          )
            return yield* Effect.fail(
              new ReviewGitSettingsTrustRequiredError(),
            );
          const changed = changedReviewGitSettings(
            (yield* settings.read()) ?? startingReviewGitSettings,
            input.change,
          );
          yield* settings.write(changed);
          return changed;
        }),
      };
    }),
  );
}
