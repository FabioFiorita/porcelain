import { randomUUID } from 'node:crypto';
import { Effect, Layer, Schema } from 'effect';
import type { ProcessGroupLimits } from '@porcelain/process';
import { WalkthroughFailedError } from '@porcelain/walkthroughs/errors';
import { claimVerdictSchema } from '@porcelain/walkthroughs/models';
import {
  ClaimChecker,
  WalkthroughModelReader,
} from '@porcelain/walkthroughs/ports';
import type { ReadProfiles } from '../shared/commands/provider-profile.ts';
import { agentTurns, type AgentTurnWording } from './agent-turn.ts';
import { checkingPrompt } from './checking-prompt.ts';
import { failure } from './provider-failure.ts';
import { temporaryFolder, writerProfileReader } from './writer-setup.ts';

const CHECKING: AgentTurnWording = {
  timedOut: 'The check took longer than 20 minutes.',
  idle: 'The agent stopped responding: it showed no activity for 5 minutes.',
  stopped: 'The selected agent CLI stopped before finishing the check.',
  unusable: 'The agent returned an unusable check.',
};
const CHECK_DEADLINE_MS = 20 * 60 * 1000;
const IDLE_LIMIT_MS = 5 * 60 * 1000;
const verdictsSchema = Schema.Struct({
  verdicts: Schema.Array(claimVerdictSchema),
});

export const cliClaimCheckerLayer = (options: {
  processGroup: ProcessGroupLimits;
  command?: string;
  profiles?: ReadProfiles;
}) =>
  Layer.effect(
    ClaimChecker,
    Effect.gen(function* () {
      const turns = yield* agentTurns(options);
      const models = yield* WalkthroughModelReader;
      const profileOf = writerProfileReader(models, options.profiles);
      return ClaimChecker.of({
        check: Effect.fn('ClaimChecker.check')(
          function* (input) {
            const { provider, model, effort } = input.writer;
            const turn = yield* turns.run({
              profile: yield* profileOf(input.writer),
              provider,
              model,
              effort,
              worktreePath: input.worktreePath,
              folder: yield* temporaryFolder,
              session: { kind: 'new', id: randomUUID() },
              label: 'check',
              schema: verdictsSchema,
              images: [],
              prompt: checkingPrompt(input),
              timeoutMs: CHECK_DEADLINE_MS,
              idleMs: IDLE_LIMIT_MS,
              wording: CHECKING,
            });
            const { verdicts } = yield* Schema.decodeUnknownEffect(
              verdictsSchema,
            )(turn.output);
            const own = input.claims.map(({ id }) =>
              verdicts.filter(({ claim }) => claim === id),
            );
            if (own.some(({ length }) => length !== 1))
              return yield* failure(
                'unusable_output',
                'The agent did not give one answer for each claim.',
              );
            return own.flat();
          },
          Effect.scoped,
          Effect.mapError((error) =>
            error instanceof WalkthroughFailedError
              ? error
              : failure('unusable_output', CHECKING.unusable),
          ),
        ),
      });
    }),
  );
