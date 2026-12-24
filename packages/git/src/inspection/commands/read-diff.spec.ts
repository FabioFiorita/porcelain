import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { Effect } from 'effect';
import { NodeServices } from '@effect/platform-node';
import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import {
  readCommitDiffsEffect,
  readDiff,
  readDiffs,
  readRangeDiffsEffect,
} from './read-diff.ts';
import { gitLimits } from '../../../spec/fixtures/git-limits.ts';

type Change = Parameters<typeof readDiff>[1];

let checkout: string;

const git = (...args: string[]) =>
  execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8' }).trim();

const write = (path: string, content: string | Buffer) =>
  writeFileSync(join(checkout, path), content);

const objectId = (revision: string) => git('rev-parse', revision);

const linkId = (target: string) =>
  execFileSync('git', ['-C', checkout, 'hash-object', '--stdin'], {
    encoding: 'utf8',
    input: target,
  }).trim();

const session = (): Parameters<typeof readDiff>[0] => ({
  path: checkout,
  verify: () => Effect.void,
  confirm: () => Effect.void,
  conversionFilters: (read) => read,
});

const change = (
  scope: Change['scope'],
  path: string,
  overrides: Partial<Change> = {},
): Change => ({
  scope,
  kind: 'modified',
  oldPath: path,
  newPath: path,
  oldMode: '100644',
  newMode: '100644',
  oldOid: null,
  newOid: null,
  supported: true,
  ...overrides,
});

const commit = (message: string) => {
  git('add', '--all');
  git('commit', '-q', '-m', message);
  return git('rev-parse', 'HEAD');
};

const modifiedPatch = (path: string, from: string, to: string) =>
  `diff --git a/${path} b/${path}\nindex ${from}..${to} 100644\n--- a/${path}\n+++ b/${path}\n`;

beforeEach(() => {
  checkout = mkdtempSync(join(temporaryRoot, 'porcelain-read-diff-'));
  execFileSync('git', ['init', '-q', '-b', 'main', checkout]);
  git('config', 'user.name', 'T');
  git('config', 'user.email', 't@e');
  write('a.txt', 'one\ntwo\nthree\n');
  commit('base');
});

afterEach(() => {
  rmSync(checkout, { recursive: true, force: true });
});

describe('readDiff', () => {
  it('reads the unstaged patch of a modified file', async () => {
    write('a.txt', 'one\nTWO\nthree\n');
    expect(
      await run(readDiff(session(), change('unstaged', 'a.txt'), gitLimits)),
    ).toEqual({
      kind: 'text',
      patch: `${modifiedPatch('a.txt', objectId('HEAD:a.txt'), git('hash-object', 'a.txt'))}@@ -1,3 +1,3 @@\n one\n-two\n+TWO\n three\n`,
    });
  });

  it('reads the staged patch from the index rather than the working tree', async () => {
    write('a.txt', 'one\nTWO\nthree\n');
    git('add', 'a.txt');
    write('a.txt', 'one\nTHREE\nthree\n');
    expect(
      await run(readDiff(session(), change('staged', 'a.txt'), gitLimits)),
    ).toEqual({
      kind: 'text',
      patch: `${modifiedPatch('a.txt', objectId('HEAD:a.txt'), objectId(':a.txt'))}@@ -1,3 +1,3 @@\n one\n-two\n+TWO\n three\n`,
    });
  });

  it("ignores the repository's own prefix, colour, context, external diff and textconv settings", async () => {
    git('config', 'diff.noprefix', 'true');
    git('config', 'color.diff', 'always');
    git('config', 'diff.context', '0');
    git('config', 'diff.external', 'false');
    git('config', 'diff.shout.textconv', 'tr a-z A-Z');
    writeFileSync(
      join(checkout, '.git', 'info', 'attributes'),
      '*.txt diff=shout\n',
    );
    write('a.txt', 'one\nTWO\nthree\n');
    expect(
      await run(readDiff(session(), change('unstaged', 'a.txt'), gitLimits)),
    ).toEqual({
      kind: 'text',
      patch: `${modifiedPatch('a.txt', objectId('HEAD:a.txt'), git('hash-object', 'a.txt'))}@@ -1,3 +1,3 @@\n one\n-two\n+TWO\n three\n`,
    });
  });

  it('reads a file replaced by a link as one change, with both sides whole', async () => {
    rmSync(join(checkout, 'a.txt'));
    symlinkSync('gone/target', join(checkout, 'a.txt'));
    const read = await run(
      readDiff(
        session(),
        change('unstaged', 'a.txt', {
          kind: 'type-changed',
          newMode: '120000',
        }),
        gitLimits,
      ),
    );
    expect(read).toEqual({
      kind: 'text',
      patch: `diff --git a/a.txt b/a.txt\nold mode 100644\nnew mode 120000\nindex ${objectId('HEAD:a.txt')}..${linkId('gone/target')}\n--- a/a.txt\n+++ b/a.txt\n@@ -1,3 +1 @@\n-one\n-two\n-three\n+gone/target\n\\ No newline at end of file\n`,
    });
  });

  it('names the two versions of a binary file instead of a patch', async () => {
    write('a.txt', Buffer.from([0, 1, 2, 0]));
    expect(
      await run(readDiff(session(), change('unstaged', 'a.txt'), gitLimits)),
    ).toEqual({
      kind: 'binary',
      oldObjectId: objectId('HEAD:a.txt'),
      newObjectId: git('hash-object', 'a.txt'),
    });
  });

  it('reports a mode change as metadata with the patch Git prints for it', async () => {
    chmodSync(join(checkout, 'a.txt'), 0o755);
    expect(
      await run(
        readDiff(
          session(),
          change('unstaged', 'a.txt', { newMode: '100755' }),
          gitLimits,
        ),
      ),
    ).toEqual({
      kind: 'metadata-only',
      patch: 'diff --git a/a.txt b/a.txt\nold mode 100644\nnew mode 100755\n',
    });
  });

  it('finds a staged rename under both of its paths', async () => {
    git('mv', 'a.txt', 'b.txt');
    expect(
      await run(
        readDiff(
          session(),
          change('staged', 'b.txt', { kind: 'renamed', oldPath: 'a.txt' }),
          gitLimits,
        ),
      ),
    ).toEqual({
      kind: 'metadata-only',
      patch:
        'diff --git a/a.txt b/b.txt\nsimilarity index 100%\nrename from a.txt\nrename to b.txt\n',
    });
  });

  it('returns an empty metadata patch when the file no longer differs', async () => {
    expect(
      await run(readDiff(session(), change('unstaged', 'a.txt'), gitLimits)),
    ).toEqual({
      kind: 'metadata-only',
      patch: '',
    });
  });

  it('omits a submodule change it cannot inspect', async () => {
    expect(
      await run(
        readDiff(
          session(),
          change('unstaged', 'vendor', {
            oldMode: '160000',
            newMode: '160000',
            supported: false,
          }),
          gitLimits,
        ),
      ),
    ).toEqual({ kind: 'omitted', reason: 'unsupported-submodule' });
  });

  it('omits the diff when the output passes the batch size limit', async () => {
    write(
      'large.txt',
      'x'
        .repeat(1023)
        .concat('\n')
        .repeat(33 * 1024),
    );
    git('add', 'large.txt');
    expect(
      await run(
        readDiff(
          session(),
          change('staged', 'large.txt', { kind: 'added', oldPath: null }),
          gitLimits,
        ),
      ),
    ).toEqual({ kind: 'omitted', reason: 'size-limit' });
  });

  it('refuses an unstaged diff when a tracked path uses a conversion filter', async () => {
    write('.gitattributes', 'a.txt filter=secret\n');
    commit('filter');
    write('a.txt', 'one\nTWO\nthree\n');
    await expect(
      run(readDiff(session(), change('unstaged', 'a.txt'), gitLimits)),
    ).rejects.toMatchObject({ name: 'UnsupportedGitFiltersError' });
  });

  it('reads a staged diff even when a tracked path uses a conversion filter', async () => {
    write('.gitattributes', 'a.txt filter=secret\n');
    commit('filter');
    write('a.txt', 'one\nTWO\nthree\n');
    git('add', 'a.txt');
    expect(
      await run(readDiff(session(), change('staged', 'a.txt'), gitLimits)),
    ).toMatchObject({
      kind: 'text',
    });
  });
});

describe('readDiffs', () => {
  it('returns each change in the order asked, keeping the staged and unstaged patches of one file apart', async () => {
    write('a.txt', 'one\nTWO\nthree\n');
    git('add', 'a.txt');
    write('a.txt', 'one\nTHREE\nthree\n');
    const staged = objectId(':a.txt');
    const worktree = git('hash-object', 'a.txt');
    expect(
      await run(
        readDiffs(
          session(),
          [change('unstaged', 'a.txt'), change('staged', 'a.txt')],
          gitLimits,
        ),
      ),
    ).toEqual([
      {
        kind: 'text',
        patch: `${modifiedPatch('a.txt', staged, worktree)}@@ -1,3 +1,3 @@\n one\n-TWO\n+THREE\n three\n`,
      },
      {
        kind: 'text',
        patch: `${modifiedPatch('a.txt', objectId('HEAD:a.txt'), staged)}@@ -1,3 +1,3 @@\n one\n-two\n+TWO\n three\n`,
      },
    ]);
  });
});

describe('a batch past the size limit', () => {
  const limits = {
    ...gitLimits,
    inspection: {
      ...gitLimits.inspection,
      diffBatchBytes: 4096,
      patchBytes: 1024,
    },
  };
  const omitted = { kind: 'omitted', reason: 'size-limit' };

  it('omits only the file that is too large and still reads the others, renames included', async () => {
    write('old.txt', 'kept\n'.repeat(20));
    const base = commit('files');
    for (const name of ['b', 'c', 'd']) write(`${name}.txt`, `${name}\n`);
    write('huge.txt', 'x'.repeat(63).concat('\n').repeat(200));
    git('mv', 'old.txt', 'new.txt');
    write('new.txt', 'kept\n'.repeat(20).concat('added\n'));
    const tip = commit('many');
    const sections = await run(
      readRangeDiffsEffect(
        checkout,
        base,
        tip,
        ['b.txt', 'huge.txt', 'c.txt', 'd.txt', ['old.txt', 'new.txt']],
        limits,
      ),
    );
    expect(
      Object.fromEntries(
        [...sections].map(([key, section]) => [key, section.kind]),
      ),
    ).toEqual({
      'b.txt': 'text',
      'huge.txt': 'omitted',
      'c.txt': 'text',
      'd.txt': 'text',
      'old.txt\0new.txt': 'text',
    });
  });

  it('keeps the whole answer within the limit when many files add up past it', async () => {
    const names = Array.from({ length: 12 }, (_, index) => `f${index}.txt`);
    for (const name of names)
      write(name, 'y'.repeat(49).concat('\n').repeat(12));
    git('add', '--all');
    const read = await run(
      readDiffs(
        session(),
        names.map((name) =>
          change('staged', name, { kind: 'added', oldPath: null }),
        ),
        limits,
      ),
    );
    const patches = read.flatMap((diff) =>
      'patch' in diff ? [diff.patch.length] : [],
    );
    expect(patches.length).toBeGreaterThan(1);
    expect(patches.length).toBeLessThan(names.length);
    expect(patches.reduce((sum, size) => sum + size, 0)).toBeLessThanOrEqual(
      limits.inspection.diffBatchBytes,
    );
    expect(read.at(-1)).toEqual(omitted);
  });
});

describe('readCommitDiffs', () => {
  it('reads the paths asked for from a commit against its first parent', async () => {
    write('a.txt', 'one\nTWO\nthree\n');
    write('b.txt', 'bee\n');
    const oid = commit('second');
    expect(
      await run(readCommitDiffsEffect(checkout, oid, 1, ['a.txt'], gitLimits)),
    ).toEqual(
      new Map([
        [
          'a.txt',
          {
            kind: 'text',
            patch: `${modifiedPatch('a.txt', objectId(`${oid}^:a.txt`), objectId(`${oid}:a.txt`))}@@ -1,3 +1,3 @@\n one\n-two\n+TWO\n three\n`,
          },
        ],
      ]),
    );
  });

  it('reads the root commit as adding its files', async () => {
    const root = git('rev-list', '--max-parents=0', 'HEAD');
    expect(
      await run(readCommitDiffsEffect(checkout, root, 1, ['a.txt'], gitLimits)),
    ).toEqual(
      new Map([
        [
          'a.txt',
          {
            kind: 'text',
            patch: `diff --git a/a.txt b/a.txt\nnew file mode 100644\nindex ${'0'.repeat(40)}..${objectId(`${root}:a.txt`)}\n--- /dev/null\n+++ b/a.txt\n@@ -0,0 +1,3 @@\n+one\n+two\n+three\n`,
          },
        ],
      ]),
    );
  });

  it.each([
    { parent: 1, side: 'the first parent', paths: ['b.txt'] },
    { parent: 2, side: 'the second parent', paths: ['a.txt'] },
  ])(
    'reads a merge against $side when asked for it',
    async ({ parent, paths }) => {
      git('switch', '-q', '-c', 'side');
      write('b.txt', 'bee\n');
      commit('side');
      git('switch', '-q', 'main');
      write('a.txt', 'one\nTWO\nthree\n');
      commit('main');
      git('merge', '-q', '--no-edit', 'side');
      const merge = git('rev-parse', 'HEAD');
      expect([
        ...(
          await run(
            readCommitDiffsEffect(
              checkout,
              merge,
              parent,
              ['a.txt', 'b.txt'],
              gitLimits,
            ),
          )
        ).keys(),
      ]).toEqual(paths);
    },
  );
});

describe('reading files the way their listing paired them', () => {
  const moveWithEdit = () => {
    git('mv', 'a.txt', 'moved.txt');
    write('moved.txt', 'one\ntwo\nthree\nfour\n');
  };
  const keys = (sections: Map<string, unknown>) => [...sections.keys()];

  it('reads a staged deletion and addition alone when the status listed them apart', async () => {
    moveWithEdit();
    git('add', '--all');
    const [deleted, added] = await run(
      readDiffs(
        session(),
        [
          change('staged', 'a.txt', { kind: 'deleted', newPath: null }),
          change('staged', 'moved.txt', { kind: 'added', oldPath: null }),
        ],
        gitLimits,
      ),
    );
    const patch = (content: typeof deleted) =>
      content?.kind === 'text' ? content.patch : '';
    expect(patch(deleted)).toMatch(/^deleted file mode/mu);
    expect(patch(added)).toMatch(/^\+four$/mu);
  });

  it("reads a commit's deletion and addition alone when they are asked for alone", async () => {
    moveWithEdit();
    const oid = commit('move');
    expect(
      keys(
        await run(
          readCommitDiffsEffect(
            checkout,
            oid,
            1,
            ['a.txt', 'moved.txt'],
            gitLimits,
          ),
        ),
      ),
    ).toEqual(['a.txt', 'moved.txt']);
  });

  it("reads a range's rename under both of its paths when asked for as a pair", async () => {
    const base = git('rev-parse', 'HEAD');
    moveWithEdit();
    const tip = commit('move');
    expect(
      keys(
        await run(
          readRangeDiffsEffect(
            checkout,
            base,
            tip,
            [['a.txt', 'moved.txt']],
            gitLimits,
          ),
        ),
      ),
    ).toEqual(['a.txt\0moved.txt']);
  });

  it("reads a range's deletion and addition alone when they are asked for alone", async () => {
    const base = git('rev-parse', 'HEAD');
    moveWithEdit();
    const tip = commit('move');
    expect(
      keys(
        await run(
          readRangeDiffsEffect(
            checkout,
            base,
            tip,
            ['a.txt', 'moved.txt'],
            gitLimits,
          ),
        ),
      ),
    ).toEqual(['a.txt', 'moved.txt']);
  });

  it('leaves out whitespace changes on request and says which files hold nothing else', async () => {
    const spaced = 'spa"ced\té.txt';
    write('b.txt', 'one\ntwo\n');
    write(spaced, 'one two\n');
    const base = commit('more files');
    write('a.txt', '  one\n  TWO\nthree\n');
    write('b.txt', '  one\n\ttwo\n');
    write(spaced, 'one  two\n');
    const files = ['a.txt', 'b.txt', spaced];
    const unstaged = await run(
      readDiffs(
        session(),
        files.map((path) => change('unstaged', path)),
        gitLimits,
        true,
      ),
    );
    const tip = commit('indent');
    const committed = await run(
      readRangeDiffsEffect(checkout, base, tip, files, gitLimits, true),
    );
    const onlyWhitespace = { kind: 'omitted', reason: 'only-whitespace' };
    expect(unstaged).toEqual([
      {
        kind: 'text',
        patch: `${modifiedPatch('a.txt', objectId(`${base}:a.txt`), objectId('HEAD:a.txt'))}@@ -1,3 +1,3 @@\n   one\n-two\n+  TWO\n three\n`,
      },
      onlyWhitespace,
      onlyWhitespace,
    ]);
    expect(files.map((path) => committed.get(path))).toEqual(unstaged);
  });
});

function run<A, E>(effect: Effect.Effect<A, E, NodeServices.NodeServices>) {
  return Effect.runPromise(effect.pipe(Effect.provide(NodeServices.layer)));
}
