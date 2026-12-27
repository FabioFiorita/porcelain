import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import { expect, it } from '@effect/vitest';
import { Effect, Fiber, FileSystem } from 'effect';
import { TestClock } from 'effect/testing';
import { join } from 'node:path';
import { readLoginShellPath } from './login-shell-path.ts';

const shellThat = Effect.fn('shellThat')(function* (lines: string) {
  const fs = yield* FileSystem.FileSystem;
  const folder = yield* fs.makeTempDirectoryScoped({
    directory: temporaryRoot,
    prefix: 'porcelain-login-shell-',
  });
  const shell = join(folder, 'shell');
  yield* fs.writeFileString(shell, `#!/bin/sh\n${lines}\n`, { mode: 0o755 });
  return { shell, folder };
});

it.effect('takes the PATH a login shell sets, whatever else it prints', () =>
  Effect.gen(function* () {
    const { shell } = yield* shellThat(
      'echo Welcome back\nexport PATH=/from/profile:/usr/bin\neval "$2"\nsleep 600',
    );
    expect(yield* readLoginShellPath(shell)).toBe('/from/profile:/usr/bin');
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect('stops waiting for a login shell that never answers', () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const { shell, folder } = yield* shellThat(
      'touch "$(dirname "$0")/started"\nexec sleep 600',
    );
    const reading = yield* Effect.forkChild(
      readLoginShellPath(shell, '/usr/bin:/usr/local/bin'),
    );
    yield* fs
      .exists(join(folder, 'started'))
      .pipe(Effect.repeat({ until: (started) => started }));
    yield* TestClock.adjust('10 seconds');
    expect(yield* Fiber.join(reading)).toBe(
      '/usr/bin:/usr/local/bin:/opt/homebrew/bin',
    );
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
