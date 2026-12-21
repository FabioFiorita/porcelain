import type * as React from 'react';
import type { VariantProps } from 'class-variance-authority';
import {
  Button as ShadcnButton,
  buttonVariants as shadcnButtonVariants,
} from '@/components/ui/shadcn/button';
import { cn } from '@/shared/lib/utils';

type ShadcnVariants = VariantProps<typeof shadcnButtonVariants>;
type ButtonVariant = NonNullable<ShadcnVariants['variant']>;
type ButtonSize = NonNullable<ShadcnVariants['size']> | 'flush';

function porcelainButtonClasses(variant: ButtonVariant, size: ButtonSize) {
  return cn(
    'focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-solid focus-visible:outline-ring aria-disabled:opacity-50',
    variant === 'outline'
      ? 'focus-visible:border-border'
      : 'focus-visible:border-transparent',
    size === 'flush' &&
      'px-0 has-data-[icon=inline-end]:pr-0 has-data-[icon=inline-start]:pl-0',
  );
}

function buttonVariants({
  variant = 'default',
  size = 'default',
  className,
}: {
  variant?: ButtonVariant | undefined;
  size?: ButtonSize | undefined;
  className?: string | undefined;
} = {}) {
  return cn(
    shadcnButtonVariants({
      variant,
      size: size === 'flush' ? 'sm' : size,
    }),
    porcelainButtonClasses(variant, size),
    className,
  );
}

function Button({
  className,
  variant = 'default',
  size = 'default',
  onClick,
  type,
  disabled,
  ...props
}: Omit<
  React.ComponentProps<typeof ShadcnButton>,
  | 'className'
  | 'onClick'
  | 'children'
  | 'type'
  | 'disabled'
  | 'variant'
  | 'size'
> & {
  className?: string | undefined;
  onClick?: ((event: React.MouseEvent<HTMLElement>) => void) | undefined;
  children?: React.ReactNode;
  type?: 'button' | 'submit' | 'reset' | undefined;
  disabled?: boolean | undefined;
  variant?: ButtonVariant | undefined;
  size?: ButtonSize | undefined;
}) {
  return (
    <ShadcnButton
      variant={variant}
      size={size === 'flush' ? 'sm' : size}
      className={cn(porcelainButtonClasses(variant, size), className)}
      {...(onClick
        ? {
            onClick: (event: React.MouseEvent<HTMLElement>) => {
              onClick(event);
            },
          }
        : {})}
      {...(type ? { type } : {})}
      {...(disabled === undefined ? {} : { disabled })}
      {...props}
    />
  );
}

export { Button, buttonVariants, porcelainButtonClasses };
