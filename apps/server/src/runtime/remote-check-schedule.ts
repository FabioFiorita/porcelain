import { Clock, Context, Effect, Layer } from 'effect';

export class RemoteCheckSchedule extends Context.Service<
  RemoteCheckSchedule,
  {
    readonly due: (worktreeId: string) => Effect.Effect<boolean>;
    readonly waitsForPerson: (repositoryId: string) => Effect.Effect<boolean>;
    readonly waitForPerson: (repositoryId: string) => Effect.Effect<void>;
    readonly reachedByPerson: (repositoryId: string) => Effect.Effect<void>;
  }
>()('@porcelain/server/RemoteCheckSchedule') {
  static readonly layer = (options: { everyMs: number }) =>
    Layer.effect(
      RemoteCheckSchedule,
      Effect.sync(() => {
        const checked = new Map<string, number>();
        const waiting = new Set<string>();
        return {
          due: Effect.fn('RemoteCheckSchedule.due')(function* (worktreeId) {
            const now = yield* Clock.currentTimeMillis;
            for (const [known, at] of checked)
              if (now - at >= options.everyMs) checked.delete(known);
            if (checked.has(worktreeId)) return false;
            checked.set(worktreeId, now);
            return true;
          }),
          waitsForPerson: (repositoryId) =>
            Effect.sync(() => waiting.has(repositoryId)),
          waitForPerson: (repositoryId) =>
            Effect.sync(() => void waiting.add(repositoryId)),
          reachedByPerson: (repositoryId) =>
            Effect.sync(() => void waiting.delete(repositoryId)),
        };
      }),
    );
}
