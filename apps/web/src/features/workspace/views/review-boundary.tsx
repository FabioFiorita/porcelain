import { Component, type ReactNode } from 'react';
import { Loading } from '@/shared/views/loading';
import { StateFailure, StateNotice } from '@/shared/views/state-notice';
import { readFailureMessage } from '@porcelain/client/changes/rules';
import { documentSubject, parseEntry } from '../rules/documents';
import { useRetryReview } from '../commands/read-retry';
import type { Connection } from '@/shared/workspace/connection';
import type { ReviewScope } from '@porcelain/client/changes/rules';

class ReviewErrorBoundary extends Component<
  {
    children: ReactNode;
    subject: string;
    reset: (show: () => void) => void;
  },
  { error: unknown }
> {
  override state = { error: null };
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  override render() {
    const error: unknown = this.state.error;
    if (error instanceof Error && error.name === 'CommitNotFoundError')
      return <StateNotice message="This commit is not in this repository." />;
    if (error)
      return (
        <StateFailure
          description={readFailureMessage(error, this.props.subject)}
          onRetry={() => this.props.reset(() => this.setState({ error: null }))}
        />
      );
    return this.props.children;
  }
}
export function ReviewBoundary({
  children,
  connection,
  scope,
  pending,
  ready = false,
  documentKey,
}: {
  children: ReactNode;
  connection: Connection;
  scope: ReviewScope;
  pending: ReactNode;
  ready?: boolean;
  documentKey?: string | undefined;
}) {
  const reset = useRetryReview(connection, scope);
  return (
    <Loading id={documentKey ?? 'review'} pending={pending} ready={ready}>
      <ReviewErrorBoundary
        key={documentKey}
        subject={documentSubject(parseEntry(documentKey))}
        reset={reset}
      >
        {children}
      </ReviewErrorBoundary>
    </Loading>
  );
}
