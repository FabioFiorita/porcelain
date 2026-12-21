import type { NavigatorFilterSection } from '@porcelain/client/projects/rules';

export type NavigatorFilterMenuProps = {
  label: string;
  sections: readonly NavigatorFilterSection[];
  filtered: boolean;
  onChange: (
    key: NavigatorFilterSection['key'],
    next: readonly string[] | undefined,
  ) => void;
  onClear: () => void;
};
