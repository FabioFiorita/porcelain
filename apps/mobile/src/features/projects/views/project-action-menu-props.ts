import type { IconName } from '../../../components/ui/icon';

export type ProjectActionMenuProps = {
  label: string;
  computer?: { name: string; icon: IconName };
  actions: readonly {
    id: 'review-pull-request' | 'copy' | 'rename' | 'remove';
    label: string;
    onPress: () => void;
    destructive?: boolean;
    disabled?: boolean;
  }[];
};
