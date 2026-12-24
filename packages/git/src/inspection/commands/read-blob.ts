import { Effect } from 'effect';
import { isOid } from '../../shared/parsers/oid.ts';
import { InvalidHistoryRequestError } from '../../shared/errors/invalid-history-request-error.ts';
import type { GitLimits } from '../../shared/dtos/git-limits.ts';
import { gitRead } from '../../shared/commands/run-git.ts';
import type { StoredBlob } from '../dtos/stored-blob.ts';
import type { EffectCheckoutSession } from '../interfaces/git-session.ts';

export const readBlob = Effect.fn('Git.readBlob')(function* (
  session: Pick<EffectCheckoutSession, 'path'>,
  request: { oid: string; maxBytes: number },
  limits: GitLimits,
) {
  const { oid, maxBytes } = request;
  if (!isOid(oid)) return yield* Effect.fail(new InvalidHistoryRequestError());
  const found = (yield* gitRead(
    session.path,
    ['cat-file', '--batch-check=%(objecttype) %(objectsize)'],
    limits,
    { input: Buffer.from(`${oid}\n`) },
  ))
    .toString('utf8')
    .trim();
  const [type, size] = found.split(' ');
  if (type !== 'blob') return { kind: 'missing' } satisfies StoredBlob;
  if (Number(size) > maxBytes)
    return { kind: 'too-large' } satisfies StoredBlob;
  const bytes = yield* gitRead(
    session.path,
    ['cat-file', 'blob', oid],
    limits,
    {
      maxBytes: maxBytes + 1,
    },
  );
  return { kind: 'bytes', bytes } satisfies StoredBlob;
});
