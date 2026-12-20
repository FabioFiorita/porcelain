import { Effect, Queue } from 'effect';
import { createHash } from 'node:crypto';
import type { BigIntStats } from 'node:fs';
import { constants } from 'node:fs';
import { type FileHandle, lstat, readlink } from 'node:fs/promises';
import { dirname, join, sep } from 'node:path';
import type { WorktreeEntry } from '@porcelain/changes/models';
import {
  openGuardedHandle,
  syscall,
} from '../files/guarded-filesystem-syscalls.ts';
import {
  type CheckoutPath,
  fileIdentity,
  inspectPath,
  type InspectedPath,
  type GuardedPathFailure,
  readFailure,
  sameFile,
  unchanged,
  verifyPath,
} from '../files/inspect-path.ts';

export type WorktreeReadOptions = { chunkBytes: number; concurrency: number };

export type PreviousFiles = {
  root: string;
  before: bigint;
  entries: ReadonlyMap<string, WorktreeEntry>;
};

export const readWorktreeFiles = Effect.fn('readWorktreeFiles')(function* (
  root: string,
  paths: readonly string[],
  maxDigestBytes: number,
  options: WorktreeReadOptions,
  previous?: PreviousFiles,
) {
  const unique = [...new Set(paths)];
  const buffers = yield* Queue.unbounded<Buffer>();
  for (
    let index = 0;
    index < Math.min(options.concurrency, unique.length);
    index++
  )
    Queue.offerUnsafe(buffers, Buffer.alloc(options.chunkBytes));
  const folders = yield* Effect.forEach(
    Map.groupBy(unique, dirname),
    ([folder, files]) =>
      readFolder(root, folder, files, maxDigestBytes, {
        buffers,
        previous: previous?.root === root ? previous : undefined,
        concurrency: options.concurrency,
      }),
    { concurrency: options.concurrency },
  );
  return new Map<string, WorktreeEntry>(
    folders
      .flat()
      .flatMap(([path, entry]): [string, WorktreeEntry][] =>
        entry === undefined ? [] : [[path, entry]],
      ),
  );
});

type FolderEntries = (readonly [string, WorktreeEntry | undefined])[];
type ReadWorkers = {
  previous: PreviousFiles | undefined;
  buffers: Queue.Queue<Buffer>;
  concurrency: number;
};

function failedEntry(error: GuardedPathFailure): WorktreeEntry | undefined {
  return readFailure(error) === 'missing' ? undefined : { kind: 'unreadable' };
}

const readFolder = (
  root: string,
  folder: string,
  files: readonly string[],
  maxDigestBytes: number,
  workers: ReadWorkers,
) => {
  const target = { root, path: folder === '.' ? '' : folder };
  return inspectPath(target).pipe(
    Effect.flatMap((before) =>
      readInspectedFolder(before, target, files, maxDigestBytes, workers),
    ),
    Effect.catch((error) =>
      Effect.succeed<FolderEntries>(
        files.map((path) => [path, failedEntry(error)] as const),
      ),
    ),
  );
};

const readInspectedFolder = Effect.fn('readWorktreeFiles.readInspectedFolder')(
  function* (
    before: InspectedPath,
    target: CheckoutPath,
    files: readonly string[],
    maxDigestBytes: number,
    workers: ReadWorkers,
  ): Effect.fn.Return<FolderEntries> {
    if (!before.info.isDirectory())
      return files.map((path) => [path, undefined] as const);
    const entries = yield* Effect.forEach(
      files,
      (path) =>
        Effect.acquireUseRelease(
          Queue.take(workers.buffers),
          (buffer) =>
            readEntry(
              before.path,
              path,
              maxDigestBytes,
              buffer,
              workers.previous,
            ),
          (buffer) => Queue.offer(workers.buffers, buffer),
        ).pipe(
          Effect.catch((error) => Effect.succeed(failedEntry(error))),
          Effect.map((entry) => [path, entry] as const),
        ),
      { concurrency: workers.concurrency },
    );
    if (!entries.some(([, entry]) => needsVerify(entry))) return entries;
    return yield* verifyPath(before, target).pipe(
      Effect.as(entries),
      Effect.catch((error) =>
        Effect.succeed(
          entries.map(
            ([path, entry]) =>
              [path, needsVerify(entry) ? failedEntry(error) : entry] as const,
          ),
        ),
      ),
    );
  },
);

function needsVerify(entry: WorktreeEntry | undefined) {
  return entry?.kind === 'file' || entry?.kind === 'symlink';
}

const readEntry = (
  folder: string,
  path: string,
  maxDigestBytes: number,
  buffer: Buffer,
  previous: PreviousFiles | undefined,
): Effect.Effect<WorktreeEntry | undefined, GuardedPathFailure> => {
  const full = join(folder, path.split('/').at(-1) ?? '');
  if (!full.startsWith(folder + sep)) return Effect.succeed(undefined);
  return syscall(() =>
    observeEntry(
      full,
      maxDigestBytes,
      buffer,
      previous?.entries.get(path),
      previous?.before,
    ),
  );
};

async function observeEntry(
  full: string,
  maxBytes: number,
  buffer: Buffer,
  cached: WorktreeEntry | undefined,
  before: bigint | undefined,
): Promise<WorktreeEntry> {
  const info = await lstat(full, { bigint: true });
  if (info.isSymbolicLink())
    return {
      kind: 'symlink',
      target: await readlink(full),
      stamp: fileIdentity(info),
    };
  if (!info.isFile()) return { kind: 'other' };
  if (
    cached?.kind === 'file' &&
    before !== undefined &&
    info.ctimeNs < before &&
    info.size <= BigInt(maxBytes) &&
    cached.stamp === fileIdentity(info)
  )
    return cached;
  const handle = await openGuardedHandle(full, constants.O_RDONLY);
  try {
    return await digestFile(handle, info, maxBytes, buffer);
  } finally {
    await handle.close();
  }
}

async function digestFile(
  handle: FileHandle,
  classified: BigIntStats,
  maxBytes: number,
  buffer: Buffer,
): Promise<WorktreeEntry> {
  const opened = await handle.stat({ bigint: true });
  if (!opened.isFile() || !sameFile(classified, opened))
    return { kind: 'other' };
  if (opened.size > BigInt(maxBytes)) return { kind: 'too-large' };
  const size = Number(opened.size);
  const hash = createHash('sha256');
  let read = 0;
  while (size === 0 || read < size) {
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, read);
    if (bytesRead === 0) break;
    read += bytesRead;
    if (read > maxBytes) return { kind: 'too-large' };
    hash.update(buffer.subarray(0, bytesRead));
  }
  const after = await handle.stat({ bigint: true });
  if (!unchanged(opened, after)) return { kind: 'other' };
  return {
    kind: 'file',
    digest: hash.digest('hex'),
    stamp: fileIdentity(after),
  };
}

export const stampPath = Effect.fn('stampPath')((path: string) =>
  syscall(() => lstat(path, { bigint: true })).pipe(
    Effect.map(fileIdentity),
    Effect.catch(() => Effect.succeed(undefined)),
  ),
);
