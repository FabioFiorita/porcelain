import { Button, Section, Toggle } from '@expo/ui/swift-ui';
import { disabled } from '@expo/ui/swift-ui/modifiers';
import { ContentMenu } from '../../../components/ui/content-menu.ios';
import type { NavigatorFilterMenuProps } from './navigator-filter-props';

export function NavigatorFilterMenu({
  label,
  sections,
  filtered,
  onChange,
  onClear,
}: NavigatorFilterMenuProps) {
  return (
    <ContentMenu label={label} icon="filter" indicator={filtered}>
      {sections.map((section) => (
        <Section key={section.key} title={section.label}>
          {section.items.map((option) => (
            <Toggle
              key={option.id}
              label={option.label}
              isOn={option.checked}
              onIsOnChange={() => onChange(section.key, option.next)}
            />
          ))}
        </Section>
      ))}
      <Button
        label="Clear filters"
        modifiers={filtered ? [] : [disabled(true)]}
        onPress={onClear}
      />
    </ContentMenu>
  );
}
