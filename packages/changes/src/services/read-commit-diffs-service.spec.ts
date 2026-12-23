import { CommitHistoryReader } from '@porcelain/changes/ports';
import { Effect } from 'effect';
import { withReadLease } from '@porcelain/effects/worktree';
import { describe, expect, it } from 'vite-plus/test';
import { ReadCommitDiffsService } from './read-commit-diffs-service.ts';
import { InMemoryCommitHistoryReader } from '../../spec/fakes/in-memory-commit-history-reader.ts';

const oid = 'c'.repeat(40);

describe('ReadCommitDiffsService', () => {
  it('answers each requested path group with its patch, in request order', async () => {
    const history = new InMemoryCommitHistoryReader({
      patches: {
        [oid]: {
          patches: [
            {
              paths: ['README.md', 'GUIDE.md'],
              content: { kind: 'metadata-only', patch: 'rename' },
            },
            { paths: ['a.md'], content: { kind: 'text', patch: 'patch-a' } },
          ],
        },
      },
    });
    const read = Effect.runSync(
      ReadCommitDiffsService.pipe(
        Effect.provide(ReadCommitDiffsService.layer),
        Effect.provideService(CommitHistoryReader, history),
      ),
    );
    expect(
      await Effect.runPromise(
        withReadLease(
          'w',
          read.execute({
            worktreeId: 'w',
            oid,
            parent: undefined,
            paths: [['a.md'], ['README.md', 'GUIDE.md']],
          }),
        ),
      ),
    ).toEqual({
      commitOid: oid,
      diffs: [
        { paths: ['a.md'], content: { kind: 'text', patch: 'patch-a' } },
        {
          paths: ['README.md', 'GUIDE.md'],
          content: { kind: 'metadata-only', patch: 'rename' },
        },
      ],
    });
  });

  it('answers a path the commit did not touch with an empty metadata-only patch', async () => {
    const read = Effect.runSync(
      ReadCommitDiffsService.pipe(
        Effect.provide(ReadCommitDiffsService.layer),
        Effect.provideService(
          CommitHistoryReader,
          new InMemoryCommitHistoryReader(),
        ),
      ),
    );
    const { diffs } = await Effect.runPromise(
      withReadLease(
        'w',
        read.execute({
          worktreeId: 'w',
          oid,
          parent: undefined,
          paths: [['untouched.md']],
        }),
      ),
    );
    expect(diffs).toEqual([
      {
        paths: ['untouched.md'],
        content: { kind: 'metadata-only', patch: '' },
      },
    ]);
  });
});
