import { Effect, Context, Layer } from 'effect';
import { type ProjectNotFoundError } from '@porcelain/projects/errors';
import {
  ListKnownWorktreesService,
  ListRegisteredProjectsService,
  ReadWorktreeActivityService,
  RecordWorktreeActivityService,
} from '@porcelain/projects/services';
import { knownWorktreesChange } from '@porcelain/projects/rules';
import { EventPublisher } from '../../ports/event-publisher.ts';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { Lanes } from '../../runtime/lanes.ts';

export class DateWorktreesUseCase extends Context.Service<
  DateWorktreesUseCase,
  { readonly execute: () => Effect.Effect<void, ProjectNotFoundError> }
>()('@porcelain/server/DateWorktreesUseCase') {
  static readonly layer = Layer.effect(
    DateWorktreesUseCase,
    Effect.gen(function* () {
      const listRegisteredProjectsCapability =
        yield* ListRegisteredProjectsService;
      const listKnownWorktreesCapability = yield* ListKnownWorktreesService;
      const lanesCapability = yield* Lanes;
      const laneKeysCapability = yield* LaneKeys;
      const readWorktreeActivityCapability = yield* ReadWorktreeActivityService;
      const recordWorktreeActivityCapability =
        yield* RecordWorktreeActivityService;
      const eventsCapability = yield* EventPublisher;
      const readInventory = Effect.fn('DateWorktreesUseCase.readInventory')(
        function* () {
          const inventory = yield* listRegisteredProjectsCapability.execute();
          const { listings } =
            yield* listKnownWorktreesCapability.execute(inventory);
          return { inventory, listings };
        },
      );

      return {
        execute: Effect.fn('DateWorktreesUseCase.execute')(
          function* (): Effect.fn.Return<void, ProjectNotFoundError> {
            const { listings } = yield* lanesCapability.run(
              laneKeysCapability.inventory(),
              'read',
              readInventory,
            );
            const observations = yield* readWorktreeActivityCapability.execute({
              listings,
            });
            if (observations.length === 0) return;
            const recorded = yield* lanesCapability.run(
              laneKeysCapability.inventory(),
              'write',
              () =>
                Effect.gen(function* () {
                  const { inventory, listings: before } =
                    yield* readInventory();
                  yield* recordWorktreeActivityCapability.execute({
                    observations,
                  });
                  const { listings: after } =
                    yield* listKnownWorktreesCapability.execute(inventory);
                  return knownWorktreesChange(before, after);
                }),
            );
            if (recorded !== undefined)
              yield* eventsCapability.inventoryChanged(
                recorded === 'activity' ? 'activity' : undefined,
              );
          },
        ),
      };
    }),
  );
}
