import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import { pullBranch } from './pull-branch.ts';
import { gitLimits } from '../../../spec/fixtures/git-limits.ts';

type Command = Parameters<typeof pullBranch>[1];
type Strategy = Command['intent']['strategy'];

let base: string;
let origin: string;
let upstream: string;
let clone: string;

const git = (dir: string, ...args: string[]) =>
  execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();

const repository = (dir: string) => {
  git(dir, 'config', 'user.name', 'T');
  git(dir, 'config', 'user.email', 't@e');
};

const commit = (dir: string, file: string, content: string) => {
  writeFileSync(join(dir, file), content);
  git(dir, 'add', file);
  git(dir, 'commit', '-q', '-m', `write ${file}`);
  return git(dir, 'rev-parse', 'HEAD');
};

const publish = (file: string, content: string) => {
  const oid = commit(upstream, file, content);
  git(upstream, 'push', '-q', 'origin', 'HEAD:refs/heads/main');
  return oid;
};

const runner: Parameters<typeof pullBranch>[0] = {
  limits: gitLimits,
  execute: (args, input) =>
    Effect.sync(() => {
      const result = spawnSync('git', ['-C', clone, ...args], {
        ...(input === undefined ? {} : { input }),
        env: { ...process.env, GIT_EDITOR: ':', GIT_TERMINAL_PROMPT: '0' },
      });
      return {
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.status,
        started: true,
        interrupted: false,
        descendantsStopped: true,
      };
    }),
};

const remote = () => ({
  name: 'origin',
  url: origin,
  trackingRef: 'refs/remotes/origin/main',
  display: origin,
});

const preparation = (
  strategy?: Strategy,
  sourceRef = 'refs/heads/main',
): Command => ({
  id: 'pull-1',
  intent: {
    action: 'pull',
    remoteName: 'origin',
    sourceRef,
    strategy,
  },
  preview: {
    headOid: git(clone, 'rev-parse', 'HEAD'),
    branch: git(clone, 'symbolic-ref', 'HEAD'),
    staged: false,
    trackedChanges: false,
    untrackedCount: 0,
    inProgress: null,
    mergeHeadOid: null,
    destination: origin,
    trackingOid: git(clone, 'rev-parse', 'refs/remotes/origin/main'),
  },
});

const pull = (command: Command) => run(pullBranch(runner, command, remote()));

const head = () => git(clone, 'rev-parse', 'HEAD');

beforeEach(() => {
  base = mkdtempSync(join(temporaryRoot, 'porcelain-pull-'));
  origin = join(base, 'origin.git');
  upstream = join(base, 'upstream');
  clone = join(base, 'clone');
  execFileSync('git', ['init', '-q', '-b', 'main', upstream]);
  repository(upstream);
  commit(upstream, 'a.txt', 'one\n');
  execFileSync('git', ['clone', '-q', '--bare', upstream, origin]);
  git(upstream, 'remote', 'add', 'origin', origin);
  execFileSync('git', ['clone', '-q', origin, clone]);
  repository(clone);
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

describe('pullBranch', () => {
  it('fast-forwards the branch to the fetched commit and removes its temporary ref', async () => {
    const command = preparation();
    const published = publish('b.txt', 'bee\n');
    expect({
      outcome: await pull(command),
      head: head(),
      tracking: git(clone, 'rev-parse', 'refs/remotes/origin/main'),
      temporary: git(clone, 'for-each-ref', 'refs/porcelain'),
    }).toEqual({
      outcome: {
        state: 'succeeded',
        result: { headOid: published, trackingOid: published },
        refreshRequired: true,
      },
      head: published,
      tracking: published,
      temporary: '',
    });
  });

  it('reports no change when the branch already matches the remote', async () => {
    const before = head();
    expect(await pull(preparation())).toEqual({
      state: 'no-change',
      result: { headOid: before },
      refreshRequired: true,
    });
  });

  it.each<{ label: string; strategy: Strategy }>([
    { label: 'left to its default', strategy: undefined },
    { label: 'fast-forward only', strategy: 'ff-only' },
  ])(
    'refuses diverged histories when the strategy is $label and keeps the local commit',
    async ({ strategy }) => {
      const local = commit(clone, 'c.txt', 'sea\n');
      const command = preparation(strategy);
      publish('b.txt', 'bee\n');
      expect({ outcome: await pull(command), head: head() }).toEqual({
        outcome: {
          state: 'rejected',
          reason: 'NON_FAST_FORWARD',
          refreshRequired: true,
        },
        head: local,
      });
    },
  );

  it('merges diverged histories with the merge strategy', async () => {
    const local = commit(clone, 'c.txt', 'sea\n');
    const command = preparation('merge');
    const published = publish('b.txt', 'bee\n');
    const outcome = await pull(command);
    expect({
      outcome,
      parents: git(clone, 'rev-list', '--parents', '-n', '1', 'HEAD'),
    }).toEqual({
      outcome: {
        state: 'succeeded',
        result: { headOid: head(), trackingOid: published },
        refreshRequired: true,
      },
      parents: `${head()} ${local} ${published}`,
    });
  });

  it('replays local commits onto the fetched commit with the rebase strategy', async () => {
    commit(clone, 'c.txt', 'sea\n');
    const command = preparation('rebase');
    const published = publish('b.txt', 'bee\n');
    const outcome = await pull(command);
    expect({
      outcome,
      parents: git(clone, 'rev-list', '--parents', '-n', '1', 'HEAD'),
      subject: git(clone, 'log', '-1', '--format=%s'),
    }).toEqual({
      outcome: {
        state: 'succeeded',
        result: { headOid: head(), trackingOid: published },
        refreshRequired: true,
      },
      parents: `${head()} ${published}`,
      subject: 'write c.txt',
    });
  });

  it.each<{ label: string; strategy: Strategy }>([
    { label: 'left to its default', strategy: undefined },
    { label: 'merge', strategy: 'merge' },
  ])(
    'reports no change when the strategy is $label and the branch is already ahead of the remote',
    async ({ strategy }) => {
      const local = commit(clone, 'c.txt', 'sea\n');
      const tracking = git(clone, 'rev-parse', 'refs/remotes/origin/main');
      expect({
        outcome: await pull(preparation(strategy)),
        head: head(),
      }).toEqual({
        outcome: {
          state: 'no-change',
          result: { headOid: local, trackingOid: tracking },
          refreshRequired: true,
        },
        head: local,
      });
    },
  );

  it.each<{ strategy: Strategy; marker: string }>([
    { strategy: 'merge', marker: 'MERGE_HEAD' },
    { strategy: 'rebase', marker: 'rebase-merge' },
  ])(
    'reports a conflict with the $strategy strategy and leaves it for the user to resolve',
    async ({ strategy, marker }) => {
      commit(clone, 'a.txt', 'local\n');
      const command = preparation(strategy);
      const published = publish('a.txt', 'remote\n');
      expect({
        outcome: await pull(command),
        inProgress: existsSync(
          git(
            clone,
            'rev-parse',
            '--path-format=absolute',
            '--git-path',
            marker,
          ),
        ),
      }).toEqual({
        outcome: {
          state: 'conflicted',
          result: { trackingOid: published },
          refreshRequired: true,
        },
        inProgress: true,
      });
    },
  );

  it.each([
    {
      change: 'a commit made after the preview',
      alter: () => commit(clone, 'c.txt', 'sea\n'),
    },
    {
      change: 'a branch switched after the preview',
      alter: () => git(clone, 'switch', '-q', '-c', 'other'),
    },
  ])('refuses to integrate over $change', async ({ alter }) => {
    const command = preparation();
    publish('b.txt', 'bee\n');
    alter();
    const before = head();
    expect({ outcome: await pull(command), head: head() }).toEqual({
      outcome: {
        state: 'rejected',
        reason: 'STALE_PREPARATION',
        refreshRequired: true,
      },
      head: before,
    });
  });

  it.each<{ strategy: Strategy; diverged: boolean }>([
    { strategy: 'ff-only', diverged: false },
    { strategy: 'merge', diverged: false },
    { strategy: 'merge', diverged: true },
  ])(
    'pulls around unrelated local work with $strategy (diverged: $diverged)',
    async ({ strategy, diverged }) => {
      commit(clone, 'mine.txt', 'committed\n');
      git(clone, 'push', '-q', 'origin', 'main');
      git(upstream, 'pull', '-q', 'origin', 'main');
      if (diverged) commit(clone, 'c.txt', 'sea\n');
      const command = preparation(strategy);
      publish('b.txt', 'bee\n');
      writeFileSync(join(clone, 'mine.txt'), 'edited\n');
      writeFileSync(join(clone, 'new.txt'), 'new\n');
      expect((await pull(command)).state).toBe('succeeded');
      expect(git(clone, 'status', '--porcelain')).toBe(
        'M mine.txt\n?? new.txt',
      );
      expect(readFileSync(join(clone, 'mine.txt'), 'utf8')).toBe('edited\n');
      expect(readFileSync(join(clone, 'new.txt'), 'utf8')).toBe('new\n');
    },
  );

  it.each<{ work: string; diverged: boolean; make: () => void }>(
    [false, true].flatMap((diverged) => [
      {
        work: 'an edit to a pulled file',
        diverged,
        make: () => writeFileSync(join(clone, 'a.txt'), 'mine\n'),
      },
      {
        work: 'a staged edit to a pulled file',
        diverged,
        make: () => {
          writeFileSync(join(clone, 'a.txt'), 'mine\n');
          git(clone, 'add', 'a.txt');
        },
      },
      {
        work: 'a new file the pull also brings',
        diverged,
        make: () => writeFileSync(join(clone, 'b.txt'), 'mine\n'),
      },
      {
        work: 'an ignored file the pull also brings',
        diverged,
        make: () => {
          writeFileSync(join(clone, '.git/info/exclude'), 'b.txt\n');
          writeFileSync(join(clone, 'b.txt'), 'mine\n');
        },
      },
    ]),
  )(
    'refuses to pull over $work (diverged: $diverged) and leaves every file as it was',
    async ({ diverged, make }) => {
      if (diverged) commit(clone, 'c.txt', 'sea\n');
      const command = preparation('merge');
      commit(upstream, 'a.txt', 'theirs\n');
      publish('b.txt', 'bee\n');
      make();
      const seen = () => ({
        head: head(),
        index: git(clone, 'ls-files', '--stage'),
        status: git(clone, 'status', '--porcelain', '--ignored'),
        a: readFileSync(join(clone, 'a.txt'), 'utf8'),
        b:
          existsSync(join(clone, 'b.txt')) &&
          readFileSync(join(clone, 'b.txt'), 'utf8'),
        merging: existsSync(join(clone, '.git/MERGE_HEAD')),
      });
      const before = seen();
      const outcome = await pull(command);
      expect(outcome).toMatchObject({
        state: 'rejected',
        reason: 'GIT_REJECTED',
      });
      expect(outcome.message).toMatch(/[ab]\.txt/);
      expect(seen()).toEqual(before);
    },
  );

  it('refuses to rebase over local work that appeared after the preview', async () => {
    const command = preparation('rebase');
    publish('b.txt', 'bee\n');
    writeFileSync(join(clone, 'new.txt'), 'new\n');
    expect(await pull(command)).toMatchObject({ reason: 'STALE_PREPARATION' });
  });

  it('keeps the local branch when the remote was rewritten and only a fast-forward is allowed, and records where the remote is', async () => {
    const command = preparation();
    const tracking = command.preview.trackingOid;
    git(upstream, 'commit', '-q', '--amend', '-m', 'rewritten');
    git(upstream, 'push', '-q', '--force', 'origin', 'HEAD:refs/heads/main');
    const rewritten = git(upstream, 'rev-parse', 'HEAD');
    expect({
      outcome: await pull(command),
      tracking: git(clone, 'rev-parse', 'refs/remotes/origin/main'),
      head: head(),
    }).toEqual({
      outcome: {
        state: 'rejected',
        reason: 'NON_FAST_FORWARD',
        refreshRequired: true,
      },
      tracking: rewritten,
      head: tracking,
    });
  });

  it("reports Git's refusal when the remote branch cannot be fetched and keeps the branch", async () => {
    const before = head();
    const tracking = git(clone, 'rev-parse', 'refs/remotes/origin/main');
    expect({
      outcome: await pull(preparation(undefined, 'refs/heads/missing')),
      head: head(),
      tracking: git(clone, 'rev-parse', 'refs/remotes/origin/main'),
    }).toMatchObject({
      outcome: { state: 'rejected', reason: 'GIT_REJECTED' },
      head: before,
      tracking,
    });
  });
});

function run<A, E>(operation: Effect.Effect<A, E, NodeServices.NodeServices>) {
  return Effect.runPromise(
    operation.pipe(
      Effect.provide(NodeServices.layer),
      Effect.timeout('20 seconds'),
    ),
  );
}
