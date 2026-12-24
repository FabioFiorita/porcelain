import { quickOpenLine } from '@porcelain/client/files/rules';
import { useState } from 'react';
import { useQuickOpenQuery } from '../store';

export function useQuickOpenActions(
  onOpen: (path: string, line?: number) => void,
  close: () => void,
) {
  const { query: typed, setQuery } = useQuickOpenQuery();
  const [chosenFrom, setChosenFrom] = useState<string>();
  const query = chosenFrom ?? typed;
  const leave = () => {
    close();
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
    select: (path: string) => {
      leave();
      onOpen(path, quickOpenLine(query));
    },
  };
}
