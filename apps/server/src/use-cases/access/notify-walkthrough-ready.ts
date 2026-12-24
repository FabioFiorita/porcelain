import { Context, Effect, Layer } from 'effect';
import {
  ForgetPushTokensService,
  ListPushTokensService,
  ReadEnvironmentService,
} from '@porcelain/access/services';
import { PushSender } from '../../ports/push-sender.ts';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { Lanes } from '../../runtime/lanes.ts';

export class NotifyWalkthroughReadyUseCase extends Context.Service<
  NotifyWalkthroughReadyUseCase,
  {
    readonly execute: (input: {
      run: { projectId: string; worktreeId: string };
    }) => Effect.Effect<void>;
  }
>()('@porcelain/server/NotifyWalkthroughReadyUseCase') {
  static readonly layer = Layer.effect(
    NotifyWalkthroughReadyUseCase,
    Effect.gen(function* () {
      const list = yield* ListPushTokensService;
      const forget = yield* ForgetPushTokensService;
      const environment = yield* ReadEnvironmentService;
      const sender = yield* PushSender;
      const lanes = yield* Lanes;
      const keys = yield* LaneKeys;

      return {
        execute: Effect.fn('NotifyWalkthroughReadyUseCase.execute')(function* ({
          run,
        }) {
          const tokens = yield* lanes.run(keys.access(), 'read', () =>
            list.execute(),
          );
          if (tokens.length === 0) return;
          const { environmentId } = yield* environment
            .execute()
            .pipe(Effect.orDie);
          const { unknownTokens } = yield* sender.send(tokens, {
            title: 'A Walkthrough is ready',
            body: 'Tap to read it.',
            data: {
              environmentId,
              projectId: run.projectId,
              worktreeId: run.worktreeId,
            },
          });
          if (unknownTokens.length > 0)
            yield* lanes.run(keys.access(), 'write', () =>
              forget.execute(unknownTokens),
            );
        }),
      };
    }),
  );
}
