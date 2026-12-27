import { Effect } from 'effect';
import { describe, expect, it } from 'vite-plus/test';
import { fixture } from '../../../spec/fixtures/fixture.ts';
import { gitLimits } from '../../../spec/fixtures/git-limits.ts';
import { parseDiff } from './parse-diff.ts';

const worktree = fixture('diff/worktree.txt');
const printed = worktree.toString('utf8');

function patchOf(from: string, to?: string): string {
  const start = printed.indexOf(`diff --git a/${from} `);
  return printed.slice(
    start,
    to === undefined ? undefined : printed.indexOf(`diff --git a/${to} `),
  );
}

describe('parseDiff', () => {
  it('pairs each described file with its patch', () => {
    expect(
      Object.fromEntries(Effect.runSync(parseDiff(worktree, gitLimits))),
    ).toEqual({
      'b.txt': { kind: 'text', patch: patchOf('b.txt', 'c.txt') },
      'c.txt': { kind: 'metadata-only', patch: patchOf('c.txt', 'link') },
      link: {
        kind: 'text',
        patch:
          'diff --git a/link b/link\nold mode 120000\nnew mode 100644\nindex 8d14cbf..3f899ea\n--- a/link\n+++ b/link\n@@ -1 +1 @@\n-a.txt\n\\ No newline at end of file\n+now a file\n',
      },
      'logo.png': { kind: 'binary' },
    });
  });

  it('reads hidden whitespace from a Git that still lists the files it prints nothing for', () => {
    const at = printed.indexOf('diff --git a/b.txt ');
    const next = printed.indexOf('diff --git a/c.txt ');
    const unprinted = Buffer.from(printed.slice(0, at) + printed.slice(next));
    expect([
      ...Effect.runSync(parseDiff(unprinted, gitLimits, true)).keys(),
    ]).toEqual(['c.txt', 'link', 'logo.png']);
  });

  it('omits a patch that is not UTF-8 instead of mangling it', () => {
    expect(
      Effect.runSync(parseDiff(fixture('diff/latin1.txt'), gitLimits)).get(
        'latin1.txt',
      ),
    ).toEqual({
      kind: 'omitted',
      reason: 'unsupported-encoding',
    });
  });

  it('omits a single patch larger than one megabyte', () => {
    const entry = printed.slice(0, printed.indexOf(':', 1));
    const big = `${patchOf('b.txt', 'c.txt')}${'+x\n'.repeat(400_000)}`;
    expect(
      Effect.runSync(parseDiff(Buffer.from(`${entry}\0${big}`), gitLimits)).get(
        'b.txt',
      ),
    ).toEqual({
      kind: 'omitted',
      reason: 'size-limit',
    });
  });

  it('rejects output that describes more files than it prints', () => {
    expect(() =>
      Effect.runSync(
        parseDiff(fixture('diff/worktree-truncated.txt'), gitLimits),
      ),
    ).toThrow('Invalid Git diff output');
  });

  it('rejects output that prints more files than it describes', () => {
    expect(() =>
      Effect.runSync(
        parseDiff(
          fixture('diff/worktree-malformed-hand-edited.txt'),
          gitLimits,
        ),
      ),
    ).toThrow('Invalid Git diff output');
  });
});
