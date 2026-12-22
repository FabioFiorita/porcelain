import * as React from 'react';
import * as TabsPrimitive from '@ui-sdk/react/tabs';
import { cn } from '@/shared/lib/utils';

function Tour({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Tabs<string>>) {
  return (
    <TabsPrimitive.Tabs
      activation="automatic"
      loop={false}
      className={cn('flex flex-col', className)}
      {...props}
    />
  );
}

function TourStops({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.TabsList>) {
  return (
    <TabsPrimitive.TabsList
      className={cn('flex min-w-0 flex-1 gap-1', className)}
      {...props}
    />
  );
}

function TourStop({
  className,
  reached,
  asks = false,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.TabsTab> & {
  reached: boolean;
  asks?: boolean;
}) {
  return (
    <TabsPrimitive.TabsTab
      data-reached={reached ? '' : undefined}
      data-asks={asks ? '' : undefined}
      className={cn(
        'group/stop flex h-6 min-w-2 flex-1 cursor-pointer items-center rounded-sm focus-visible:outline-2 focus-visible:outline-ring',
        'before:h-1 before:w-full before:rounded-full before:bg-muted-foreground/25 before:transition-all hover:before:h-2 data-reached:before:bg-foreground/45 data-asks:before:bg-warn/40 data-reached:data-asks:before:bg-warn/70 data-[selected]:before:h-2 data-[selected]:before:bg-foreground data-[selected]:data-asks:before:bg-warn',
        className,
      )}
      {...props}
    />
  );
}

function TourScreen({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.TabsPanel>) {
  return (
    <TabsPrimitive.TabsPanel
      className={cn('min-w-0 outline-none', className)}
      {...props}
    />
  );
}

export { Tour, TourScreen, TourStop, TourStops };
