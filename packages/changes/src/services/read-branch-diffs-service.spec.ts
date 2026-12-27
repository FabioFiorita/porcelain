import { BranchRangeReader } from '@porcelain/changes/ports';
import { Effect } from 'effect';
import { withReadLease } from '@porcelain/effects/worktree';
import { describe, expect, it } from 'vite-plus/test';
import { InMemoryBranchRangeReader } from '../../spec/fakes/in-memory-branch-range-reader.ts';
import { ReadBranchDiffsService } from './read-branch-diffs-service.ts';

const baseOid = 'b'.repeat(40);
const headOid = 'a'.repeat(40);
const range = `${baseOid}..${headOid}`;

describe('ReadBranchDiffsService', () => {
  it('answers each requested path group with its patch, in request order', async () => {
    const read = Effect.runSync(
      ReadBranchDiffsService.pipe(
        Effect.provide(ReadBranchDiffsService.layer),
        Effect.provideService(
          BranchRangeReader,
          new InMemoryBranchRangeReader({
            patches: {
              [range]: {
                kind: 'found',
                patches: [
                  {
                    paths: ['old.md', 'new.md'],
                    content: { kind: 'metadata-only', patch: 'rename' },
                  },
                  {
                    paths: ['a.md'],
                    content: { kind: 'text', patch: 'patch-a' },
                  },
                ],
              },
            },
          }),
        ),
      ),
    );
    expect(
      await Effect.runPromise(
        withReadLease(
          'w',
          read.execute({
            worktreeId: 'w',
            baseOid,
            headOid,
            paths: [['a.md'], ['old.md', 'new.md']],
          }),
        ),
      ),
    ).toEqual({
      diffs: [
        { paths: ['a.md'], content: { kind: 'text', patch: 'patch-a' } },
        {
          paths: ['old.md', 'new.md'],
          content: { kind: 'metadata-only', patch: 'rename' },
        },
      ],
    });
  });

  it('refuses to answer a file Git read no patch for instead of calling it unchanged', async () => {
    const read = Effect.runSync(
      ReadBranchDiffsService.pipe(
        Effect.provide(ReadBranchDiffsService.layer),
        Effect.provideService(
          BranchRangeReader,
          new InMemoryBranchRangeReader({
            patches: {
              [range]: {
                kind: 'found',
                patches: [
                  {
                    paths: ['old.md', 'new.md'],
                    content: { kind: 'metadata-only', patch: 'rename' },
                  },
                ],
              },
            },
          }),
        ),
      ),
    );
    await expect(
      Effect.runPromise(
        withReadLease(
          'w',
          read.execute({
            worktreeId: 'w',
            baseOid,
            headOid,
            paths: [['old.md'], ['new.md']],
          }),
        ),
      ),
    ).rejects.toMatchObject({ name: 'IncompleteDiffReadError' });
  });

  it('refuses a range whose commits the repository does not have', async () => {
    const read = Effect.runSync(
      ReadBranchDiffsService.pipe(
        Effect.provide(ReadBranchDiffsService.layer),
        Effect.provideService(
          BranchRangeReader,
          new InMemoryBranchRangeReader(),
        ),
      ),
    );
    await expect(
      Effect.runPromise(
        withReadLease(
          'w',
          read.execute({
            worktreeId: 'w',
            baseOid,
            headOid,
            paths: [['a.md']],
          }),
        ),
      ),
    ).rejects.toMatchObject({ name: 'CommitNotFoundError' });
  });
});
