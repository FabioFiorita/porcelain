import { Option } from 'effect';
import { AsyncResult, Atom } from 'effect/reactivity';
import type { RuntimeConnection } from '../../../shared/api/connection.ts';
import { requestApi } from '../../../shared/api/client.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';
import { queryKeys } from '../../../shared/api/query-keys.ts';
import {
  artifactUnavailable,
  pullRequestArtifactsView,
  type PullRequestArtifacts,
} from '../rules/pull-request-artifacts.ts';

type PullInput = {
  connection: RuntimeConnection;
  projectId: string;
  number: number;
};
type ArtifactInput = PullInput & {
  artifact: number;
  updatedAt: string | undefined;
};

export const listPullRequestArtifacts = Atom.family((input: PullInput) =>
  clientRuntime(input.connection)
    .atom(
      requestApi(input.connection, (api) =>
        api.pullRequests.listProjectPullArtifacts({
          params: { projectId: input.projectId, number: input.number },
        }),
      ),
    )
    .pipe(
      input.connection.atoms.withReactivity([
        queryKeys.environment(input.connection.environmentId),
        queryKeys.projectPullRequests(
          input.connection.environmentId,
          input.projectId,
        ),
      ]),
      Atom.setIdleTTL(0),
    ),
);

export const pullRequestArtifacts = Atom.family((input: PullInput) =>
  Atom.readable((get): PullRequestArtifacts => {
    const result = get(
      listPullRequestArtifacts({
        connection: input.connection,
        projectId: input.projectId,
        number: input.number,
      }),
    );
    return pullRequestArtifactsView({
      read: Option.getOrUndefined(AsyncResult.value(result)),
      failed: AsyncResult.isFailure(result),
      waiting: result.waiting,
      previous: Option.getOrUndefined(get.self<PullRequestArtifacts>())?.items,
    });
  }).pipe(Atom.setIdleTTL(0)),
);

export const readPullRequestArtifact = Atom.family((input: ArtifactInput) =>
  clientRuntime(input.connection)
    .atom(
      requestApi(input.connection, (api) =>
        api.pullRequests.readProjectPullArtifact({
          params: {
            projectId: input.projectId,
            number: input.number,
            artifact: input.artifact,
          },
        }),
      ),
    )
    .pipe(Atom.setIdleTTL(0)),
);

export type ArtifactBody =
  | { readonly kind: 'reading' }
  | { readonly kind: 'unavailable'; readonly reason: string }
  | { readonly kind: 'available'; readonly body: string };

export const artifactBody = Atom.family((input: ArtifactInput) =>
  Atom.readable((get): ArtifactBody => {
    const result = get(
      readPullRequestArtifact({
        connection: input.connection,
        projectId: input.projectId,
        number: input.number,
        artifact: input.artifact,
        updatedAt: input.updatedAt,
      }),
    );
    const read = Option.getOrUndefined(AsyncResult.value(result));
    if (read?.kind === 'available')
      return { kind: 'available', body: read.body };
    if (result.waiting) return { kind: 'reading' };
    if (read)
      return { kind: 'unavailable', reason: artifactUnavailable(read.reason) };
    if (AsyncResult.isFailure(result))
      return {
        kind: 'unavailable',
        reason: 'The artifact could not be read.',
      };
    return { kind: 'reading' };
  }),
);
