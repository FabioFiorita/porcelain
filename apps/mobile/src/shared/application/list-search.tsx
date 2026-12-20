import { useAtomMount, useAtomValue } from '@effect/atom-react';
import { Stack } from 'expo-router';
import { useState, type ComponentRef } from 'react';
import type { TextInput } from 'react-native';
import type { SearchBarCommands } from 'react-native-screens';
import { Atom } from 'effect/reactivity';
import { Input } from '../../components/ui/input';
import { useShownUnderSheets } from './screen-shown';

export type ListSearchPlacement = 'content' | 'top-bar';

const topBarSearchOpen = Atom.make(false).pipe(Atom.keepAlive);

const openTopBarSearch = Atom.make((get) => {
  get.set(topBarSearchOpen, true);
  const registry = get.registry;
  get.addFinalizer(() => registry.set(topBarSearchOpen, false));
}).pipe(Atom.setIdleTTL(0));

const closedTopBarSearch = Atom.make(undefined);

export function useTopBarSearchOpen() {
  return useAtomValue(topBarSearchOpen);
}

function restoringSearchBar(query: string) {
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

export function useListSearch({
  placement,
  label,
  query,
  onQuery,
  onSubmit,
}: {
  placement: ListSearchPlacement;
  label: string;
  query: string;
  onQuery: (query: string) => void;
  onSubmit?: (() => void) | undefined;
}) {
  const [bar] = useState(() => restoringSearchBar(query));
  const [input] = useState(() => ({
    current: null as ComponentRef<typeof TextInput> | null,
  }));
  const [open, setOpen] = useState(false);
  const shown = useShownUnderSheets();
  useAtomMount(
    placement === 'top-bar' && open && shown
      ? openTopBarSearch
      : closedTopBarSearch,
  );
  return {
    topBar:
      placement === 'top-bar' ? (
        <Stack.SearchBar
          ref={bar}
          placeholder={label}
          autoCapitalize="none"
          hideWhenScrolling={false}
          onChangeText={(event) => onQuery(event.nativeEvent.text)}
          onCancelButtonPress={() => onQuery('')}
          onOpen={() => setOpen(true)}
          onClose={() => setOpen(false)}
          onSearchButtonPress={() => onSubmit?.()}
        />
      ) : null,
    field:
      placement === 'content' ? (
        <Input
          ref={input}
          accessibilityLabel={label}
          placeholder={label}
          value={query}
          onChangeText={onQuery}
          onSubmitEditing={() => onSubmit?.()}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
      ) : null,
    focus: () =>
      placement === 'top-bar' ? bar.current?.focus() : input.current?.focus(),
    clear: () => {
      onQuery('');
      bar.current?.setText('');
    },
  };
}
