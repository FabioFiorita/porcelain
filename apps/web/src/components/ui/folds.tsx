import * as React from 'react';
import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from '@ui-sdk/react/accordion';
import { ChevronDownIcon } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

function Folds({
  className,
  ...props
}: React.ComponentProps<typeof Accordion>) {
  return (
    <Accordion className={cn('flex flex-wrap gap-2', className)} {...props} />
  );
}

function Fold({
  value,
  label,
  warns = false,
  children,
}: {
  value: string;
  label: React.ReactNode;
  warns?: boolean;
  children: React.ReactNode;
}) {
  return (
    <AccordionItem value={value} className="contents">
      <AccordionHeader render={<h3 />} className="flex max-w-full">
        <AccordionTrigger
          className={cn(
            'group/fold flex min-h-7 items-center gap-1.5 rounded-full border bg-card py-0.5 pr-2 pl-3 text-left text-caption font-medium text-foreground-2 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring aria-expanded:bg-muted aria-expanded:text-foreground',
            warns &&
              'border-warn-border text-warn hover:text-warn aria-expanded:text-warn',
          )}
        >
          <span className="min-w-0">{label}</span>
          <ChevronDownIcon
            aria-hidden
            className="size-3.5 shrink-0 opacity-60 transition-transform group-aria-expanded/fold:rotate-180"
          />
        </AccordionTrigger>
      </AccordionHeader>
      <AccordionPanel className="order-last basis-full">
        <div className="max-w-reading rounded-lg bg-muted/50 px-4 py-3 text-prose text-pretty text-foreground-2">
          {children}
        </div>
      </AccordionPanel>
    </AccordionItem>
  );
}

export { Fold, Folds };
