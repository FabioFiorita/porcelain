import type { ReactNode } from 'react';
import { Pressable } from 'react-native';

export function InlineLink({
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
      className="-mt-5 -mb-2 min-h-11 min-w-11 shrink-0 items-start justify-end pb-2 active:opacity-50"
    >
      {children}
    </Pressable>
  );
}
