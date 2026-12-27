import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import {
  PendingCodeCard,
  PendingCodeLines,
  PendingCommitRows,
  PendingFileRows,
  PendingShape,
  PendingText,
} from '@/shared/views/pending-shapes';
import type { Surface } from '@/shared/workspace/search';
import { CODE_GUTTERS } from '../rules/code-gutters';
import type { DocumentRef } from '../rules/documents';
import { FileHeading } from './file-heading';

export function FilePending({
  path,
  label = 'Loading file',
}: {
  path: string;
  label?: string;
}) {
  return (
    <div aria-busy="true" className="flex min-h-0 flex-1 flex-col">
      <FileHeading path={path} />
      <PendingShape label={label} className="flex-1 pt-2">
        <PendingCodeLines count={28} />
      </PendingShape>
    </div>
  );
}

export function PullRequestPending({ number }: { number: number }) {
  return (
    <PendingShape
      label="Reading the pull request"
      className="@container/pr flex-1"
    >
      <div className="mx-auto w-full max-w-280 px-4 pt-9 text-ui @min-3xl/pr:px-7">
        <p className="h-5.5 leading-5.5 font-medium text-muted-foreground">
          Pull request
        </p>
        <div className="mt-3 flex h-10 items-center gap-3 text-4xl leading-10 font-semibold tracking-pr-title">
          <span className="text-title-dim tabular-nums">#{number}</span>
          <Skeleton className="h-6 w-1/2" />
        </div>
        <div className="mt-3.5 flex h-6 items-center gap-5">
          <Skeleton className="h-5 w-16" />
          <Skeleton className="w-24" />
          <Skeleton className="w-48" />
        </div>
        <div className="mt-10">
          <PendingText lines={[22, 0, 88, 94, 71, 0, 90, 82, 46]} />
        </div>
      </div>
    </PendingShape>
  );
}

export function CodePending({ label }: { label: string }) {
  return (
    <PendingShape
      label={label}
      className={cn('flex w-full flex-1 flex-col gap-5 py-4', CODE_GUTTERS)}
    >
      <PendingCodeCard lines={18} />
      <PendingCodeCard lines={12} />
    </PendingShape>
  );
}

export function PilesPending({ label }: { label: string }) {
  return (
    <PendingShape
      label={label}
      className={cn('flex w-full flex-1 flex-col gap-6 py-6', CODE_GUTTERS)}
    >
      <PendingText lines={[52, 38]} />
      <PendingFileRows count={12} />
    </PendingShape>
  );
}

export function ReviewPending({
  title,
  label = 'Loading review',
}: {
  title?: string | undefined;
  label?: string;
}) {
  return (
    <PendingShape
      label={label}
      className={cn('flex w-full flex-1 flex-col gap-5 py-4', CODE_GUTTERS)}
    >
      {title ? (
        <div className="flex flex-col gap-3">
          <p className="max-w-reading text-section font-semibold text-pretty">
            {title.replace(/\.$/, '')}
          </p>
          <div className="max-w-reading">
            <PendingText lines={[96, 88, 41]} />
          </div>
        </div>
      ) : (
        <div className="flex h-13 items-center rounded-lg border bg-muted/50 px-4">
          <Skeleton className="h-2.5 w-56" />
        </div>
      )}
      <PendingCodeCard lines={18} />
      <PendingCodeCard lines={12} />
    </PendingShape>
  );
}

export function DocumentPending({
  document,
  walkthroughTitle,
}: {
  document: DocumentRef | null;
  walkthroughTitle?: string | undefined;
}) {
  switch (document?.kind) {
    case 'pull-request':
      return <PullRequestPending number={document.number} />;
    case 'file':
      return <FilePending path={document.path} />;
    case 'change':
    case 'branch-file':
      return <FilePending path={document.path} label="Loading review" />;
    case 'piles':
      return <PilesPending label="Loading review" />;
    case 'graph':
    case 'timeline':
      return (
        <PendingShape label="Loading review" className="flex-1 p-3">
          <PendingCommitRows count={14} />
        </PendingShape>
      );
    case 'review':
    case undefined:
      return <ReviewPending title={walkthroughTitle} />;
    default:
      return <CodePending label="Loading review" />;
  }
}

export function SurfacePending({ surface }: { surface: Surface }) {
  if (surface === 'history')
    return (
      <PendingShape label="Loading review" className="flex-1">
        <div className="flex h-15 flex-col justify-center gap-2 border-b px-3.5">
          <Skeleton className="w-36" />
          <Skeleton className="w-24" />
        </div>
        <div className="px-2 pt-2">
          <PendingField />
          <div className="mt-2">
            <PendingCommitRows count={14} />
          </div>
        </div>
      </PendingShape>
    );
  return (
    <PendingShape label="Loading review" className="flex-1 px-2 pt-2">
      <PendingField />
      <div className="mt-2">
        <PendingFileRows count={16} />
      </div>
    </PendingShape>
  );
}

function PendingField() {
  return <div className="h-8 rounded-lg border bg-muted/40" />;
}
