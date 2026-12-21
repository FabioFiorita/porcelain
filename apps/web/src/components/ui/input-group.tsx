import type * as React from 'react';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton as ShadcnInputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from '@/components/ui/shadcn/input-group';
import { porcelainButtonClasses } from '@/components/ui/button';
import { cn } from '@/shared/lib/utils';

function InputGroupButton({
  className,
  variant = 'ghost',
  size = 'xs',
  ...props
}: React.ComponentProps<typeof ShadcnInputGroupButton>) {
  return (
    <ShadcnInputGroupButton
      variant={variant}
      size={size}
      className={cn(
        porcelainButtonClasses(variant ?? 'ghost', size ?? 'xs'),
        className,
      )}
      {...props}
    />
  );
}

export {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
};
