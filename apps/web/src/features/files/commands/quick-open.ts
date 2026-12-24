import { quickOpenLine } from '@porcelain/client/files/rules';
import { useState } from 'react';
import { useQuickOpenQuery } from '../store';

export function useQuickOpenActions(
  onOpen: (path: string, line?: number) => void,
  overlay: { toggle: () => void; close: () => void },
) {
  const { query: typed, setQuery } = useQuickOpenQuery();
  const [chosenFrom, setChosenFrom] = useState<string>();
  const query = chosenFrom ?? typed;
  const leave = () => {
    overlay.close();
    setChosenFrom(query);
    setQuery('');
  };
  return {
    query,
    setQuery: (next: string) => {
      setChosenFrom(undefined);
      setQuery(next);
    },
    leave,
    toggle: overlay.toggle,
    select: (path: string) => {
      leave();
      onOpen(path, quickOpenLine(query));
    },
  };
}
