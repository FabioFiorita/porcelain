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
      hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }}
      onPress={onPress}
      className="shrink-0 active:opacity-50"
    >
      {children}
    </Pressable>
  );
}
