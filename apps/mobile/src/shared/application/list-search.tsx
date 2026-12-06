import { Stack } from 'expo-router';
import { useState, type ComponentRef } from 'react';
import type { TextInput } from 'react-native';
import type { SearchBarCommands } from 'react-native-screens';
import { Input } from '../../components/ui/input';

export type ListSearchPlacement = 'content' | 'top-bar';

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
