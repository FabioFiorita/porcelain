import type { ReadProfiles } from '../shared/commands/provider-profile.ts';
import { Context, Effect, Layer, Schema } from 'effect';
import { AiError, LanguageModel } from 'effect/ai';
import { commitPlanPrompt } from './commands/plan-commit.ts';
import { sortDiffPrompt } from './commands/sort-diff.ts';
import { commitPlanSchema } from './dtos/commit-plan-schema.ts';
import {
  diffSortingSchema,
  type DiffSortingGroup,
  type DiffSortingRequest,
} from './dtos/diff-sorting-schema.ts';
import type { AgentModel } from './dtos/agent-model.ts';
import type { CommitPlanLimits } from './dtos/agent-limits.ts';
import type { CommitPlanRequest } from './dtos/commit-plan-request.ts';
import type { CommitProposalGroup } from './dtos/commit-proposal-group.ts';
import { CommitPlanFailedError } from './errors/commit-plan-failed-error.ts';
import type { ProviderNotInstalledError } from './errors/provider-not-installed-error.ts';
import { ProviderProcessFailedError } from './errors/provider-process-failed-error.ts';
import { UnsupportedCommitModelError } from './errors/unsupported-commit-model-error.ts';
import { CodexProvider } from './codex-provider.ts';
import { ClaudeProvider } from './claude-provider.ts';

type PlanFailure =
  | CommitPlanFailedError
  | ProviderNotInstalledError
  | ProviderProcessFailedError
  | UnsupportedCommitModelError;

const modelName = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;

export class CommitPlanner extends Context.Service<
  CommitPlanner,
  {
    readonly models: () => Effect.Effect<AgentModel[]>;
    readonly plan: (
      request: CommitPlanRequest,
    ) => Effect.Effect<CommitProposalGroup[], PlanFailure>;
    readonly sortDiff: (
      request: DiffSortingRequest,
    ) => Effect.Effect<DiffSortingGroup[], PlanFailure>;
  }
>()('@porcelain/agents/CommitPlanner') {
  static layer(
    limits: CommitPlanLimits,
    profiles: ReadProfiles = () => Effect.succeed([]),
  ) {
    return Layer.effect(
      CommitPlanner,
      Effect.gen(function* () {
        const codex = yield* CodexProvider;
        const claude = yield* ClaudeProvider;
        const planSchema = commitPlanSchema(limits);
        const sortingSchema = diffSortingSchema(limits);
        const installed = Effect.fn('CommitPlanner.model')(function* (
          choice: string,
        ) {
          const [providerName, name, profileId, extra] = choice.split(':');
          const provider =
            providerName === 'codex'
              ? codex
              : providerName === 'claude'
                ? claude
                : undefined;
          if (
            !provider ||
            !name ||
            name === 'default' ||
            extra !== undefined ||
            !modelName.test(name)
          )
            return yield* Effect.fail(new UnsupportedCommitModelError());
          const profile =
            profileId === undefined
              ? undefined
              : (yield* profiles()).find(
                  (entry) =>
                    entry.id === profileId && entry.provider === providerName,
                );
          if (profileId !== undefined && !profile)
            return yield* Effect.fail(new UnsupportedCommitModelError());
          return yield* provider.model(name, profile);
        });
        const answer = <A, I extends Record<string, unknown>>(
          choice: string,
          prompt: string,
          schema: Schema.Codec<A, I>,
          objectName: string,
        ) =>
          Effect.gen(function* () {
            const model = yield* installed(choice);
            const response = yield* LanguageModel.generateObject({
              prompt,
              schema,
              objectName,
            }).pipe(
              Effect.provide(model),
              Effect.mapError((cause) =>
                cause.reason instanceof AiError.InvalidOutputError ||
                cause.reason instanceof AiError.StructuredOutputError ||
                cause.reason instanceof AiError.UnsupportedSchemaError
                  ? new CommitPlanFailedError({ cause })
                  : new ProviderProcessFailedError({ cause }),
              ),
            );
            return yield* Schema.decodeUnknownEffect(
              Schema.fromJsonString(schema),
              { onExcessProperty: 'error' },
            )(response.text).pipe(
              Effect.mapError((cause) => new CommitPlanFailedError({ cause })),
            );
          });
        return {
          models: Effect.fn('CommitPlanner.models')(function* () {
            return (yield* Effect.all([codex.models(), claude.models()], {
              concurrency: 'unbounded',
            })).flat();
          }),
          plan: Effect.fn('CommitPlanner.plan')(function* (
            request: CommitPlanRequest,
          ) {
            const plan = yield* answer(
              request.model,
              commitPlanPrompt(request),
              planSchema,
              'CommitPlan',
            );
            return plan.groups.map((group) => ({
              message: group.message,
              paths: [...group.paths],
            }));
          }),
          sortDiff: Effect.fn('CommitPlanner.sortDiff')(function* (
            request: DiffSortingRequest,
          ) {
            const { groups } = yield* answer(
              request.model,
              sortDiffPrompt(request),
              sortingSchema,
              'DiffSorting',
            );
            return groups.map((group) => ({
              ...group,
              files: [...group.files],
            }));
          }),
        };
      }),
    );
  }
}
