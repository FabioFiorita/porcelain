import { Context, Effect, Layer } from 'effect';
import { AccessStore } from '../store.ts';
import { EnvironmentMutations } from '../store/environment-mutations.ts';
import { FileDrafts } from '../../files/store.ts';
import { WorkspaceSelectionCleanup } from '../../projects/ports/workspace-selection-cleanup.ts';
import { ConnectionError } from '../../../shared/api/connection-error.ts';
import { UNSAVED_DRAFTS_MESSAGE } from '../rules/connection-error-message.ts';
import { remoteLink } from '../rules/pairing-link.ts';
import { AccessPlatform } from '../ports/access-platform.ts';
import { connectionRoutes, type ConnectionRoute } from '../rules/remotes.ts';
import { endAccess } from './end-access.ts';
import { pairEnvironment } from './pairing.ts';

const makeEnvironmentCommands = Effect.gen(function* () {
  const access = yield* AccessStore;
  const platform = yield* AccessPlatform;
  const mutations = yield* EnvironmentMutations;
  const drafts = yield* FileDrafts;
  const selection = yield* WorkspaceSelectionCleanup;
  const savedRoutes = (environmentId: string) => {
    const remote = access.state.value.remotes.find(
      (entry) => entry.environmentId === environmentId,
    );
    return remote ? connectionRoutes(remote) : [];
  };
  const endEvery = (
    environmentId: string,
    routes: readonly ConnectionRoute[],
  ) =>
    Effect.forEach(
      routes,
      (route) => endAccess(environmentId, route, platform.send),
      { concurrency: 'unbounded' },
    ).pipe(Effect.map((ended) => ended.every(Boolean)));
  return {
    read: Effect.fn('Environments.read')(() =>
      mutations.run('access', access.load()),
    ),
    pair: Effect.fn('Environments.pair')(
      (input: {
        readonly value: string;
        readonly environmentId?: string | undefined;
        readonly localEnvironmentId?: string | undefined;
      }) => {
        return mutations.run(
          'access',
          Effect.gen(function* () {
            if (
              input.localEnvironmentId &&
              remoteLink(input.value)?.environmentId ===
                input.localEnvironmentId
            )
              return yield* Effect.fail(
                new ConnectionError({
                  message: 'That link is for this computer.',
                }),
              );
            return yield* pairEnvironment(
              input.value,
              input.environmentId,
            ).pipe(
              Effect.provideService(AccessStore, access),
              Effect.provideService(AccessPlatform, platform),
            );
          }),
        );
      },
    ),
    route: Effect.fn('Environments.route')(
      (input: {
        readonly environmentId: string;
        readonly address: string;
        readonly kind: 'prefer' | 'remove';
      }) =>
        mutations.run(
          'access',
          Effect.gen(function* () {
            if (!(yield* drafts.save(input.environmentId)))
              return yield* Effect.fail(
                new ConnectionError({ message: UNSAVED_DRAFTS_MESSAGE }),
              );
            const removed =
              input.kind === 'remove'
                ? savedRoutes(input.environmentId).filter(
                    (route) => route.address === input.address,
                  )
                : [];
            yield* access.route(input);
            return {
              accessEnded: yield* endEvery(input.environmentId, removed),
            };
          }),
        ),
    ),
    forget: Effect.fn('Environments.forget')((environmentId: string) =>
      mutations.run(
        'selection',
        Effect.gen(function* () {
          if (!(yield* drafts.save(environmentId)))
            return yield* Effect.fail(
              new ConnectionError({ message: UNSAVED_DRAFTS_MESSAGE }),
            );
          const routes = savedRoutes(environmentId);
          const unreachable = access.state.value.missingCredentials.some(
            (entry) => entry.environmentId === environmentId,
          );
          const ended = yield* endEvery(environmentId, routes);
          const accessEnded = ended && routes.length > 0 && !unreachable;
          yield* Effect.gen(function* () {
            yield* access.forget(environmentId);
            yield* selection.forgetEnvironment(environmentId);
            yield* drafts.drop(environmentId);
          }).pipe(Effect.uninterruptible);
          return { accessEnded };
        }),
      ),
    ),
  };
});

export class EnvironmentCommands extends Context.Service<
  EnvironmentCommands,
  Effect.Success<typeof makeEnvironmentCommands>
>()('@porcelain/client/EnvironmentCommands') {
  static readonly layer = Layer.effect(
    EnvironmentCommands,
    makeEnvironmentCommands,
  );
}
