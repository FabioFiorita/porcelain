import { ButtonSurface, type ButtonSurfaceProps } from './button-surface';
import type { ComponentProps } from 'react';
import { Icon, type IconName } from './icon';
const glyphTones = {
  filled: 'brandForeground',
  tonal: 'default',
  plain: 'default',
  destructive: 'destructive',
  destructivePlain: 'destructive',
} as const;
export function IconButton({
  icon,
  variant = 'plain',
  size = 'default',
  pending = false,
  tone = glyphTones[variant],
  ...props
}: Omit<ButtonSurfaceProps, 'children' | 'size'> & {
  icon: IconName;
  size?: 'default' | 'sm';
  tone?: ComponentProps<typeof Icon>['tone'];
}) {
  return (
    <ButtonSurface
      {...props}
      variant={variant}
      size={size === 'sm' ? 'iconSm' : 'icon'}
      pending={pending}
    >
      <Icon
        name={icon}
        tone={tone}
        size={size === 'sm' ? 'control' : 'glyph'}
      />
    </ButtonSurface>
  );
}
