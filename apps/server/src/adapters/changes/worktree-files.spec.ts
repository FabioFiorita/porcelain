import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { it, expect } from 'vite-plus/test';
import { NodeServices } from '@effect/platform-node';
import { Effect, FileSystem } from 'effect';
import { readWorktreeFiles } from './worktree-files.ts';

it('reads changed files across folders and refuses those under a symlinked folder', async () => {
  const entries = await Effect.runPromise(
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const root = yield* fs.makeTempDirectoryScoped({
        directory: temporaryRoot,
      });
      const outside = yield* fs.makeTempDirectoryScoped({
        directory: temporaryRoot,
      });
      yield* fs.makeDirectory(`${root}/deep/folder`, { recursive: true });
      yield* fs.writeFileString(`${root}/root.txt`, 'root\n');
      yield* fs.writeFileString(`${root}/deep/folder/nested.txt`, 'nested\n');
      yield* fs.symlink('nested.txt', `${root}/deep/folder/link.txt`);
      yield* fs.writeFileString(`${outside}/secret.txt`, 'secret\n');
      yield* fs.writeFileString(`${outside}/other.txt`, 'other\n');
      yield* fs.symlink(outside, `${root}/linked`);
      return yield* readWorktreeFiles(
        root,
        [
          'root.txt',
          'deep/folder/nested.txt',
          'deep/folder/link.txt',
          'deep/folder/gone.txt',
          'linked/secret.txt',
          'linked/other.txt',
          'missing/file.txt',
        ],
        1024,
        { chunkBytes: 4, concurrency: 2 },
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  expect(
    Object.fromEntries(
      [...entries].map(([path, entry]) => [
        path,
        entry.kind === 'file'
          ? entry.digest
          : entry.kind === 'symlink'
            ? `-> ${entry.target}`
            : entry.kind,
      ]),
    ),
  ).toStrictEqual({
    'root.txt':
      '53175bcc0524f37b47062fafdda28e3f8eb91d519ca0a184ca71bbebe72f969a',
    'deep/folder/nested.txt':
      '370a8c04b8a65bb4494275eec227f1b694db04c76da6b0b8ae88ed1ab19790a3',
    'deep/folder/link.txt': '-> nested.txt',
    'linked/secret.txt': 'unreadable',
    'linked/other.txt': 'unreadable',
  });
});
