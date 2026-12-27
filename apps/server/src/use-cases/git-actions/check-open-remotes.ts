import { Context, Effect, Layer } from 'effect';
import { checksRemote } from '@porcelain/access/rules';
import { ReadReviewGitSettingsService } from '@porcelain/access/services';
import type { RemoteCheck } from '@porcelain/git-actions/models';
import {
  CheckRemoteService,
  RecordRemoteMoveService,
} from '@porcelain/git-actions/services';
import { OpenWorktrees } from '../../ports/open-worktrees.ts';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { Lanes } from '../../runtime/lanes.ts';
import { RemoteCheckSchedule } from '../../runtime/remote-check-schedule.ts';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';

export class CheckOpenRemotesUseCase extends Context.Service<
  CheckOpenRemotesUseCase,
  { readonly execute: () => Effect.Effect<void> }
>()('@porcelain/server/CheckOpenRemotesUseCase') {
  static readonly layer = Layer.effect(
    CheckOpenRemotesUseCase,
    Effect.gen(function* () {
      const access = yield* WorktreeAccess;
      const checkRemote = yield* CheckRemoteService;
      const recordMove = yield* RecordRemoteMoveService;
      const lanes = yield* Lanes;
      const keys = yield* LaneKeys;
      const open = yield* OpenWorktrees;
      const schedule = yield* RemoteCheckSchedule;
      const settings = yield* ReadReviewGitSettingsService;

      const check = Effect.fn('CheckOpenRemotesUseCase.check')(function* (
        worktreeId: string,
      ) {
        if (!(yield* schedule.due(worktreeId))) return;
        const found = yield* access.checkRemote(worktreeId, (worktree) =>
          Effect.gen(function* () {
            if (yield* schedule.waitsForPerson(worktree.repositoryId))
              return { kind: 'needs-person' } satisfies RemoteCheck;
            const answer = yield* checkRemote.execute({ worktreeId });
            if (answer.kind === 'needs-person')
              yield* schedule.waitForPerson(worktree.repositoryId);
            return answer;
          }),
        );
        if (found.kind === 'moved')
          yield* access.gitAction(worktreeId, { rewritesFiles: false }, () =>
            recordMove.execute(found.move),
          );
      });

      return {
        execute: Effect.fn('CheckOpenRemotesUseCase.execute')(function* () {
          const saved = yield* lanes.run(keys.access(), 'read', () =>
            settings.execute(),
          );
          if (!checksRemote(saved)) return;
          yield* Effect.forEach(
            yield* open.list(),
            (worktreeId) => Effect.ignore(check(worktreeId)),
            { concurrency: 2, discard: true },
          );
        }),
      };
    }),
  );
}
