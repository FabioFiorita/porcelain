import { Effect } from 'effect';
import { FindWorktreeForPathService } from '@porcelain/projects/services';
import { ReadInventoryUseCasePort } from '../ports/read-inventory-use-case-port.ts';

export const makeWorktreeAtPath = Effect.gen(function* () {
  const inventory = yield* ReadInventoryUseCasePort;
  const find = yield* FindWorktreeForPathService;
  return Effect.fn('WorktreeAtPath.find')(function* (path: string) {
    const report = yield* inventory.execute().pipe(Effect.orDie);
    return yield* find.execute({
      worktrees: report.projects.flatMap(({ worktrees }) => worktrees),
      path,
    });
  });
});
