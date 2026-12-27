import { memo, type ReactNode } from 'react';
import { ChevronRightIcon } from 'lucide-react';
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible';
import { cn } from '@/shared/lib/utils';

export function FoldIcon({
  open,
  className,
}: {
  open: boolean;
  className?: string;
}) {
  return (
    <ChevronRightIcon
      aria-hidden="true"
      className={cn(
        'shrink-0 transition-transform duration-base',
        open && 'rotate-90',
        className,
      )}
    />
  );
}

type FoldProps = { open: boolean; children: ReactNode };

const KeptWhileClosing = memo(
  ({ children }: FoldProps) => children,
  (_, next) => !next.open,
);

export function FoldContent({ open, children }: FoldProps) {
  return (
    <CollapsibleContent>
      <KeptWhileClosing open={open}>{children}</KeptWhileClosing>
    </CollapsibleContent>
  );
}

export function Fold({ open, children }: FoldProps) {
  return (
    <Collapsible open={open}>
      <FoldContent open={open}>{children}</FoldContent>
    </Collapsible>
  );
}
