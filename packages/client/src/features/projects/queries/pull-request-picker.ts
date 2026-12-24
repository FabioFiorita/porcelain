import { Effect, Option } from 'effect';
import { AsyncResult, Atom } from 'effect/reactivity';
import type { RuntimeConnection } from '../../../shared/api/connection.ts';
import { requestApi } from '../../../shared/api/client.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';
import {
  openPullRequestTotal,
  pullRequestPickerView,
  pullRequestToLookUp,
  type PullRequestPicker,
} from '../rules/pull-request-picker.ts';
import { readProjectPullRequests } from './pull-requests.ts';

const TYPING_PAUSE = '400 millis';

type PickerInput = {
  readonly connection: RuntimeConnection;
  readonly projectId: string;
  readonly number: number | undefined;
};

const lookUpPullRequest = Atom.family(
  (input: PickerInput & { readonly number: number }) =>
    clientRuntime(input.connection)
      .atom(
        Effect.sleep(TYPING_PAUSE).pipe(
          Effect.andThen(
            requestApi(input.connection, (api) =>
              api.pullRequests.readProjectPullRequest({
                params: { projectId: input.projectId, number: input.number },
              }),
            ),
          ),
        ),
      )
      .pipe(Atom.setIdleTTL(0)),
);

const readView = <A, E>(result: AsyncResult.AsyncResult<A, E>) => ({
  answer: Option.getOrUndefined(AsyncResult.value(result)),
  failed: AsyncResult.isFailure(result),
  waiting: result.waiting,
});

const listOf = ({ connection, projectId }: PickerInput) =>
  readProjectPullRequests({ connection, projectId });

export const openPullRequestCount = Atom.family(
  (input: Omit<PickerInput, 'number'>) =>
    Atom.readable((get) =>
      openPullRequestTotal(
        readView(get(readProjectPullRequests(input))).answer,
        Option.getOrUndefined(get.self<number>()),
      ),
    ).pipe(Atom.setIdleTTL(0)),
);

export const pullRequestPicker = Atom.family((input: PickerInput) =>
  Atom.readable((get): PullRequestPicker => {
    const list = readView(get(listOf(input)));
    const number = pullRequestToLookUp(list.answer, input.number);
    return pullRequestPickerView({
      list,
      typed: input.number,
      lookup:
        number === undefined
          ? undefined
          : readView(get(lookUpPullRequest({ ...input, number }))),
    });
  }).pipe(Atom.setIdleTTL(0)),
);

export const readPullRequestPickerAgain = Atom.family((input: PickerInput) =>
  Atom.fnSync((_: void, get) => {
    get.refresh(listOf(input));
    const number = pullRequestToLookUp(
      readView(get(listOf(input))).answer,
      input.number,
    );
    if (number !== undefined)
      get.refresh(lookUpPullRequest({ ...input, number }));
  }),
);
