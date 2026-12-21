import { Button, Section } from '@expo/ui/swift-ui';
import { disabled } from '@expo/ui/swift-ui/modifiers';
import { ContentMenu } from '../../../components/ui/content-menu.ios';
import type { ProjectActionMenuProps } from './project-action-menu-props';

const images = {
  'review-pull-request': 'arrow.triangle.pull',
  copy: 'document.on.clipboard',
  rename: 'pencil',
  'move-top': 'arrow.up.to.line',
  'move-up': 'arrow.up',
  'move-down': 'arrow.down',
  remove: 'folder.badge.minus',
} as const;

export function ProjectActionMenu({
  label,
  actions,
  computer,
}: ProjectActionMenuProps) {
  const items = actions.map((action) => (
    <Button
      key={action.id}
      label={action.label}
      systemImage={images[action.id]}
      role={action.destructive ? 'destructive' : 'default'}
      modifiers={action.disabled ? [disabled(true)] : []}
      onPress={action.onPress}
    />
  ));
  return (
    <ContentMenu label={label} icon={computer?.icon ?? 'more'}>
      {computer ? <Section title={computer.name}>{items}</Section> : items}
    </ContentMenu>
  );
}
