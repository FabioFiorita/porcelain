import { useOptionalSidebar } from '@/components/ui/sidebar';
import { WorkspaceFramePending } from '@/features/workspace/index';
import { PendingFileRows, PendingShape } from '@/shared/views/pending-shapes';
import { cn } from '@/shared/lib/utils';

export function WorkspacePending() {
  const navigatorOpen = useOptionalSidebar()?.open ?? true;
  return (
    <div
      className={cn(
        'relative flex h-svh w-full bg-frame p-2 max-md:p-0',
        !navigatorOpen && 'desktop-workspace-without-navigator',
      )}
    >
      {navigatorOpen && (
        <PendingShape
          label="Opening Porcelain"
          className="hidden w-64 shrink-0 px-2 pt-24 md:block"
        >
          <PendingFileRows count={12} />
        </PendingShape>
      )}
      <WorkspaceFramePending panel={false} />
    </div>
  );
}
