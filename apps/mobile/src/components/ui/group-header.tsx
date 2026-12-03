import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from './text';

const variants = {
  list: {
    row: 'min-h-9 px-4 pb-1.5 pt-3',
    withAction: 'min-h-9 pl-4 pr-2 pt-1.5',
    tone: 'muted',
  },
  section: { row: 'min-h-6 pb-2', withAction: 'min-h-6 pb-2', tone: 'default' },
} as const;

export function GroupHeader({
  label,
  count,
  variant = 'list',
  action,
}: {
  label: string;
  count?: number | undefined;
  variant?: keyof typeof variants;
  action?: ReactNode;
}) {
  const title = (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${label}${count === undefined ? '' : ` · ${count}`}`}
      className={
        action === undefined
          ? `flex-row items-end gap-2 ${variants[variant].row}`
          : 'min-w-0 flex-1 flex-row items-center gap-2'
      }
    >
      <Text
        accessible={false}
        variant="secondary"
        weight="medium"
        tone={variants[variant].tone}
        className="flex-1"
      >
        {label}
      </Text>
      {count === undefined ? null : (
        <Text accessible={false} variant="secondary" tone="muted">
          {count}
        </Text>
      )}
    </View>
  );
  if (action === undefined) return title;
  return (
    <View
      className={`flex-row items-center gap-2 ${variants[variant].withAction}`}
    >
      {title}
      {action}
    </View>
  );
}
