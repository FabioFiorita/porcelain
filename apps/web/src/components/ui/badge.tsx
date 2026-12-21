import type * as React from 'react';
import {
  mergeProps,
  renderElement,
  type RenderProp,
} from '@ui-sdk/react/primitive';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/shared/lib/utils';

const badgeVariants = cva(
  'group/badge inline-flex h-5 w-fit max-w-full shrink-0 items-center justify-center-safe gap-1 overflow-hidden rounded-full border border-transparent px-2 py-0.5 text-[0.625rem] font-medium whitespace-nowrap transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-2.5!',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground [a]:hover:bg-primary/80',
        secondary:
          'bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80',
        destructive:
          'bg-destructive/10 text-destructive focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:focus-visible:ring-destructive/40 [a]:hover:bg-destructive/20',
        outline:
          'border-border bg-input/20 text-foreground dark:bg-input/30 [a]:hover:bg-muted [a]:hover:text-muted-foreground',
        ghost:
          'hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50',
        link: 'text-primary underline-offset-4 hover:underline',
        warn: 'border-warn-border bg-warn-soft text-warn [a]:hover:bg-warn-soft/80',
        brand: 'bg-brand text-brand-foreground [a]:hover:bg-brand/80',
        'brand-soft': 'bg-brand-soft text-brand [a]:hover:bg-brand-soft/80',
        open: 'bg-add-bg text-add-fg [a]:hover:bg-add-bg/80',
        draft: 'bg-muted text-muted-foreground [a]:hover:bg-muted/80',
        merged: 'bg-brand-soft text-brand [a]:hover:bg-brand-soft/80',
        closed: 'bg-del-bg text-del-fg [a]:hover:bg-del-bg/80',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

function Badge({
  className,
  variant = 'default',
  render,
  ...props
}: React.ComponentProps<'span'> & { render?: RenderProp } & VariantProps<
    typeof badgeVariants
  >) {
  return renderElement(
    'span',
    mergeProps(
      { 'data-slot': 'badge', 'data-variant': variant },
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props,
    ),
    render,
  );
}

export { Badge };
