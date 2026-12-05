import { Effect, Context, Layer } from 'effect';
import { type MoveFilePreferencesInput } from '../models/move-file-preferences.ts';
import { FilePreferenceStore } from '../ports/file-preference-store.ts';
import { movedFilePreferences } from '../rules/moved-file-preferences.ts';

export class MoveFilePreferencesService extends Context.Service<
  MoveFilePreferencesService,
  {
    readonly execute: (
      input: MoveFilePreferencesInput,
    ) => Effect.Effect<boolean>;
  }
>()('@porcelain/projects/MoveFilePreferencesService') {
  static readonly layer = Layer.effect(
    MoveFilePreferencesService,
    Effect.gen(function* () {
      const filePreferenceCapability = yield* FilePreferenceStore;

      return {
        execute: Effect.fn('MoveFilePreferencesService.execute')(function* (
          input: MoveFilePreferencesInput,
        ): Effect.fn.Return<boolean> {
          const { projectId } = input;
          const moved = movedFilePreferences(
            yield* filePreferenceCapability.list({ projectId }),
            input.path,
            input.destination,
          );
          for (const path of moved.remove)
            yield* filePreferenceCapability.remove({ projectId, path });
          for (const preference of moved.save)
            yield* filePreferenceCapability.save({ projectId, preference });
          return moved.remove.length > 0;
        }),
      };
    }),
  );
}
