import type { WalkthroughFailedError } from '@porcelain/walkthroughs/errors';
import { Context, Effect, Layer } from 'effect';
import type { ChangeWriterProfile } from '@porcelain/contracts/walkthroughs';
import { ChangeWriterProfileService } from '@porcelain/walkthroughs/services';
import { Lanes } from '../../runtime/lanes.ts';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { EventPublisher } from '../../ports/event-publisher.ts';
export class ChangeWriterProfileUseCase extends Context.Service<
  ChangeWriterProfileUseCase,
  {
    readonly execute: (
      input: ChangeWriterProfile,
    ) => Effect.Effect<boolean, WalkthroughFailedError>;
  }
>()('@porcelain/server/ChangeWriterProfileUseCase') {
  static readonly layer = Layer.effect(
    ChangeWriterProfileUseCase,
    Effect.gen(function* () {
      const service = yield* ChangeWriterProfileService;
      const lanes = yield* Lanes;
      const keys = yield* LaneKeys;
      const events = yield* EventPublisher;
      return {
        execute: Effect.fn('ChangeWriterProfileUseCase.execute')(function* (
          input: ChangeWriterProfile,
        ) {
          const result = yield* lanes.run(keys.walkthroughs(), 'write', () =>
            service.execute(input),
          );
          yield* events.inventoryChanged();
          return result;
        }),
      };
    }),
  );
}
