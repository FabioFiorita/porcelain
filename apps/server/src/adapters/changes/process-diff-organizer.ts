import { Effect, Layer } from 'effect';
import { CommitPlanner } from '@porcelain/agents/commit-planning';
import { DiffNotOrganizedError } from '@porcelain/changes/errors';
import { DiffOrganizer } from '@porcelain/changes/ports';

const refuse = (reason: DiffNotOrganizedError['reason']) => () =>
  Effect.fail(new DiffNotOrganizedError({ reason }));

export const processDiffOrganizerLayer = Layer.effect(
  DiffOrganizer,
  Effect.gen(function* () {
    const planner = yield* CommitPlanner;
    return {
      organize: (input) =>
        planner.sortDiff(input).pipe(
          Effect.catchTags({
            UnsupportedCommitModelError: refuse('unsupported-model'),
            ProviderNotInstalledError: refuse('tool-missing'),
            ProviderProcessFailedError: refuse('tool-failed'),
            CommitPlanFailedError: refuse('unusable-answer'),
          }),
        ),
    };
  }),
);
