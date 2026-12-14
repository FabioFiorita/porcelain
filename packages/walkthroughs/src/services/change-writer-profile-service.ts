import { Context, Effect, Layer } from 'effect';
import { WalkthroughStore } from '../ports/walkthrough-store.ts';
import { WalkthroughFailedError } from '../errors/walkthrough-failed-error.ts';
import type { ChangeWriterProfile } from '../models/walkthrough.ts';

export class ChangeWriterProfileService extends Context.Service<
  ChangeWriterProfileService,
  {
    readonly execute: (
      input: ChangeWriterProfile,
    ) => Effect.Effect<boolean, WalkthroughFailedError>;
  }
>()('@porcelain/walkthroughs/ChangeWriterProfileService') {
  static readonly layer = Layer.effect(
    ChangeWriterProfileService,
    Effect.gen(function* () {
      const store = yield* WalkthroughStore;
      return {
        execute: Effect.fn('ChangeWriterProfileService.execute')(function* (
          input: ChangeWriterProfile,
        ) {
          if (input.action === 'add') {
            if (
              !input.home.startsWith('~/.' + input.provider + '-') ||
              !input.name.trim() ||
              /^(claude|codex)$/i.test(input.name.trim())
            )
              return yield* new WalkthroughFailedError({
                kind: 'other',
                message:
                  'Use a distinct profile name and a configuration directory for this provider.',
              });
          }
          if (!(yield* store.changeProfile(input)))
            return yield* new WalkthroughFailedError({
              kind: 'other',
              message: 'That profile name is already in use.',
            });
          return true;
        }),
      };
    }),
  );
}
