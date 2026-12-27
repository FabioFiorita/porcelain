import { Effect, Option, Semaphore } from 'effect';
import { AsyncResult, Atom } from 'effect/reactivity';
import type {
  ReadCheckLogResponse,
  PullRequestStatus,
} from '@porcelain/contracts/projects';
import { PULL_REQUEST_REREADS } from '../../../config/limits.ts';
import type { RuntimeConnection } from '../../../shared/api/connection.ts';
import { requestApi, type PorcelainApi } from '../../../shared/api/client.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';
import { currentAnswerEffect } from '../../../shared/api/stale-answer.ts';
import { queryKeys } from '../../../shared/api/query-keys.ts';
import { retainRead } from '../../../shared/api/worktree-read.ts';
import { checkLogUnavailable } from '../rules/pull-request-checks.ts';
import {
  pullRequestBase,
  pullRequestPageView,
  samePullRepository,
  type PullRequestPage,
} from '../rules/pull-request.ts';

const rereads = Atom.family((_: RuntimeConnection) =>
  Semaphore.makeUnsafe(PULL_REQUEST_REREADS),
);
type ProjectInput = { connection: RuntimeConnection; projectId: string };
type PullInput = ProjectInput & { number: number };
function query<A, E>(
  input: ProjectInput,
  request: (api: PorcelainApi) => Effect.Effect<A, E>,
  accepts: (answer: A) => boolean = () => true,
  inSidebar = false,
) {
  return clientRuntime(input.connection)
    .atom((get) =>
      Effect.gen(function* () {
        const read = requestApi(input.connection, request);
        const answered = Option.isSome(
          Option.flatMap(
            get.self<AsyncResult.AsyncResult<A, E>>(),
            AsyncResult.value,
          ),
        );
        const answer = yield* inSidebar && answered
          ? rereads(input.connection).withPermit(read)
          : read;
        yield* currentAnswerEffect(input.connection, accepts(answer));
        return answer;
      }),
    )
    .pipe(
      input.connection.atoms.withReactivity([
        queryKeys.environment(input.connection.environmentId),
        queryKeys.inventory(input.connection.environmentId),
        queryKeys.projectPullRequests(
          input.connection.environmentId,
          input.projectId,
        ),
      ]),
      Atom.setIdleTTL(0),
    );
}
export const readProjectPullStatus = Atom.family(
  (
    input: PullInput & {
      repository: PullRequestStatus['repository'];
    },
  ) =>
    query(
      input,
      (api) =>
        api.pullRequests.readProjectPullStatus({
          params: { projectId: input.projectId, number: input.number },
        }),
      (answer) =>
        answer.kind !== 'available' ||
        (answer.status.number === input.number &&
          samePullRepository(input.repository, answer.status.repository)),
    ),
);

export const readProjectPullRequest = Atom.family((input: PullInput) =>
  query(
    input,
    (api) =>
      api.pullRequests.readProjectPullRequest({
        params: { projectId: input.projectId, number: input.number },
      }),
    (answer) =>
      answer.kind !== 'available' || answer.pullRequest.number === input.number,
  ),
);

export const pullRequestPage = Atom.family((input: PullInput) =>
  Atom.readable((get): PullRequestPage => {
    const result = get(
      readProjectPullRequest({
        connection: input.connection,
        projectId: input.projectId,
        number: input.number,
      }),
    );
    return pullRequestPageView({
      read: Option.getOrUndefined(AsyncResult.value(result)),
      failed: AsyncResult.isFailure(result),
      waiting: result.waiting,
      previous: Option.getOrUndefined(get.self<PullRequestPage>())?.pull,
    });
  }).pipe(Atom.setIdleTTL(0)),
);
export const readProjectPullChecks = Atom.family((input: PullInput) =>
  query(
    input,
    (api) =>
      api.pullRequests.readProjectPullChecks({
        params: { projectId: input.projectId, number: input.number },
      }),
    (answer) => answer.kind !== 'available' || answer.number === input.number,
    true,
  ).pipe(retainRead),
);
export const readProjectPullRequests = Atom.family((input: ProjectInput) =>
  query(
    input,
    (api) =>
      api.pullRequests.listProjectPullRequests({
        params: { projectId: input.projectId },
      }),
    undefined,
    true,
  ),
);
export const readProjectGitHubAccount = Atom.family((input: ProjectInput) =>
  query(input, (api) =>
    api.pullRequests.readProjectGitHubAccount({
      params: { projectId: input.projectId },
    }),
  ).pipe(retainRead),
);
const readProjectCheckLog = Atom.family(
  (
    input: PullInput & {
      jobId: number;
      from?: string | undefined;
      to?: string | undefined;
    },
  ) =>
    clientRuntime(input.connection)
      .atom(
        requestApi(input.connection, (api) =>
          api.pullRequests.readProjectCheckLog({
            params: {
              projectId: input.projectId,
              number: input.number,
              jobId: input.jobId,
            },
            query: { from: input.from, to: input.to },
          }),
        ),
      )
      .pipe(Atom.setIdleTTL(0)),
);

type CheckLogInput = PullInput & {
  jobId: number;
  from: string | undefined;
  to: string | undefined;
};

export type CheckLog =
  | { readonly kind: 'reading' }
  | {
      readonly kind: 'unavailable';
      readonly reason: string;
      readonly retry: boolean;
    }
  | {
      readonly kind: 'available';
      readonly excerpt: Extract<
        ReadCheckLogResponse,
        { kind: 'available' }
      >['excerpt'];
      readonly text: string;
    };

const checkLogKey = (input: CheckLogInput): CheckLogInput => ({
  connection: input.connection,
  projectId: input.projectId,
  number: input.number,
  jobId: input.jobId,
  from: input.from,
  to: input.to,
});

export const checkLog = Atom.family((input: CheckLogInput) =>
  Atom.readable((get): CheckLog => {
    const result = get(readProjectCheckLog(checkLogKey(input)));
    const read = Option.getOrUndefined(AsyncResult.value(result));
    if (read?.kind === 'available')
      return {
        kind: 'available',
        excerpt: read.excerpt,
        text: read.excerpt.lines.map((line) => line.text).join('\n'),
      };
    if (read)
      return {
        kind: 'unavailable',
        reason: checkLogUnavailable(read.reason),
        retry: false,
      };
    if (AsyncResult.isFailure(result))
      return {
        kind: 'unavailable',
        reason: 'The log could not be read.',
        retry: true,
      };
    return { kind: 'reading' };
  }),
);

export const readCheckLogAgain = Atom.family((input: CheckLogInput) =>
  Atom.fnSync((_: void, get) =>
    get.refresh(readProjectCheckLog(checkLogKey(input))),
  ),
);

export const pullRequestBaseOf = Atom.family(
  (input: ProjectInput & { branch: string | undefined }) =>
    Atom.readable((get) => {
      const pulls = Option.getOrUndefined(
        AsyncResult.value(
          get(
            readProjectPullRequests({
              connection: input.connection,
              projectId: input.projectId,
            }),
          ),
        ),
      );
      return pullRequestBase(
        pulls?.kind === 'available' ? pulls.pullRequests : undefined,
        input.branch,
      );
    }),
);
