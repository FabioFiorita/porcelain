import { Effect } from 'effect';
import type { ActionFailure, ActionPlatform } from '../dtos/action-failure.ts';
import type { GitProcessRunner } from '../interfaces/git-process-runner.ts';
import { readActionCommand } from './read-action-command.ts';

export const readGitPaths = Effect.fn('Git.readGitPaths')(function* (
  process: GitProcessRunner,
  names: readonly string[],
): Effect.fn.Return<string[], ActionFailure, ActionPlatform> {
  const lines = (yield* readActionCommand(process, [
    'rev-parse',
    '--path-format=absolute',
    ...names.flatMap((name) => ['--git-path', name]),
  ]))
    .replace(/\n$/u, '')
    .split('\n');
  const linesPerPath = lines.length / names.length;
  return names.map((_, index) =>
    lines.slice(index * linesPerPath, (index + 1) * linesPerPath).join('\n'),
  );
});
