import { Effect, FileSystem } from 'effect';
import { join } from 'node:path';
import type { ActionFailure, ActionPlatform } from '../dtos/action-failure.ts';
import type { GitProcessRunner } from '../interfaces/git-process-runner.ts';
import { readActionCommand } from './read-action-command.ts';
import { readActionFile } from './read-action-file.ts';

const OPENING = /^<{7}(?: |\r?$)/mu;
const CLOSING = /^>{7}(?: |\r?$)/mu;

export const findConflictMarkers = Effect.fn('Git.findConflictMarkers')(
  function* (
    process: GitProcessRunner,
    paths: readonly string[],
  ): Effect.fn.Return<string[], ActionFailure, ActionPlatform> {
    const chosen = new Set(paths);
    const unmerged = new Set(
      (yield* readActionCommand(process, ['ls-files', '--unmerged', '-z']))
        .split('\0')
        .map((entry) => entry.slice(entry.indexOf('\t') + 1))
        .filter((path) => chosen.has(path)),
    );
    if (!unmerged.size) return [];
    const root = (yield* readActionCommand(process, [
      'rev-parse',
      '--show-toplevel',
    ])).replace(/\n$/u, '');
    const fs = yield* FileSystem.FileSystem;
    const marked: string[] = [];
    for (const path of unmerged) {
      const file = join(root, path);
      if (!(yield* readActionFile(file))?.isFile()) continue;
      const content = new TextDecoder().decode(yield* fs.readFile(file));
      if (OPENING.test(content) && CLOSING.test(content)) marked.push(path);
    }
    return marked;
  },
);
