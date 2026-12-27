import type { ReactNode } from 'react';
import { useAtom, useAtomSet } from '@effect/atom-react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  ArrowDownIcon,
  FileDiffIcon,
  GitBranchIcon,
  GitMergeIcon,
  ListTreeIcon,
} from 'lucide-react';
import { counted } from '@porcelain/client/changes/rules';
import { refLabel } from '@porcelain/client/history/rules';
import { Button } from '@/components/ui/button';
import { useBranchChanges } from '@/features/changes/index';
import {
  BRANCH,
  MERGE_REVIEW,
  mergeSectionFocus,
  ORGANIZED,
  PullRequestHeader,
  PullRequestSections,
  useFilesLeft,
  useMergeReview,
  usePullRequestPage,
  useWalkthroughView,
  type DocumentProps,
  type DocumentRef,
} from '@/features/workspace/index';
import { PendingLine, PendingShape } from '@/shared/views/pending-shapes';
import { StateFailure } from '@/shared/views/state-notice';
import type { useWalkthroughOverview } from '../queries/overview';
import { AgentPage } from './agent-page';
import { StepsSummary } from './steps-summary';

export function WalkthroughOverview({
  document,
  page,
  pull,
}: {
  document: DocumentProps;
  page: ReturnType<typeof useWalkthroughOverview>['page'];
  pull: number | undefined;
}) {
  const { scope, context, base } = document;
  const { show } = useWalkthroughView(scope.worktreeId);
  const branch = Option.getOrUndefined(
    AsyncResult.value(useBranchChanges(scope, context.connection, base).result),
  );
  const files = branch?.files.length ?? 0;
  const inside: DocumentProps = {
    ...document,
    onOpen: (ref, options) => {
      if (ref.kind === 'review') show('steps');
      document.onOpen(ref, options);
    },
  };
  const top = (
    <>
      <WaysToReview
        document={document}
        files={files}
        merges={pull !== undefined}
      />
      {page ? (
        <AgentPage
          key={page.id}
          document={document}
          page={page}
          outdated={branch !== undefined && branch.head.oid !== page.headOid}
          files={files}
        />
      ) : (
        <div className="mt-7">
          <StepsSummary document={document} files={files} />
        </div>
      )}
    </>
  );
  return (
    <div
      data-review-scroll=""
      className="@container/pr h-full min-w-0 overflow-auto"
    >
      <article
        aria-label="Overview"
        className="@container mx-auto w-full max-w-280 min-w-0 px-4 pt-7 pb-12 text-ui @min-3xl/pr:px-7"
      >
        {pull === undefined ? (
          <>
            <header className="min-w-0">
              <h1 className="text-page-title font-semibold wrap-anywhere">
                {branch?.head.branch
                  ? refLabel(branch.head.branch)
                  : 'This worktree'}
              </h1>
              {branch?.base && (
                <p className="mt-1 flex items-center gap-1.5 text-muted-foreground tabular-nums">
                  <GitBranchIcon aria-hidden className="size-3.5" />
                  {`${counted(branch.commits, 'commit')} and ${counted(files, 'file')} since ${refLabel(branch.base.ref)}`}
                </p>
              )}
            </header>
            {top}
          </>
        ) : (
          <OverviewPull document={inside} number={pull} top={top} />
        )}
      </article>
    </div>
  );
}

function OverviewPull({
  document: { scope, context, onOpen },
  number,
  top,
}: {
  document: DocumentProps;
  number: number;
  top: ReactNode;
}) {
  const { projectId, worktreeId } = scope;
  const { pull, problem, refresh, reviewable } = usePullRequestPage(
    context.connection,
    projectId,
    number,
  );
  const [focus, setFocus] = useAtom(mergeSectionFocus);
  return (
    <>
      {pull ? (
        <PullRequestHeader pull={pull} />
      ) : (
        <PendingShape label="Reading the pull request">
          <PendingLine width={24} />
          <PendingLine width={62} />
          <PendingLine width={40} />
        </PendingShape>
      )}
      {top}
      {!pull && problem && (
        <StateFailure
          className="mt-7 px-0"
          description={`Pull request #${number} could not be read.`}
          onRetry={refresh}
        />
      )}
      {pull && (
        <div
          key={focus}
          ref={(sections) => {
            if (focus !== worktreeId || !sections) return;
            sections.scrollIntoView({ block: 'start' });
            queueMicrotask(() => setFocus(undefined));
          }}
          className="mt-10 scroll-mt-4"
        >
          <PullRequestSections
            pull={pull}
            context={context}
            projectId={projectId}
            checkout={{ projectId, worktreeId }}
            onOpen={onOpen}
            onFile={(path) => onOpen({ kind: 'file', path })}
            reviewable={reviewable}
          />
        </div>
      )}
    </>
  );
}

function WaysToReview({
  document: { scope, context, base, onOpen },
  files,
  merges,
}: {
  document: DocumentProps;
  files: number;
  merges: boolean;
}) {
  const focusMerge = useAtomSet(mergeSectionFocus);
  const { review } = useMergeReview(scope, context);
  const left = useFilesLeft(scope, context, base);
  const ways: readonly {
    label: string;
    detail: string;
    icon: typeof FileDiffIcon;
    document: DocumentRef;
  }[] = [
    ...(review
      ? [
          {
            label: 'Merge review',
            detail:
              left === undefined ? '' : `${left.toLocaleString('en')} left`,
            icon: GitMergeIcon,
            document: MERGE_REVIEW,
          },
        ]
      : [
          {
            label: 'Organized diff',
            detail: '',
            icon: ListTreeIcon,
            document: ORGANIZED,
          },
        ]),
    {
      label: 'All branch changes',
      detail: files > 0 ? `${files.toLocaleString('en')} files` : '',
      icon: FileDiffIcon,
      document: BRANCH,
    },
  ];
  return (
    <nav aria-label="Ways to review" className="mt-5 flex flex-wrap gap-2">
      {ways.map(({ label, detail, icon: Icon, document }, index) => (
        <Button
          key={label}
          variant={review && index === 0 ? 'default' : 'outline'}
          onClick={(event) => onOpen(document, { toSide: event.altKey })}
        >
          <Icon data-icon="inline-start" />
          {label}
          {detail && (
            <span className="font-normal tabular-nums opacity-70">
              {` ${detail}`}
            </span>
          )}
        </Button>
      ))}
      {merges && (
        <Button variant="ghost" onClick={() => focusMerge(scope.worktreeId)}>
          <ArrowDownIcon data-icon="inline-start" />
          Merge and checks
        </Button>
      )}
    </nav>
  );
}
