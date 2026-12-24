import type { ReactNode } from 'react';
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

export function Fold({
  open,
  className,
  children,
}: {
  open: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Collapsible open={open}>
      <CollapsibleContent className={cn(className)}>
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}
