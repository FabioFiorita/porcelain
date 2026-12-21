import type * as React from 'react';
import type { VariantProps } from 'class-variance-authority';
import {
  Badge as ShadcnBadge,
  type badgeVariants,
} from '@/components/ui/shadcn/badge';
import { cn } from '@/shared/lib/utils';

const toneClasses = {
  warn: 'border-warn-border bg-warn-soft text-warn [a]:hover:bg-warn-soft/80',
  brand: 'bg-brand text-brand-foreground [a]:hover:bg-brand/80',
  'brand-soft': 'bg-brand-soft text-brand [a]:hover:bg-brand-soft/80',
  open: 'bg-add-bg text-add-fg [a]:hover:bg-add-bg/80',
  draft: 'bg-muted text-muted-foreground [a]:hover:bg-muted/80',
  merged: 'bg-brand-soft text-brand [a]:hover:bg-brand-soft/80',
  closed: 'bg-del-bg text-del-fg [a]:hover:bg-del-bg/80',
} as const;

type Tone = keyof typeof toneClasses;
type ShadcnVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>;

function isTone(variant: ShadcnVariant | Tone): variant is Tone {
  return variant in toneClasses;
}

function Badge({
  variant = 'default',
  className,
  ...props
}: Omit<React.ComponentProps<typeof ShadcnBadge>, 'variant' | 'className'> & {
  variant?: ShadcnVariant | Tone | undefined;
  className?: string | undefined;
}) {
  return (
    <ShadcnBadge
      variant={isTone(variant) ? 'default' : variant}
      data-variant={variant}
      className={cn(
        'max-w-full justify-center-safe',
        isTone(variant) && toneClasses[variant],
        className,
      )}
      {...props}
    />
  );
}

export { Badge };
