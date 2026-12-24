import type { GitDiffResult } from '../dtos/git-diff.ts';
import { Effect, FileSystem, Path } from 'effect';
import type { GitLimits } from '../../shared/dtos/git-limits.ts';
import { gitRead, type GitReadOptions } from '../../shared/commands/run-git.ts';
import { copyIndex } from '../../shared/commands/copy-index.ts';
import { parseDiff } from '../parsers/parse-diff.ts';
import { checkConversionFilters } from './check-conversion-filters.ts';

export const readWorkingTree = Effect.fn('Git.readWorkingTree')(function* (
  checkout: string,
  baseOid: string | undefined,
  limits: GitLimits,
  objectDirectory?: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fs.makeTempDirectoryScoped({
    prefix: 'porcelain-tree-',
  });
  const read = (args: readonly string[], options: GitReadOptions = {}) =>
    gitRead(checkout, args, limits, options);
  const answer = (args: readonly string[]) =>
    read(args).pipe(Effect.map((output) => output.toString('utf8').trim()));
  const [head, filters, index, objects] = yield* Effect.all(
    [
      answer(['rev-parse', 'HEAD', 'HEAD^{tree}']),
      checkConversionFilters(checkout, limits, true),
      answer(['rev-parse', '--path-format=absolute', '--git-path', 'index']),
      answer(['rev-parse', '--path-format=absolute', '--git-path', 'objects']),
    ],
    { concurrency: 'unbounded' },
  );
  const [headOid = '', headTreeOid = ''] = head.split('\n');
  const storage = {
    indexFile: path.join(folder, 'index'),
    objectDirectory: objectDirectory ?? path.join(folder, 'objects'),
    alternateObjectDirectory: objects,
  };
  if (objectDirectory === undefined)
    yield* fs.makeDirectory(storage.objectDirectory);
  if (!(yield* copyIndex(index, storage.indexFile)))
    yield* read(['read-tree', 'HEAD'], { storage });
  yield* read(['add', '--all', '--', ':/'], {
    storage,
    config: [
      ...filters,
      'core.hooksPath=/dev/null',
      'core.splitIndex=false',
      'maintenance.auto=false',
      'gc.auto=0',
    ],
  });
  const treeOid = (yield* read(['write-tree'], {
    storage,
    config: ['core.splitIndex=false'],
  }))
    .toString('utf8')
    .trim();
  if (baseOid === undefined)
    return {
      treeOid,
      headOid,
      headTreeOid,
      patch: '',
      omittedFiles: [],
      sections: new Map<string, GitDiffResult>(),
    };
  const output = yield* read(
    [
      'diff-tree',
      '-r',
      '--no-commit-id',
      '--no-ext-diff',
      '--no-textconv',
      '--no-color',
      `--find-renames=${limits.renames.similarityPercent}%`,
      '--diff-algorithm=myers',
      '--no-indent-heuristic',
      `--unified=${limits.inspection.contextLines}`,
      '--src-prefix=a/',
      '--dst-prefix=b/',
      '--no-relative',
      '--raw',
      '-z',
      '--patch',
      baseOid,
      treeOid,
      '--',
    ],
    {
      storage,
      maxBytes: limits.inspection.diffBatchBytes,
      config: [
        `core.bigFileThreshold=${Math.floor(limits.inspection.diffBatchBytes / 2)}`,
      ],
    },
  );
  const sections = yield* parseDiff(output, limits);
  return {
    treeOid,
    headOid,
    headTreeOid,
    patch: [...sections.values()]
      .flatMap((section) => ('patch' in section ? [section.patch] : []))
      .join(''),
    omittedFiles: [...sections].flatMap(([paths, section]) =>
      section.kind === 'omitted' ? [paths.split('\0').at(-1)!] : [],
    ),
    sections,
  };
}, Effect.scoped);
