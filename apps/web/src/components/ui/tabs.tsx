import type * as React from 'react';
import {
  Tabs as ShadcnTabs,
  TabsContent as ShadcnTabsContent,
  TabsList,
  TabsTrigger as ShadcnTabsTrigger,
} from '@/components/ui/shadcn/tabs';
import { cn } from '@/shared/lib/utils';

function Tabs({
  activation = 'manual',
  ...props
}: React.ComponentProps<typeof ShadcnTabs>) {
  return <ShadcnTabs activation={activation} {...props} />;
}

function TabsTrigger({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ShadcnTabsTrigger>, 'className'> & {
  className?: string | undefined;
}) {
  return (
    <ShadcnTabsTrigger
      className={cn('text-muted-foreground', className)}
      {...props}
    />
  );
}

function TabsContent(props: React.ComponentProps<typeof ShadcnTabsContent>) {
  return <ShadcnTabsContent tabIndex={0} {...props} />;
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
