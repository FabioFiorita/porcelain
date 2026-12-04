import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import { Context, Duration, Effect, Exit, Layer, Scope } from 'effect';
import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vite-plus/test';
import { nodeWatchHost } from '../../config/watch-host-settings.ts';
import {
  type FileWatch,
  WorktreeWatcher,
} from '../../ports/worktree-watcher.ts';
import { parcelWorktreeWatcherLayer } from './parcel-worktree-watcher.ts';
import { gitLimits } from '../../../spec/fixtures/git-limits.ts';

const settled = { timeout: 5000 };
let root: string;
const git = (...args: string[]) =>
  execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' });
const write = (name: string, content: string) => {
  mkdirSync(dirname(join(root, name)), { recursive: true });
  writeFileSync(join(root, name), content);
};

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(temporaryRoot, 'pc-file-watch-')));
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.invalid');
  write('readme.md', 'Tracked\n');
  git('add', '--all');
  git('commit', '-qm', 'Prepare baseline');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

async function watching(
  work: (watch: FileWatch, seen: string[]) => Promise<void>,
) {
  const scope = Effect.runSync(Scope.make());
  const seen: string[] = [];
  try {
    const context = await Effect.runPromise(
      Layer.build(
        parcelWorktreeWatcherLayer({
          worktrees: { known: () => Effect.die('Not looked up') },
          projects: () => [],
          gitDirectory: '.git',
          isTemporaryWrite: () => false,
          limits: gitLimits,
          host: {
            ...nodeWatchHost(),
            heartbeat: Duration.seconds(5),
            answer: Duration.seconds(30),
          },
        }).pipe(Layer.provide(NodeServices.layer)),
      ).pipe(Effect.provideService(Scope.Scope, scope)),
    );
    const watch = await Effect.runPromise(
      Context.get(context, WorktreeWatcher)
        .watchFiles({
          worktree: {
            projectId: 'project',
            worktreeId: 'worktree',
            root,
            available: true,
            administrativeDirectory: '',
          },
          changed: (paths) => seen.push(...paths),
        })
        .pipe(Effect.provideService(Scope.Scope, scope)),
    );
    await work(watch, seen);
  } finally {
    await Effect.runPromise(Scope.close(scope, Exit.void));
  }
}

async function expectOnlyParentChanges(seen: string[]) {
  write('.claude/worktrees/agent/inside.md', 'Nested\n');
  write('outside.md', 'Parent\n');
  await expect.poll(() => seen, settled).toContain('outside.md');
  expect(seen.filter((path) => path.startsWith('.claude/'))).toEqual([]);
}

it('leaves out a checkout nested inside the watched one', async () => {
  git('worktree', 'add', '-q', '.claude/worktrees/agent');
  await watching(async (_watch, seen) => {
    await expectOnlyParentChanges(seen);
  });
});

it('leaves out a checkout added inside the watched one once its ignore rules are refreshed', async () => {
  await watching(async (watch, seen) => {
    git('worktree', 'add', '-q', '.claude/worktrees/agent');
    expect(await Effect.runPromise(watch.refreshIgnoreRules())).toBe('changed');
    seen.length = 0;
    await expectOnlyParentChanges(seen);
  });
});
