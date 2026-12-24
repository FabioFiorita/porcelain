import type { ReactNode } from 'react';
import {
  Pressable,
  View,
  type PressableProps,
  type ViewProps,
} from 'react-native';
import { hitHeight } from './hit-target';
import { usePressRipple } from './press-ripple';
import { PendingContent } from './pending-content';
import { Text } from './text';
import { itemAccessibilityLabel } from '../../shared/rules/item-label.ts';
const sizes = {
  default: {
    inline: 'gap-3 px-4',
    block: 'py-3',
    oneLine: 'min-h-12',
    twoLine: 'min-h-16',
  },
  compact: {
    inline: 'gap-2.5 px-3',
    block: 'py-2',
    oneLine: hitHeight,
    twoLine: 'min-h-14',
  },
};
export type ItemProps = {
  title: string;
  titleContent?: ReactNode;
  description?: string | undefined;
  titleNumberOfLines?: number;
  titleDecoration?: 'line-through' | undefined;
  descriptionNumberOfLines?: number;
  titleTrailing?: ReactNode;
  detail?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  size?: keyof typeof sizes;
  selected?: boolean;
  highlighted?: boolean;
  selectionTone?: 'brand' | 'neutral';
  disabled?: boolean;
  pending?: boolean;
  onPress?: () => void;
  onLayout?: ViewProps['onLayout'];
  onLongPress?: () => void;
  accessibilityLabel?: string;
  accessibilityActions?: PressableProps['accessibilityActions'];
  onAccessibilityAction?: PressableProps['onAccessibilityAction'];
  testID?: string;
};
export function Item({
  title,
  titleContent,
  description,
  titleNumberOfLines,
  titleDecoration,
  descriptionNumberOfLines,
  titleTrailing,
  detail,
  leading,
  trailing,
  action,
  children,
  size = 'default',
  selected = false,
  highlighted = false,
  selectionTone = 'brand',
  disabled = false,
  pending,
  onPress,
  onLayout,
  onLongPress,
  accessibilityLabel,
  accessibilityActions,
  onAccessibilityAction,
  testID,
}: ItemProps) {
  const busy = pending === true;
  const unavailable = disabled || busy;
  const ripple = usePressRipple('bounded');
  const pressable = Boolean(onPress || onLongPress);
  const block = [
    sizes[size].block,
    description || children ? sizes[size].twoLine : sizes[size].oneLine,
  ].join(' ');
  const frame = [
    'flex-row items-center',
    sizes[size].inline,
    highlighted ? 'rounded-md bg-accent' : '',
    selected && !highlighted && selectionTone === 'brand'
      ? 'bg-brand-soft'
      : '',
    selectionTone === 'neutral' ? 'rounded-md' : '',
    selected && !highlighted && selectionTone === 'neutral'
      ? 'bg-selected'
      : '',
    unavailable ? 'opacity-50' : '',
    pressable ? 'active:bg-accent' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const className = `${frame} ${block}`;
  const inner = action
    ? `min-w-0 flex-1 flex-row items-center gap-3 self-stretch ${block}`
    : className;
  const content = (
    <>
      {busy || leading ? (
        <PendingContent pending={busy}>{leading}</PendingContent>
      ) : null}
      <View className="w-0 min-w-0 flex-1 shrink gap-0.5">
        {titleContent ? (
          titleContent
        ) : titleTrailing || detail ? (
          <View className="w-full min-w-0 flex-row items-center gap-2">
            <Text
              variant="body"
              weight="medium"
              numberOfLines={titleNumberOfLines}
              className="w-0 min-w-0 flex-1"
              decoration={titleDecoration}
            >
              {title}
            </Text>
            {detail ? (
              <Text
                variant="code"
                tone="muted"
                numberOfLines={1}
                ellipsizeMode="head"
                className="min-w-0 max-w-1/2 shrink"
              >
                {detail}
              </Text>
            ) : null}
            {titleTrailing}
          </View>
        ) : (
          <Text
            variant="body"
            weight="medium"
            numberOfLines={titleNumberOfLines}
            decoration={titleDecoration}
          >
            {title}
          </Text>
        )}
        {description ? (
          <Text
            variant="secondary"
            tone="muted"
            numberOfLines={descriptionNumberOfLines}
          >
            {description}
          </Text>
        ) : null}
        {children}
      </View>
      {trailing}
    </>
  );
  const actions = accessibilityActions
    ? { accessibilityActions, onAccessibilityAction }
    : {};
  const row = pressable ? (
    <Pressable
      {...(ripple ? { android_ripple: ripple } : {})}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={itemAccessibilityLabel({
        title,
        description,
        accessibilityLabel,
        hasAdditionalContent: Boolean(
          leading ||
          trailing ||
          titleTrailing ||
          titleContent ||
          detail ||
          children,
        ),
        canBeBusy: pending !== undefined,
      })}
      accessibilityState={{ selected, disabled: unavailable, busy }}
      {...actions}
      disabled={unavailable}
      onLayout={onLayout}
      onPress={onPress}
      onLongPress={onLongPress}
      className={inner}
    >
      {content}
    </Pressable>
  ) : (
    <View
      testID={testID}
      collapsable={false}
      className={inner}
      onLayout={onLayout}
      {...(accessibilityLabel || accessibilityActions
        ? {
            accessible: true,
            accessibilityLabel,
            accessibilityState: { selected, disabled: unavailable, busy },
            ...actions,
          }
        : {})}
    >
      {content}
    </View>
  );
  return action ? (
    <View collapsable={false} className={frame}>
      {row}
      {action}
    </View>
  ) : (
    row
  );
}
