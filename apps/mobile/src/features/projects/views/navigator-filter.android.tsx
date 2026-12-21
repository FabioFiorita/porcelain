import { View } from 'react-native';
import { NativeDropdownMenu } from '../../../components/ui/dropdown-menu.android';
import { IconButton } from '../../../components/ui/icon-button';
import type { NavigatorFilterMenuProps } from './navigator-filter-props';

export function NavigatorFilterMenu({
  label,
  sections,
  filtered,
  onChange,
  onClear,
}: NavigatorFilterMenuProps) {
  return (
    <NativeDropdownMenu
      actions={[
        ...sections.flatMap((section) => [
          {
            id: `${section.key}-heading`,
            label: section.label,
            disabled: true,
            onPress: (): void => undefined,
          },
          ...section.items.map((option) => ({
            id: `${section.key}-${option.id}`,
            label: `${option.checked ? '✓ ' : ''}${option.label}`,
            onPress: () => onChange(section.key, option.next),
          })),
        ]),
        {
          id: 'clear',
          label: 'Clear filters',
          disabled: !filtered,
          onPress: onClear,
        },
      ]}
    >
      {(open) => (
        <View>
          <IconButton icon="filter" accessibilityLabel={label} onPress={open} />
          {filtered && (
            <View
              pointerEvents="none"
              className="absolute top-2.5 right-2.5 size-2 rounded-full bg-brand"
            />
          )}
        </View>
      )}
    </NativeDropdownMenu>
  );
}
