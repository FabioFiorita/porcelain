import { Lanes } from '../../runtime/lanes.ts';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { Context, Effect, Layer } from 'effect';
import type {
  WalkthroughWriterSettings,
  WalkthroughWriterSettingsQuery,
} from '@porcelain/contracts/walkthroughs';
import { ReadWalkthroughWriterSettingsService } from '@porcelain/walkthroughs/services';
export class ReadWalkthroughWriterSettingsUseCase extends Context.Service<
  ReadWalkthroughWriterSettingsUseCase,
  {
    readonly execute: (
      input: WalkthroughWriterSettingsQuery,
    ) => Effect.Effect<WalkthroughWriterSettings>;
  }
>()('@porcelain/server/ReadWalkthroughWriterSettingsUseCase') {
  static readonly layer = Layer.effect(
    ReadWalkthroughWriterSettingsUseCase,
    Effect.gen(function* () {
      const lanes = yield* Lanes;
      const keys = yield* LaneKeys;
      const service = yield* ReadWalkthroughWriterSettingsService;
      return {
        execute: Effect.fn('ReadWalkthroughWriterSettingsUseCase.execute')(
          function* ({ projectId, refresh }) {
            const result = yield* lanes.run(keys.walkthroughs(), 'read', () =>
              service.execute({
                projectId,
                refresh: refresh === 'true',
              }),
            );
            return result;
          },
        ),
      };
    }),
  );
}
