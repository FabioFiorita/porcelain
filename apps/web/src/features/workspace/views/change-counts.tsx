import { cn } from '@/shared/lib/utils';
import type { LineCounts } from '../adapters/code-entries';

export function ChangeCounts({
  counts: { additions, deletions },
  className,
}: {
  counts: LineCounts;
  className?: string;
}) {
  if (additions === 0 && deletions === 0) return null;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 gap-1.5 font-mono text-caption leading-4 font-medium tabular-nums',
        className,
      )}
    >
      {additions > 0 && <span className="text-add-fg">+{additions}</span>}
      {deletions > 0 && <span className="text-del-fg">−{deletions}</span>}
    </span>
  );
}
