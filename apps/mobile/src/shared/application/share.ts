import { useState } from 'react';
import { shareText } from '../adapters/share';

export function useShareText(failureText: string) {
  const [failure, setFailure] = useState<string>();
  return {
    failure,
    share: (text: string) => {
      setFailure(undefined);
      shareText(text).catch(() => setFailure(failureText));
    },
  };
}
