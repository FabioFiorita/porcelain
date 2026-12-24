import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import { Cause, Effect, Exit } from 'effect';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import { readBranchDetails, readCheckoutStatus } from './inspection-git.ts';
import { readHeadBranch } from './commands/read-head-branch.ts';
import { gitLimits } from '../../spec/fixtures/git-limits.ts';

let checkout: string;
const git = (...args: string[]) =>
  execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8' }).trim();
const write = (path: string, content: string | Buffer) =>
  writeFileSync(join(checkout, path), content);

function run<A, E>(work: Effect.Effect<A, E, NodeServices.NodeServices>) {
  return Effect.runPromise(work.pipe(Effect.provide(NodeServices.layer)));
}

const session = (): Effect.Effect<Parameters<typeof readCheckoutStatus>[0]> =>
  Effect.succeed({
    path: checkout,
    verify: () => Effect.void,
    confirm: () => Effect.void,
    conversionFilters: (read) => read,
  });

beforeEach(() => {
  checkout = realpathSync(
    mkdtempSync(join(temporaryRoot, 'porcelain-native-inspection-')),
  );
  execFileSync('git', ['init', '-q', '-b', 'main', checkout]);
  git('config', 'user.name', 'T');
  git('config', 'user.email', 't@e');
  write('a.txt', 'base\n');
  git('add', 'a.txt');
  git('commit', '-q', '-m', 'Base', '-m', 'Body');
});
afterEach(() => rmSync(checkout, { recursive: true, force: true }));

describe('native checkout inspection', () => {
  it('reads staged and unstaged versions separately, lists untracked paths and reports an in-progress merge', async () => {
    const head = git('rev-parse', 'HEAD');
    write('a.txt', 'staged\n');
    git('add', 'a.txt');
    write('a.txt', 'unstaged\n');
    write('new.txt', 'untracked\n');
    write('.git/MERGE_HEAD', `${head}\n`);
    const status = await run(
      Effect.flatMap(session(), (opened) =>
        readCheckoutStatus(opened, gitLimits),
      ),
    );
    expect(status).toMatchObject({
      headOid: head,
      branch: { name: 'main', upstream: null, ahead: 0, behind: 0 },
      inProgress: 'merge',
      mergeHeadOid: head,
    });
    expect(status.changes.map((change) => change.scope)).toEqual([
      'staged',
      'unstaged',
      'untracked',
    ]);
    expect(status.changes.at(-1)).toEqual({
      scope: 'untracked',
      path: 'new.txt',
    });
    expect(status.statusToken).toMatch(/^[0-9a-f]{64}$/u);
  });

  it('reads head commit details without inventing remote tracking information', async () => {
    const head = git('rev-parse', 'HEAD');
    const details = await run(
      Effect.flatMap(session(), (opened) =>
        readBranchDetails(opened, 'main', head, gitLimits),
      ),
    );
    expect(details).toEqual({
      remoteName: null,
      sourceRef: null,
      upstreamOid: null,
      pushTarget: {
        remoteName: 'origin',
        destinationRef: 'refs/heads/main',
        ahead: null,
      },
      stashes: [],
      discarded: [],
      headCommit: { subject: 'Base', body: 'Body' },
    });
  });

  it.each<{ asked: string; settings: [string, string][] }>([
    { asked: 'the same name', settings: [['push.default', 'current']] },
    { asked: 'the upstream', settings: [['push.default', 'upstream']] },
    {
      asked: 'the upstream as before',
      settings: [['push.default', 'tracking']],
    },
    { asked: 'one remote for all', settings: [['remote.pushDefault', 'fork']] },
    {
      asked: 'its own remote',
      settings: [['branch.topic.pushRemote', 'fork']],
    },
    {
      asked: 'a renamed copy',
      settings: [
        ['remote.origin.push', 'refs/heads/topic:refs/heads/me/topic'],
      ],
    },
    { asked: 'the current head', settings: [['remote.origin.push', 'HEAD']] },
    {
      asked: 'a review',
      settings: [['remote.origin.push', 'HEAD:refs/for/main']],
    },
    {
      asked: 'a renamed copy, in short',
      settings: [['remote.origin.push', 'topic:refs/heads/me/topic']],
    },
    {
      asked: 'another head, in short',
      settings: [['remote.origin.push', '@:next']],
    },
    {
      asked: 'a short name for a full one',
      settings: [['remote.origin.push', 'refs/heads/topic:next']],
    },
    {
      asked: 'a refspec over the upstream',
      settings: [
        ['remote.origin.push', '+HEAD:next'],
        ['push.default', 'upstream'],
      ],
    },
  ])(
    'names the place Git itself pushes to when the settings ask for $asked',
    async ({ settings }) => {
      for (const remote of ['origin', 'fork']) {
        git('init', '-q', '--bare', '-b', 'main', `.git/${remote}.git`);
        git('remote', 'add', remote, join(checkout, `.git/${remote}.git`));
        git('push', '-q', remote, 'main', 'main:refs/heads/next');
      }
      git('switch', '-qc', 'topic', 'origin/main');
      git('commit', '-q', '--allow-empty', '-m', 'Topic');
      for (const [key, value] of settings) git('config', key, value);
      const details = await run(
        Effect.flatMap(session(), (opened) =>
          readBranchDetails(
            opened,
            'topic',
            git('rev-parse', 'HEAD'),
            gitLimits,
          ),
        ),
      );
      const [to = '', line = ''] = git(
        'push',
        '--dry-run',
        '--porcelain',
      ).split('\n');
      expect(details.pushTarget).toMatchObject({
        remoteName: /(\w+)\.git$/u.exec(to)?.[1],
        destinationRef: line.split('\t')[1]?.split(':')[1],
      });
    },
  );

  it('counts commits against the copy of the branch, not against branches grouped under its name', async () => {
    git('switch', '-qc', 'topic');
    git('config', 'branch.topic.remote', 'origin');
    git('config', 'branch.topic.merge', 'refs/heads/main');
    git('config', 'remote.origin.fetch', '+refs/heads/*:refs/remotes/origin/*');
    git('update-ref', 'refs/remotes/origin/main', 'main');
    git('commit', '-q', '--allow-empty', '-m', 'Topic');
    for (const child of ['a', 'b'])
      git('update-ref', `refs/remotes/origin/topic/${child}`, 'HEAD');
    const ahead = async () =>
      (
        await run(
          Effect.flatMap(session(), (opened) =>
            readBranchDetails(opened, 'topic', null, gitLimits),
          ),
        )
      ).pushTarget?.ahead;
    expect(await ahead()).toBeNull();
    for (const child of ['a', 'b'])
      git('update-ref', '-d', `refs/remotes/origin/topic/${child}`);
    git('update-ref', 'refs/remotes/origin/topic', 'main');
    expect(await ahead()).toBe(1);
  });

  it('takes the only remote whatever its name, and never swaps a pull request for a branch of its own', async () => {
    const target = async () =>
      (
        await run(
          Effect.flatMap(session(), (opened) =>
            readBranchDetails(opened, 'main', null, gitLimits),
          ),
        )
      ).pushTarget;
    git('remote', 'add', 'github', checkout);
    expect(await target()).toMatchObject({
      remoteName: 'github',
      destinationRef: 'refs/heads/main',
    });
    git('config', 'branch.main.remote', 'github');
    git('config', 'branch.main.pushRemote', 'github');
    git('config', 'branch.main.merge', 'refs/pull/12/head');
    expect(await target()).toMatchObject({
      remoteName: 'github',
      destinationRef: 'refs/pull/12/head',
    });
  });

  it('keeps the address of a remote without a name out of the status', async () => {
    git('config', 'branch.main.pushRemote', 'https://token@example.com/a.git');
    const details = await run(
      Effect.flatMap(session(), (opened) =>
        readBranchDetails(opened, 'main', null, gitLimits),
      ),
    );
    expect(details.pushTarget?.remoteName).toBe('another remote');
  });

  it.each([
    { state: 'a branch', expected: 'main', arrange: () => undefined },
    {
      state: 'a branch that shares its name with a tag',
      expected: 'topic',
      arrange: () => {
        git('tag', 'topic');
        git('switch', '-qc', 'topic');
      },
    },
    {
      state: 'a detached head',
      expected: undefined,
      arrange: () => git('switch', '-q', '--detach'),
    },
    {
      state: 'an unborn branch',
      expected: 'fresh',
      arrange: () => git('switch', '-q', '--orphan', 'fresh'),
    },
  ])(
    'names the same branch as status on $state',
    async ({ expected, arrange }) => {
      arrange();
      const [branch, status] = await run(
        Effect.flatMap(session(), (opened) =>
          Effect.all([
            readHeadBranch(opened, gitLimits),
            readCheckoutStatus(opened, gitLimits),
          ]),
        ),
      );
      expect(branch).toBe(expected);
      expect(branch).toBe(status.branch?.name ?? undefined);
    },
  );

  it('honors interruption during checkout verification before returning a status', async () => {
    const exit = await run(
      Effect.exit(
        Effect.gen(function* () {
          const opened = yield* session();
          return yield* readCheckoutStatus(
            { ...opened, verify: () => Effect.interrupt },
            gitLimits,
          );
        }),
      ),
    );
    expect(Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)).toBe(
      true,
    );
  });

  it.each([
    {
      kind: 'byte',
      limits: {
        ...gitLimits,
        inspection: { ...gitLimits.inspection, statusBytes: 1 },
      },
    },
  ])(
    'fails in the typed channel when status exceeds its $kind limit',
    async ({ limits }) => {
      write('new.txt', 'new\n');
      const failure = await run(
        Effect.flip(
          Effect.flatMap(session(), (opened) =>
            readCheckoutStatus(opened, limits),
          ),
        ),
      );
      expect(failure).toMatchObject({ name: 'InspectionLimitError' });
    },
  );

  it('lists whole files up to the change limit and counts the files left out', async () => {
    write('a.txt', 'staged\n');
    git('add', 'a.txt');
    write('a.txt', 'unstaged\n');
    for (const name of ['b', 'c', 'd', 'e', 'f']) write(`${name}.txt`, 'new\n');
    const status = await run(
      Effect.flatMap(session(), (opened) =>
        readCheckoutStatus(opened, {
          ...gitLimits,
          inspection: { ...gitLimits.inspection, maxChanges: 3 },
        }),
      ),
    );
    expect(status.changes).toMatchObject([
      { scope: 'staged', newPath: 'a.txt' },
      { scope: 'unstaged', newPath: 'a.txt' },
      { scope: 'untracked', path: 'b.txt' },
    ]);
    expect(status.omittedChanges).toBe(4);
  });

  it('refuses a filename whose bytes are not UTF-8 in the typed channel', async () => {
    execFileSync(
      'git',
      ['-C', checkout, 'update-index', '-z', '--index-info'],
      {
        input: Buffer.concat([
          Buffer.from(`100644 ${git('rev-parse', 'HEAD:a.txt')}\t`),
          Buffer.from([0xff, 0]),
        ]),
      },
    );
    const failure = await run(
      Effect.flip(
        Effect.flatMap(session(), (opened) =>
          readCheckoutStatus(opened, gitLimits),
        ),
      ),
    );
    expect(failure).toMatchObject({ name: 'UnsupportedPathEncodingError' });
  });
});
