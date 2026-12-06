import { usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

export function useAskBeforeDiscarding(unsaved: boolean) {
  const [released, setReleased] = useState(false);
  const disable = usePreventRemove(unsaved && !released, ({ repeat }) =>
    Alert.alert('Discard your draft?', 'What you typed here is not saved.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setReleased(true);
          repeat();
        },
      },
    ]),
  );
  return () => {
    setReleased(true);
    disable();
  };
}

export function useStayWhileSending(sending: boolean) {
  usePreventRemove(sending);
}
