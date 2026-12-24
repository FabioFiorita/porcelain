import type { ReactNode } from 'react';
import {
  pullRequestPageProblem,
  type PullRequestRead,
} from '@porcelain/client/projects/rules';
import { ErrorState } from '../../../components/ui/error-state';
import { Spinner } from '../../../components/ui/spinner';
import {
  usePullRequestPage,
  type PullRequestRef,
} from '../queries/pull-request';

export type AvailablePullRequest = Extract<
  PullRequestRead,
  { kind: 'available' }
>['pullRequest'];

export function PullRequestReadState({
  target,
  children,
}: {
  target: PullRequestRef;
  children: (
    pull: AvailablePullRequest,
    page: Pick<
      ReturnType<typeof usePullRequestPage>,
      'problem' | 'reading' | 'refresh' | 'reviewable'
    >,
  ) => ReactNode;
}) {
  const { pull, ...page } = usePullRequestPage(target);
  if (pull) return children(pull, page);
  if (!page.problem) return <Spinner />;
  return (
    <ErrorState
      message={pullRequestPageProblem(page.problem)}
      retry={{
        label: 'Read pull request again',
        onPress: page.refresh,
        pending: page.reading,
      }}
    />
  );
}
