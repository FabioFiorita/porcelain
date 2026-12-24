import { Effect } from 'effect';
import { RepositoryIdentityMismatchError } from '../../shared/errors/repository-identity-mismatch-error.ts';
import type { GitLimits } from '../../shared/dtos/git-limits.ts';
import { identity } from '../../shared/commands/identity.ts';
import { gitRead } from '../../shared/commands/run-git.ts';
import { InspectionLimitError } from '../../shared/errors/inspection-limit-error.ts';

const ECHOED_SEPARATOR = '--porcelain-next-directory';

export const verifyCheckoutEffect = Effect.fn('Git.verifyCheckout')(function* (
  checkout: string,
  expectedIdentity: string,
  expectedRepositoryIdentity: string,
  limits: GitLimits,
) {
  const output = yield* gitRead(
    checkout,
    [
      'rev-parse',
      '--path-format=absolute',
      '--absolute-git-dir',
      ECHOED_SEPARATOR,
      '--git-common-dir',
    ],
    limits,
    { maxBytes: limits.inspection.checkoutDirectoryBytes },
  ).pipe(
    Effect.catchTag('GitOutputLimitError', (cause) =>
      Effect.fail(new InspectionLimitError({ cause })),
    ),
  );
  const [directory = '', commonDirectory = ''] = new TextDecoder('utf-8', {
    fatal: true,
  })
    .decode(output)
    .slice(0, -1)
    .split(`\n${ECHOED_SEPARATOR}\n`);
  if (
    (yield* identity(directory)) !== expectedIdentity ||
    (yield* identity(commonDirectory)) !== expectedRepositoryIdentity
  )
    return yield* new RepositoryIdentityMismatchError();
});
