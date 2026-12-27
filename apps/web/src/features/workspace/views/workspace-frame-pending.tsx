import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import type { WorkspaceSearch } from '@/shared/workspace/search';
import { useDesktopReview } from '../adapters/desktop-review';
import { parseEntry } from '../rules/documents';
import { useReviewPanelOpen } from '../store';
import { DocumentPending, SurfacePending } from './document-pending';
import { surfaceNames } from './review-sidebar';

export function WorkspaceFramePending({
  search,
  walkthroughTitle,
  panel = true,
  className,
}: {
  search?: WorkspaceSearch | undefined;
  walkthroughTitle?: string | undefined;
  panel?: boolean;
  className?: string;
}) {
  const { open } = useReviewPanelOpen(walkthroughTitle !== undefined);
  const desktop = useDesktopReview();
  const surface = search?.surface ?? 'changes';
  return (
    <div className={cn('flex min-h-0 min-w-0 flex-1', className)}>
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-paper border bg-card max-md:rounded-none max-md:border-0">
        <TabStripPending />
        <div className="@container/pane flex min-h-0 flex-1 flex-col">
          <DocumentPending
            document={parseEntry(search?.entry)}
            walkthroughTitle={walkthroughTitle}
          />
        </div>
      </div>
      {panel && open && desktop && (
        <div className="ml-2 flex w-80 shrink-0 flex-col overflow-hidden rounded-paper bg-card shadow-paper">
          <p className="flex h-11 shrink-0 items-center border-b pl-4 text-ui leading-5 font-semibold">
            {surfaceNames()[surface]}
          </p>
          <SurfacePending surface={surface} />
        </div>
      )}
      {desktop && <div className="w-11 shrink-0" />}
    </div>
  );
}

export function TabStripPending() {
  return (
    <div
      aria-hidden="true"
      className="flex h-11 shrink-0 items-center border-b px-4"
    >
      <Skeleton className="w-32" />
    </div>
  );
}
