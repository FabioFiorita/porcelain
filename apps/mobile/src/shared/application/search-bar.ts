import type { SearchBarCommands } from 'react-native-screens';

export function restoringSearchBar(query: string) {
  let bar: SearchBarCommands | null = null;
  return {
    get current() {
      return bar;
    },
    set current(next: SearchBarCommands | null) {
      bar = next;
      if (query) next?.setText(query);
    },
  };
}
