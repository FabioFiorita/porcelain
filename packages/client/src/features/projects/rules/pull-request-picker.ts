import type {
  ListPullRequestsResponse,
  ReadPullRequestResponse,
} from '@porcelain/contracts/projects';
import { githubUnavailable } from './pull-request.ts';

type ListedPullRequest = Extract<
  ListPullRequestsResponse,
  { kind: 'available' }
>['pullRequests'][number];

export type PullRequestPicker = {
  readonly pullRequests: readonly ListedPullRequest[];
  readonly reading: boolean;
  readonly waiting: boolean;
  readonly problem: string | undefined;
  readonly status: string | undefined;
  readonly empty: string | undefined;
};

type Read<A> = {
  readonly answer: A | undefined;
  readonly failed: boolean;
  readonly waiting: boolean;
};

export function typedPullRequestNumber(query: string): number | undefined {
  const digits = /^\s*#?([1-9]\d{0,8})\s*$/.exec(query)?.[1];
  return digits === undefined ? undefined : Number(digits);
}

function openPullRequests(list: ListPullRequestsResponse | undefined) {
  return list?.kind === 'available'
    ? list.pullRequests.filter((pull) => pull.state === 'open')
    : [];
}

function unlistedOpenCount(list: ListPullRequestsResponse | undefined) {
  return list?.kind === 'available' && list.openCount !== undefined
    ? Math.max(0, list.openCount - openPullRequests(list).length)
    : 0;
}

export function openPullRequestTotal(
  list: ListPullRequestsResponse | undefined,
  previous: number | undefined,
) {
  if (list?.kind === 'available')
    return openPullRequests(list).length + unlistedOpenCount(list);
  return list?.reason === 'not-github' ? 0 : (previous ?? 0);
}

export function pullRequestToLookUp(
  list: ListPullRequestsResponse | undefined,
  typed: number | undefined,
): number | undefined {
  if (typed === undefined || list?.kind === 'unavailable') return undefined;
  if (!list) return typed;
  const listed = list.pullRequests.some((pull) => pull.number === typed);
  return listed || unlistedOpenCount(list) === 0 ? undefined : typed;
}

function numberStatus(
  number: number,
  pull: Pick<ListedPullRequest, 'state'> | undefined,
  lookup: Read<ReadPullRequestResponse> | undefined,
): string | undefined {
  if (pull)
    return pull.state === 'open'
      ? undefined
      : `#${number} is already ${pull.state}.`;
  if (!lookup || lookup.failed) return undefined;
  if (!lookup.answer) return `Looking for #${number}`;
  if (lookup.answer.kind === 'available') return undefined;
  return lookup.answer.reason === 'pull-request-not-found'
    ? `There is no pull request #${number}.`
    : githubUnavailable(lookup.answer.reason).description;
}

function listProblem(list: Read<ListPullRequestsResponse>) {
  if (list.answer?.kind === 'unavailable')
    return githubUnavailable(list.answer.reason).description;
  return list.failed ? 'Pull requests could not be read.' : undefined;
}

export function pullRequestPickerView(input: {
  readonly list: Read<ListPullRequestsResponse>;
  readonly typed: number | undefined;
  readonly lookup: Read<ReadPullRequestResponse> | undefined;
}): PullRequestPicker {
  const { list, typed, lookup } = input;
  const open = openPullRequests(list.answer);
  const found =
    lookup?.answer?.kind === 'available'
      ? lookup.answer.pullRequest
      : undefined;
  const pull =
    found ??
    (list.answer?.kind === 'available'
      ? list.answer.pullRequests.find((entry) => entry.number === typed)
      : undefined);
  const ofNumber =
    typed === undefined ? undefined : numberStatus(typed, pull, lookup);
  const unlisted = unlistedOpenCount(list.answer);
  const shown = open.length.toLocaleString('en-US');
  const total = (open.length + unlisted).toLocaleString('en-US');
  const cut =
    unlisted === 0
      ? undefined
      : `Showing ${shown} of ${total}, the latest updated first. Type a number to find any other.`;
  const lookupFailed = lookup?.failed
    ? `#${typed} could not be read.`
    : undefined;
  const empty =
    open.length === 0 ? 'No open pull requests' : 'No matching pull request';
  const settled = list.answer?.kind === 'available' && ofNumber === undefined;
  return {
    pullRequests:
      pull?.state === 'open'
        ? [pull, ...open.filter((entry) => entry.number !== pull.number)]
        : open,
    reading: !list.answer && !list.failed,
    waiting: list.waiting || lookup?.waiting === true,
    problem: listProblem(list) ?? lookupFailed,
    status: ofNumber ?? cut,
    empty: settled ? empty : undefined,
  };
}
