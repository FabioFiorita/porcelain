import { Context, Effect, Layer } from 'effect';
import { ResolveWalkthroughWriterService } from './resolve-walkthrough-writer-service.ts';
import { WalkthroughModelReader } from '../ports/walkthrough-model-reader.ts';
export class ReadCommitProfileModelsService extends Context.Service<
  ReadCommitProfileModelsService,
  {
    readonly execute: (
      projectId: string,
    ) => Effect.Effect<{ id: string; label: string }[] | undefined>;
  }
>()('@porcelain/walkthroughs/ReadCommitProfileModelsService') {
  static readonly layer = Layer.effect(
    ReadCommitProfileModelsService,
    Effect.gen(function* () {
      const resolve = yield* ResolveWalkthroughWriterService;
      const reader = yield* WalkthroughModelReader;
      return {
        execute: Effect.fn('ReadCommitProfileModelsService.execute')(function* (
          projectId: string,
        ) {
          const writer = yield* resolve.execute({
            projectId,
            writer: undefined,
            models: [],
          });
          if (writer.profile === undefined) return undefined;
          const models = (yield* reader.read(writer.profile)).filter(
            (entry) =>
              entry.profile === writer.profile &&
              entry.provider === writer.provider,
          );
          if (writer.provider === 'claude')
            return ['Sonnet', 'Haiku'].flatMap((family) => {
              const newest = models.find((entry) => entry.family === family);
              return newest
                ? {
                    id: `claude:${family.toLowerCase()}:${newest.profile}`,
                    label: `${newest.profileName} / ${family}`,
                  }
                : [];
            });
          return models.map((entry) => ({
            id: `${entry.provider}:${entry.model}:${entry.profile}`,
            label: `${entry.profileName} / ${entry.label}`,
          }));
        }),
      };
    }),
  );
}
