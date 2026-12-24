import { quickOpenLine } from '@porcelain/client/files/rules';
import { useQuickOpenQuery } from '../store';

export function useQuickOpenActions(
  onOpen: (path: string, line?: number) => void,
  overlay: { toggle: () => void; close: () => void },
) {
  const { query, setQuery } = useQuickOpenQuery();
  return {
    query,
    setQuery,
    toggle: overlay.toggle,
    select: (path: string) => {
      overlay.close();
      setQuery('');
      onOpen(path, quickOpenLine(query));
    },
  };
}
