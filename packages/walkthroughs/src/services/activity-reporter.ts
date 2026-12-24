import { DateTime, Duration, Effect, Scope } from 'effect';
import type { WalkthroughActivity } from '../models/walkthrough.ts';

const ACTIVITY_INTERVAL = Duration.seconds(1);

export const activityReporter = Effect.fnUntraced(function* (
  about: Pick<WalkthroughActivity, 'runId' | 'messageId'>,
  announce: (activity: WalkthroughActivity) => Effect.Effect<void>,
) {
  const scope = yield* Scope.Scope;
  let latest: WalkthroughActivity | undefined;
  return Effect.fnUntraced(function* (message: string) {
    const at = yield* DateTime.now.pipe(Effect.map(DateTime.formatIso));
    const announcing = latest !== undefined;
    latest = { ...about, at, message };
    if (announcing) return;
    yield* Effect.sleep(ACTIVITY_INTERVAL).pipe(
      Effect.andThen(
        Effect.suspend(() => {
          const activity = latest;
          latest = undefined;
          return activity === undefined ? Effect.void : announce(activity);
        }),
      ),
      Effect.forkIn(scope),
    );
  });
});
