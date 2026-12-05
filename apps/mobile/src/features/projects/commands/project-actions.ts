import { useAtomSet, useAtomValue } from '@effect/atom-react';
import { Exit, type Cause } from 'effect';
import {
  projectRename,
  renameProject,
  removeProject,
} from '@porcelain/client/projects';
import type { RuntimeConnection } from '@porcelain/client/transport';
import { useWriteAllowed } from '../../access';

export function useRenameProject(
  connection: RuntimeConnection,
  projectId: string,
) {
  const rename = useAtomSet(renameProject(connection), {
    mode: 'promiseExit',
  });
  const allowed = useWriteAllowed(connection.environmentId);
  return {
    ...useAtomValue(projectRename(connection)),
    rename: (name: string, onDone: () => void) => {
      if (!allowed()) return;
      void rename({ projectId, name }).then((exit) => {
        if (Exit.isSuccess(exit)) onDone();
      });
    },
  };
}

export function useRemoveProject(
  connection: RuntimeConnection,
  projectId: string,
) {
  const remove = useAtomSet(removeProject(connection), {
    mode: 'promiseExit',
  });
  const allowed = useWriteAllowed(connection.environmentId);
  return (
    onDone: () => void,
    onFailure: (cause: Cause.Cause<unknown>) => void,
  ) => {
    if (!allowed()) return;
    void remove(projectId).then((exit) => {
      if (Exit.isSuccess(exit)) onDone();
      else onFailure(exit.cause);
    });
  };
}
