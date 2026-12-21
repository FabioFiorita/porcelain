import type * as React from 'react';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription as ShadcnItemDescription,
  ItemFooter,
  ItemMedia,
  ItemTitle as ShadcnItemTitle,
} from '@/components/ui/shadcn/item';
import { cn } from '@/shared/lib/utils';

function ItemTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <ShadcnItemTitle
      className={cn(
        'line-clamp-none max-w-full min-w-0 wrap-anywhere',
        className,
      )}
      {...props}
    />
  );
}

function ItemDescription({ className, ...props }: React.ComponentProps<'p'>) {
  return (
    <ShadcnItemDescription
      className={cn('wrap-anywhere', className)}
      {...props}
    />
  );
}

export {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemMedia,
  ItemTitle,
};
