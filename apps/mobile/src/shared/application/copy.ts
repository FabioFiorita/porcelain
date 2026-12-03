import { useState } from 'react';
import { useAtomSet } from '@effect/atom-react';
import { copyToClipboard } from '../adapters/clipboard';
import type { CopyTarget } from './notice';
import { notify as notifyCommand } from './notify';

export function useCopyText(target: CopyTarget, failureText: string) {
  const notify = useAtomSet(notifyCommand);
  const [failure, setFailure] = useState<string>();
  return {
    failure,
    copy: (text: string) => {
      setFailure(undefined);
      copyToClipboard(text).then(
        () => notify({ kind: 'copy', target }),
        () => setFailure(failureText),
      );
    },
  };
}
