import { InspectionLimitError } from '../../shared/errors/inspection-limit-error.ts';
import { Effect } from 'effect';
import type { GitLimits } from '../../shared/dtos/git-limits.ts';
import { isOid } from '../../shared/parsers/oid.ts';
import { parseObjectBatch } from '../parsers/parse-object-batch.ts';
import { runInspection } from './run-inspection.ts';

export const readFilesAtCommit = Effect.fn('Git.readFilesAtCommit')(function* (
  checkout: string,
  commitOid: string,
  paths: readonly string[],
  limits: GitLimits,
) {
  const wanted = paths.filter((path) => !/[\n\r]/.test(path));
  if (!isOid(commitOid) || wanted.length === 0)
    return new Map<string, string>();
  const names = wanted.map((path) => `${commitOid}:${path}`);
  const batch = yield* runInspection(
    checkout,
    ['cat-file', '--batch'],
    limits,
    {
      maxBytes: limits.inspection.diffBatchBytes,
      input: Buffer.from(`${names.join('\n')}\n`),
    },
  ).pipe(
    Effect.catchIf(
      (error): error is InspectionLimitError =>
        error instanceof InspectionLimitError,
      () => Effect.succeed(Buffer.alloc(0)),
    ),
  );
  const bodies = parseObjectBatch(batch, names);
  return new Map(
    wanted.flatMap((path) => {
      const text = bodies.get(`${commitOid}:${path}`);
      return text === undefined ? [] : [[path, text] as const];
    }),
  );
});
