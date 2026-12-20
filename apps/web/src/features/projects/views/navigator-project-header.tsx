import type { DragEvent, ReactNode } from 'react';
import { ChevronDownIcon } from 'lucide-react';
import { CollapsibleTrigger } from '@/components/ui/collapsible';
import { TruncatedText } from '@/shared/views/truncated-text';
import { cn } from '@/shared/lib/utils';
import { summaryReveal } from './navigator-worktree-row';

export function NavigatorProjectHeader({
  name,
  identity,
  label,
  expanded,
  summary,
  actions,
  drag,
}: {
  name: string;
  identity: string;
  label: string;
  expanded: boolean;
  summary: { changes: number; failing: boolean } | undefined;
  actions: ReactNode;
  drag: {
    draggable: boolean;
    onDragStart: (event: DragEvent<HTMLElement>) => void;
    onDragEnd: () => void;
  };
}) {
  const shown = !expanded && summary;
  const description = shown
    ? [
        summary.changes > 0
          ? `${summary.changes} uncommitted ${summary.changes === 1 ? 'file' : 'files'}`
          : undefined,
        summary.failing ? 'Checks failed' : undefined,
      ]
        .filter(Boolean)
        .join(', ')
    : '';
  return (
    <div className="group/heading relative" {...drag}>
      <TruncatedText
        text={identity}
        disclose="always"
        renderTrigger={(_label, clip) => (
          <CollapsibleTrigger
            aria-label={`${expanded ? 'Collapse' : 'Expand'} ${label}`}
            aria-description={description || undefined}
            className="flex h-8 w-full min-w-0 cursor-pointer items-center gap-2 rounded-md pr-2 pl-2 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            {clip(name, 'flex-1 text-ui font-semibold text-foreground')}
            <span
              className={cn(
                'flex min-w-5 shrink-0 items-center justify-end gap-1 text-2xs text-muted-foreground tabular-nums',
                summaryReveal,
              )}
            >
              {shown && summary.changes > 0 && (
                <>
                  <span
                    aria-hidden="true"
                    className="size-1.25 rounded-full bg-warn"
                  />
                  {summary.changes}
                </>
              )}
              {shown && summary.failing && (
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-del-fg"
                />
              )}
            </span>
            <ChevronDownIcon
              aria-hidden="true"
              className={cn(
                'size-3 shrink-0 text-muted-foreground transition-transform',
                !expanded && '-rotate-90',
              )}
            />
          </CollapsibleTrigger>
        )}
      />
      <span className="absolute inset-y-0 right-7 flex items-center">
        {actions}
      </span>
    </div>
  );
}
