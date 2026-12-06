import * as React from 'react';
import {
  Avatar as AvatarRoot,
  AvatarFallback as AvatarFallbackPrimitive,
  AvatarImage as AvatarImagePrimitive,
} from '@ui-sdk/react/avatar';
import { cn } from '@/shared/lib/utils';

function Avatar({
  className,
  size = 'default',
  ...props
}: Omit<React.ComponentProps<typeof AvatarRoot>, 'className'> & {
  className?: string | undefined;
  size?: 'default' | 'sm' | 'lg';
}) {
  return (
    <AvatarRoot
      data-slot="avatar"
      data-size={size}
      className={cn(
        'group/avatar relative flex size-8 shrink-0 rounded-full select-none after:absolute after:inset-0 after:rounded-full after:border after:border-border after:mix-blend-darken data-[size=lg]:size-10 data-[size=sm]:size-6 dark:after:mix-blend-lighten',
        className,
      )}
      {...props}
    />
  );
}

function AvatarImage({
  className,
  ...props
}: Omit<React.ComponentProps<typeof AvatarImagePrimitive>, 'className'> & {
  className?: string | undefined;
}) {
  return (
    <AvatarImagePrimitive
      data-slot="avatar-image"
      className={cn(
        'aspect-square size-full rounded-full object-cover',
        className,
      )}
      {...props}
    />
  );
}

function AvatarFallback({
  className,
  ...props
}: Omit<React.ComponentProps<typeof AvatarFallbackPrimitive>, 'className'> & {
  className?: string | undefined;
}) {
  return (
    <AvatarFallbackPrimitive
      data-slot="avatar-fallback"
      className={cn(
        'flex size-full items-center justify-center rounded-full bg-muted text-sm text-muted-foreground group-data-[size=sm]/avatar:text-xs',
        className,
      )}
      {...props}
    />
  );
}

export { Avatar, AvatarImage, AvatarFallback };
