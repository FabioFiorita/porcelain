import { useAtomMount } from '@effect/atom-react';
import { localConnectionNotice } from '@porcelain/client/access';
import { Atom } from 'effect/reactivity';
import { dismissNotice, notify } from '@/shared/views/notify';
import type { Connection } from '@/shared/workspace/connection';
import { useLocalConnection } from '../store';

function showNotice(kind: 'reconnecting' | 'updated') {
  return kind === 'updated'
    ? notify({
        title: 'Porcelain was updated',
        description: 'Reload to use the new version.',
        type: 'info',
        timeout: Infinity,
        actionProps: {
          children: 'Reload',
          onClick: () => window.location.reload(),
        },
      })
    : notify({
        title: 'Reconnecting to Porcelain',
        description: 'This page may be out of date.',
        type: 'loading',
      });
}

const localNotice = Atom.family((connection: Connection | null) =>
  Atom.make((get) => {
    const kind = connection
      ? get(localConnectionNotice(connection))
      : undefined;
    if (!kind) return;
    const notice = showNotice(kind);
    get.addFinalizer(() => dismissNotice(notice));
  }),
);

export function useLocalConnectionNotice() {
  useAtomMount(localNotice(useLocalConnection()));
}
