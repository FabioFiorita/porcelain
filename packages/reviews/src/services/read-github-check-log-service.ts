import { Context, Effect, Layer } from 'effect';
import type {
  CheckFailures,
  CheckLogExcerpt,
  CheckLogUnavailableReason,
  GitHubRepository,
} from '../models/pull-request.ts';
import type { GitHubReadError } from '../errors/github-read-error.ts';
import { GitHubCheckReader } from '../ports/github-check-reader.ts';
import { checkFailures } from '../rules/check-failures.ts';
import { checkLogExcerpt, stepLog } from '../rules/check-log.ts';
export class ReadGitHubCheckLogService extends Context.Service<
  ReadGitHubCheckLogService,
  {
    readonly execute: (
      input: GitHubRepository & {
        account: string;
        jobId: number;
        from?: string | undefined;
        to?: string | undefined;
      },
    ) => Effect.Effect<
      | {
          readonly kind: 'available';
          readonly excerpt: CheckLogExcerpt;
          readonly failures?: CheckFailures;
        }
      | {
          readonly kind: 'unavailable';
          readonly reason: CheckLogUnavailableReason;
        },
      GitHubReadError
    >;
  }
>()('@porcelain/reviews/ReadGitHubCheckLogService') {
  static readonly layer = Layer.effect(
    ReadGitHubCheckLogService,
    Effect.gen(function* () {
      const github = yield* GitHubCheckReader;
      return {
        execute: Effect.fn('ReadGitHubCheckLogService.execute')(function* ({
          from,
          to,
          ...input
        }) {
          const log = yield* github.jobLog(input);
          if (log.kind !== 'log')
            return { kind: 'unavailable' as const, reason: log.kind };
          const step = stepLog(log.text, { from, to });
          const excerpt = checkLogExcerpt(step);
          if (step.source === 'job')
            return { kind: 'available' as const, excerpt };
          return {
            kind: 'available' as const,
            excerpt,
            failures: checkFailures(step.lines.map((line) => line.text)),
          };
        }),
      };
    }),
  );
}
