import { describe, expect, it } from 'vitest';
import { CommitNotFoundError } from '@porcelain/changes/errors';
import { ReadCommitFilesService } from './read-commit-files-service.ts';
import { rootCommit } from '../../spec/fakes/commits.ts';
import { InMemoryCommitHistoryReader } from '../../spec/fakes/in-memory-commit-history-reader.ts';

const oid = 'c'.repeat(40);

describe('ReadCommitFilesService', () => {
  it('returns the files of a commit the repository has', async () => {
    const history = new InMemoryCommitHistoryReader();
    history.commits.set(oid, rootCommit(oid));
    const read = new ReadCommitFilesService(history);
    expect(
      await read.execute({ worktreeId: 'w', oid, parent: undefined }),
    ).toEqual(rootCommit(oid));
  });

  it('reports a commit the repository does not have as not found', async () => {
    const read = new ReadCommitFilesService(new InMemoryCommitHistoryReader());
    await expect(
      read.execute({ worktreeId: 'w', oid, parent: undefined }),
    ).rejects.toThrow(CommitNotFoundError);
  });
});
