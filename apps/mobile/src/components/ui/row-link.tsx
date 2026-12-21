import type { ReactNode } from 'react';
import { Pressable } from 'react-native';

export function RowLink({
  accessibilityLabel,
  disabled = false,
  onPress,
  children,
}: {
  accessibilityLabel: string;
  disabled?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="-my-2 min-h-11 min-w-11 shrink-0 items-end justify-center self-stretch active:opacity-50"
    >
      {children}
    </Pressable>
  );
}
