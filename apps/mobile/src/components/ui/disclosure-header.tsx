import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { hitHeight } from './hit-target';
import { Icon } from './icon';
import { usePressRipple } from './press-ripple';
import { Text } from './text';

export function DisclosureHeader({
  title,
  detail,
  expanded,
  accessibilityLabel,
  action,
  onToggle,
}: {
  title: string;
  detail?: ReactNode;
  expanded: boolean;
  accessibilityLabel: string;
  action?: ReactNode;
  onToggle: () => void;
}) {
  const ripple = usePressRipple('bounded');
  return (
    <View className="flex-row items-center pr-3">
      <Pressable
        {...(ripple ? { android_ripple: ripple } : {})}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ expanded }}
        onPress={onToggle}
        className={`${hitHeight} min-w-0 flex-1 flex-row items-center gap-2 rounded-md pr-1 pl-3 active:bg-accent`}
      >
        <Text
          variant="body"
          weight="semibold"
          numberOfLines={1}
          className="w-0 min-w-0 flex-1"
        >
          {title}
        </Text>
        {detail}
        <Icon name={expanded ? 'down' : 'chevron'} tone="muted" size="small" />
      </Pressable>
      {action}
    </View>
  );
}
