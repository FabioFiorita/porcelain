import { Effect, Layer } from 'effect';
import { WorkspaceSelectionCleanup } from '../../projects/ports/workspace-selection-cleanup.ts';
import type { UnsentStorage } from '../store/unsent.ts';

export const forgetUnsentTexts = (storage: UnsentStorage) =>
  Layer.effect(
    WorkspaceSelectionCleanup,
    Effect.map(WorkspaceSelectionCleanup, ({ forgetEnvironment }) => ({
      forgetEnvironment: (environmentId) =>
        forgetEnvironment(environmentId).pipe(
          Effect.ensuring(
            Effect.try(() => storage.remove(environmentId)).pipe(Effect.ignore),
          ),
        ),
    })),
  );
