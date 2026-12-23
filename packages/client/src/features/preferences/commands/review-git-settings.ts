import { Effect, Option } from 'effect';
import { Atom } from 'effect/reactivity';
import type { SaveReviewGitSettingsRequest } from '@porcelain/contracts/access';
import type { RuntimeConnection } from '../../../shared/api/connection.ts';
import { porcelainClient } from '../../../shared/api/client.ts';
import {
  commandView,
  settledFailure,
} from '../../../shared/api/command-view.ts';
import { reviewGitSettingsSaveMessage } from '../rules/review-git-settings.ts';
import {
  ReviewGitSettingsState,
  reviewGitSettingsRuntime,
} from '../store/review-git-settings.ts';

export const saveReviewGitSettings = Atom.family(
  (connection: RuntimeConnection) =>
    reviewGitSettingsRuntime(connection).fn(
      (change: SaveReviewGitSettingsRequest) =>
        Effect.gen(function* () {
          const client = yield* porcelainClient(connection);
          const settings = yield* ReviewGitSettingsState;
          return yield* settings.confirm(
            client.request((api) =>
              api.reviewGitSettings.saveReviewGitSettings({ payload: change }),
            ),
            (_, saved) => Option.some(saved),
            (current) => ({
              ...current,
              preview: { ...(current.preview ?? current.settings), ...change },
            }),
          );
        }),
      { concurrent: true },
    ),
);

export const refreshReviewGitSettings = Atom.family(
  (connection: RuntimeConnection) =>
    reviewGitSettingsRuntime(connection).fn(
      (_input: void) =>
        Effect.gen(function* () {
          const client = yield* porcelainClient(connection);
          const settings = yield* ReviewGitSettingsState;
          yield* settings.refresh(
            client.request((api) =>
              api.reviewGitSettings.readReviewGitSettings(),
            ),
          );
        }),
      { concurrent: true },
    ),
);

export const reviewGitSettingsSaving = Atom.family(
  (connection: RuntimeConnection) =>
    commandView(saveReviewGitSettings(connection), (result) => ({
      saving: result.waiting,
      failure: settledFailure(result, reviewGitSettingsSaveMessage),
    })),
);
