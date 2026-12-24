'use client';

import * as React from 'react';
import {
  Radio as RadioPrimitive,
  RadioGroup as RadioGroupPrimitive,
  RadioIndicator,
} from '@ui-sdk/react/radio';
import { cn } from '@/shared/lib/utils';

function RadioGroup<Value extends string>({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive<Value>>) {
  return (
    <RadioGroupPrimitive<Value>
      className={cn('grid gap-3', className)}
      {...props}
    />
  );
}

function Radio({
  className,
  ...props
}: React.ComponentProps<typeof RadioPrimitive>) {
  return (
    <RadioPrimitive
      className={cn(
        'relative flex size-4 shrink-0 items-center justify-center rounded-full border border-control transition-shadow outline-none after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-solid focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30 data-checked:border-primary data-checked:bg-primary dark:data-checked:bg-primary',
        className,
      )}
      {...props}
    >
      <RadioIndicator className="size-1.5 rounded-full bg-primary-foreground" />
    </RadioPrimitive>
  );
}

export { Radio, RadioGroup };
