import { Context, Effect, Layer } from 'effect';
import type { OpenTargetNotFoundError } from '@porcelain/projects/errors';
import { ResolveOpenTargetService } from '@porcelain/projects/services';
import type {
  OpenTarget,
  OpenTargetQuery,
} from '@porcelain/contracts/projects';
import { ReadInventoryUseCasePort } from '../../ports/read-inventory-use-case-port.ts';

export class ResolveOpenTargetUseCase extends Context.Service<
  ResolveOpenTargetUseCase,
  {
    readonly execute: (
      input: OpenTargetQuery,
    ) => Effect.Effect<OpenTarget, OpenTargetNotFoundError>;
  }
>()('@porcelain/server/ResolveOpenTargetUseCase') {
  static readonly layer = Layer.effect(
    ResolveOpenTargetUseCase,
    Effect.gen(function* () {
      const inventory = yield* ReadInventoryUseCasePort;
      const resolve = yield* ResolveOpenTargetService;
      return {
        execute: Effect.fn('ResolveOpenTargetUseCase.execute')(function* (
          input: OpenTargetQuery,
        ) {
          const { projects } = yield* inventory.execute().pipe(Effect.orDie);
          return yield* resolve.execute({ projects, ...input });
        }),
      };
    }),
  );
}
