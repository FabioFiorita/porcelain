import type { IconName } from '../../../components/ui/icon';

export type ProjectActionMenuProps = {
  label: string;
  computer?: { name: string; icon: IconName };
  actions: readonly {
    id:
      | 'review-pull-request'
      | 'copy'
      | 'rename'
      | 'move-top'
      | 'move-up'
      | 'move-down'
      | 'remove';
    label: string;
    onPress: () => void;
    destructive?: boolean;
    disabled?: boolean;
  }[];
};
