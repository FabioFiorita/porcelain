import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import { Cause, Effect, Exit, Fiber, Schedule } from 'effect';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import { executeGitAction } from './actions-git.ts';
import { gitLimits } from '../../spec/fixtures/git-limits.ts';

let root: string;
let checkout: string;
const git = (...args: string[]) =>
  execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8' }).trim();
const head = () => git('rev-parse', 'HEAD');
const session = () => ({
  path: checkout,
  verify: () => Effect.void,
  confirm: () => Effect.void,
  conversionFilters: <A, E, R>(read: Effect.Effect<A, E, R>) => read,
});
const expected = () => {
  const tracking = spawnSync(
    'git',
    [
      '-C',
      checkout,
      'rev-parse',
      '--verify',
      '--quiet',
      'refs/remotes/origin/main',
    ],
    { encoding: 'utf8' },
  );
  return {
    headOid: head(),
    branch: 'main',
    inProgress: null,
    mergeHeadOid: null,
    upstreamOid: tracking.status === 0 ? tracking.stdout.trim() : null,
  };
};
function run<A, E>(work: Effect.Effect<A, E, NodeServices.NodeServices>) {
  return Effect.runPromise(
    work.pipe(Effect.provide(NodeServices.layer), Effect.timeout('20 seconds')),
  );
}
const action = (
  intent: Parameters<typeof executeGitAction>[3],
  progress?: (line: string) => void,
) =>
  executeGitAction(
    session(),
    gitLimits,
    'native-action',
    intent,
    expected(),
    progress,
  );

beforeEach(() => {
  root = mkdtempSync(join(temporaryRoot, 'porcelain-native-actions-'));
  checkout = join(root, 'checkout');
  execFileSync('git', ['init', '-q', '-b', 'main', checkout]);
  git('config', 'user.name', 'T');
  git('config', 'user.email', 't@e');
  writeFileSync(join(checkout, 'a.txt'), 'base\n');
  git('add', '.');
  git('commit', '-q', '-m', 'base');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('native Git actions', () => {
  it('pushes one branch, reports no change on replay and fetches into its tracking ref with progress', async () => {
    const remote = join(root, 'remote.git');
    execFileSync('git', ['clone', '-q', '--bare', checkout, remote]);
    git('remote', 'add', 'origin', remote);
    writeFileSync(join(checkout, 'a.txt'), 'published\n');
    git('commit', '-q', '-am', 'published');
    const sourceOid = head();
    const lines: string[] = [];
    const push = {
      action: 'push' as const,
      remoteName: 'origin',
      destinationRef: 'refs/heads/main',
      allowCreate: false,
    };
    expect(await run(action(push, (line) => lines.push(line)))).toEqual({
      state: 'succeeded',
      result: { sourceOid, destinationRef: 'refs/heads/main' },
      refreshRequired: true,
    });
    expect(
      execFileSync('git', ['--git-dir', remote, 'rev-parse', 'main'], {
        encoding: 'utf8',
      }).trim(),
    ).toBe(sourceOid);
    expect(lines.some((line) => line.includes('Writing objects'))).toBe(true);
    expect(await run(action(push))).toMatchObject({ state: 'no-change' });
    git('update-ref', '-d', 'refs/remotes/origin/main');
    expect(
      await run(
        action({
          action: 'fetch',
          remoteName: 'origin',
          sourceRef: 'refs/heads/main',
        }),
      ),
    ).toEqual({
      state: 'succeeded',
      result: { trackingOid: sourceOid },
      refreshRequired: true,
    });
    expect({
      tracking: git('rev-parse', 'refs/remotes/origin/main'),
      temporary: git('for-each-ref', 'refs/porcelain/fetch'),
      head: head(),
    }).toEqual({ tracking: sourceOid, temporary: '', head: sourceOid });
  });

  it('reports a remote branch advancing as a refusal to push', async () => {
    const remote = join(root, 'remote.git');
    const writer = join(root, 'writer');
    execFileSync('git', ['clone', '-q', '--bare', checkout, remote]);
    execFileSync('git', ['clone', '-q', remote, writer]);
    execFileSync('git', [
      '-C',
      writer,
      '-c',
      'user.name=T',
      '-c',
      'user.email=t@e',
      'commit',
      '-q',
      '--allow-empty',
      '-m',
      'Remote advanced',
    ]);
    execFileSync('git', ['-C', writer, 'push', '-q', 'origin', 'main']);
    git('remote', 'add', 'origin', remote);

    expect(
      await run(
        action({
          action: 'push',
          remoteName: 'origin',
          destinationRef: 'refs/heads/main',
          allowCreate: false,
        }),
      ),
    ).toEqual({
      state: 'rejected',
      reason: 'NON_FAST_FORWARD',
      message: 'This branch is behind its remote. Pull before pushing.',
      refreshRequired: true,
    });
  });

  it('runs a linked hook next to a folder of helpers, with sparse checkout turned off', async () => {
    const script = join(root, 'hook');
    writeFileSync(
      script,
      '#!/bin/sh\ntouch "$(git rev-parse --git-dir)/ran"\n',
    );
    chmodSync(script, 0o755);
    symlinkSync(script, join(checkout, '.git/hooks/pre-commit'));
    mkdirSync(join(checkout, '.git/hooks/lib'));
    git('config', 'core.sparseCheckout', 'false');
    writeFileSync(join(checkout, 'a.txt'), 'edited\n');
    expect(
      await run(
        action({ action: 'commit', paths: ['a.txt'], message: 'edited' }),
      ),
    ).toMatchObject({ state: 'succeeded' });
    expect(existsSync(join(checkout, '.git/ran'))).toBe(true);
  });

  it('knows a commit worked when its hook leaves a program running', async () => {
    const hook = join(checkout, '.git/hooks/post-commit');
    writeFileSync(hook, '#!/bin/sh\nsleep 30 >/dev/null 2>&1 &\n');
    chmodSync(hook, 0o755);
    writeFileSync(join(checkout, 'a.txt'), 'edited\n');
    expect(
      await run(
        action({ action: 'commit', paths: ['a.txt'], message: 'edited' }),
      ),
    ).toMatchObject({ state: 'succeeded' });
  });

  it('says a push failed, in the words of the hook that refused it', async () => {
    const remote = join(root, 'remote.git');
    execFileSync('git', ['clone', '-q', '--bare', checkout, remote]);
    const hook = join(remote, 'hooks/pre-receive');
    writeFileSync(
      hook,
      "#!/bin/sh\nprintf '\\033[31mThis branch is protected\\033[0m\\n'\nexit 1\n",
    );
    chmodSync(hook, 0o755);
    git('remote', 'add', 'origin', remote);
    writeFileSync(join(checkout, 'a.txt'), 'published\n');
    git('commit', '-q', '-am', 'published');
    const outcome = await run(
      action({
        action: 'push',
        remoteName: 'origin',
        destinationRef: 'refs/heads/main',
        allowCreate: false,
      }),
    );
    expect(outcome).toMatchObject({
      state: 'rejected',
      reason: 'GIT_REJECTED',
    });
    expect(outcome.message?.split('\n')[0]).toBe(
      'remote: This branch is protected',
    );
  });

  it('fetches a remote branch that was rewritten', async () => {
    const remote = join(root, 'remote.git');
    execFileSync('git', ['clone', '-q', '--bare', checkout, remote]);
    git('remote', 'add', 'origin', remote);
    git('fetch', '-q', 'origin');
    const local = head();
    git('commit', '-q', '--amend', '-m', 'rewritten');
    const rewritten = head();
    git('push', '-q', '--force', 'origin', 'main');
    git('update-ref', 'refs/remotes/origin/main', local);
    git('reset', '-q', '--hard', local);
    expect(
      await run(
        action({
          action: 'fetch',
          remoteName: 'origin',
          sourceRef: 'refs/heads/main',
        }),
      ),
    ).toMatchObject({
      state: 'succeeded',
      result: { trackingOid: rewritten },
    });
    expect(head()).toBe(local);
  });

  it('refuses an existing index lock before writing Git state', async () => {
    writeFileSync(join(checkout, '.git/index.lock'), 'locked');
    const before = head();
    expect(
      await run(
        Effect.flip(
          action({
            action: 'stash-create',
            message: 'saved',
            includeUntracked: false,
          }),
        ),
      ),
    ).toMatchObject({
      _tag: 'GitActionRejectedError',
      reason: 'CHECKOUT_BUSY',
    });
    expect(head()).toBe(before);
  });

  it.each(['pre-commit', 'post-commit'])(
    'interrupts a running %s hook, drains it and preserves the index for the resulting head',
    async (hook) => {
      const pidFile = join(root, 'hook.pid');
      const script = join(checkout, '.git/hooks', hook);
      writeFileSync(
        script,
        `#!/bin/sh\necho $$ > '${pidFile}'\nexec sleep 30\n`,
      );
      chmodSync(script, 0o755);
      writeFileSync(join(checkout, 'a.txt'), 'committed\n');
      const work = action({
        action: 'commit',
        paths: ['a.txt'],
        message: 'committed',
      });
      const { exit, pid } = await run(
        Effect.gen(function* () {
          const fiber = yield* Effect.forkChild(work);
          const pid = yield* Effect.try(() =>
            Number(readFileSync(pidFile, 'utf8').trim()),
          ).pipe(
            Effect.filterOrFail((value) => value > 0),
            Effect.retry(Schedule.spaced('10 millis')),
            Effect.timeout('5 seconds'),
          );
          yield* Fiber.interrupt(fiber);
          return { exit: yield* Fiber.await(fiber), pid };
        }),
      );
      expect(Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)).toBe(
        true,
      );
      expect(() => process.kill(pid, 0)).toThrow();
      expect({
        commits: git('rev-list', '--count', 'HEAD'),
        staged: git('diff', '--cached', '--name-only'),
        modified: git('diff', '--name-only'),
        lock: existsSync(join(checkout, '.git/index.lock')),
        temporary: readdirSync(join(checkout, '.git')).filter((name) =>
          name.startsWith('porcelain-index-'),
        ),
      }).toEqual({
        commits: hook === 'post-commit' ? '2' : '1',
        staged: '',
        modified: hook === 'post-commit' ? '' : 'a.txt',
        lock: false,
        temporary: [],
      });
    },
  );
});

it('switch changes the main checkout through the guarded action and reports a literal terminal outcome', async () => {
  git('switch', '-qc', 'feature');
  writeFileSync(join(checkout, 'a.txt'), 'feature content\n');
  git('commit', '-qam', 'Feature');
  const feature = head();
  git('switch', '-q', 'main');
  const original = head();
  expect(
    await run(action({ action: 'switch', targetRef: 'refs/heads/feature' })),
  ).toEqual({
    state: 'succeeded',
    refreshRequired: true,
    result: { branch: 'feature', headOid: feature },
  });
  expect(git('branch', '--show-current')).toBe('feature');
  expect(readFileSync(join(checkout, 'a.txt'), 'utf8')).toBe(
    'feature content\n',
  );
  expect(git('diff', '--cached', '--name-only')).toBe('');
  expect(git('rev-parse', 'main')).toBe(original);
  expect(
    await run(
      executeGitAction(
        session(),
        gitLimits,
        'switch-again',
        { action: 'switch', targetRef: 'refs/heads/feature' },
        { ...expected(), branch: 'feature' },
      ),
    ),
  ).toEqual({ state: 'no-change', refreshRequired: false });
});
it('switch preserves both checkouts when the target branch is already in use', async () => {
  git('branch', 'feature');
  const other = join(root, 'occupied');
  git('worktree', 'add', '-q', other, 'feature');
  const before = head();
  expect(
    await run(action({ action: 'switch', targetRef: 'refs/heads/feature' })),
  ).toMatchObject({ state: 'rejected', reason: 'GIT_REJECTED' });
  expect(git('branch', '--show-current')).toBe('main');
  expect(head()).toBe(before);
  expect(readFileSync(join(other, 'a.txt'), 'utf8')).toBe('base\n');
});
it.each(['tracked', 'staged', 'untracked'] as const)(
  'switch refuses %s local edits without discarding or moving them',
  async (kind) => {
    git('branch', 'feature');
    const path = kind === 'untracked' ? 'new.txt' : 'a.txt';
    writeFileSync(join(checkout, path), 'keep this edit\n');
    if (kind === 'staged') git('add', path);
    const before = git('status', '--porcelain');
    expect(
      await run(
        Effect.flip(
          action({ action: 'switch', targetRef: 'refs/heads/feature' }),
        ),
      ),
    ).toMatchObject({
      _tag: 'GitActionRejectedError',
      reason: 'CHECKOUT_BUSY',
    });
    expect(git('branch', '--show-current')).toBe('main');
    expect(git('status', '--porcelain')).toBe(before);
    expect(readFileSync(join(checkout, path), 'utf8')).toBe('keep this edit\n');
  },
);
it('switch rejects a changed source head instead of adopting a newer preparation', async () => {
  git('branch', 'feature');
  const looked = expected();
  git('commit', '--allow-empty', '-qm', 'Another operation');
  const latest = head();
  expect(
    await run(
      Effect.flip(
        executeGitAction(
          session(),
          gitLimits,
          'switch-old',
          { action: 'switch', targetRef: 'refs/heads/feature' },
          looked,
        ),
      ),
    ),
  ).toMatchObject({
    _tag: 'GitActionRejectedError',
    reason: 'CHANGED_SINCE_LOOKED',
  });
  expect(git('branch', '--show-current')).toBe('main');
  expect(head()).toBe(latest);
});
it.each(['refs/remotes/origin/feature', 'refs/heads/--discard-changes'])(
  'switch refuses the unsafe local target %s before changing files',
  async (targetRef) => {
    const before = head();
    expect(
      await run(Effect.flip(action({ action: 'switch', targetRef }))),
    ).toMatchObject({ _tag: 'GitActionRejectedError', reason: 'GIT_REJECTED' });
    expect(head()).toBe(before);
    expect(git('branch', '--show-current')).toBe('main');
  },
);
it('switch can attach a detached checkout to an available local branch', async () => {
  git('branch', 'feature');
  git('switch', '--detach', '-q');
  expect(
    await run(
      executeGitAction(
        session(),
        gitLimits,
        'switch-detached',
        { action: 'switch', targetRef: 'refs/heads/feature' },
        { ...expected(), branch: null },
      ),
    ),
  ).toMatchObject({ state: 'succeeded', result: { branch: 'feature' } });
  expect(git('branch', '--show-current')).toBe('feature');
});
