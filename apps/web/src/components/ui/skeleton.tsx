import type { ComponentProps } from 'react';
import { cn } from '@/shared/lib/utils';

export function Skeleton({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      data-slot="skeleton"
      className={cn('block h-2 shrink-0 rounded-sm bg-foreground/8', className)}
      {...props}
    />
  );
}
