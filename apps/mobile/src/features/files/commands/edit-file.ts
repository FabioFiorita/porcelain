import { useAtomSet, useAtomValue } from '@effect/atom-react';
import { editFile, fileEditing } from '@porcelain/client/files';
import { Cause, Exit } from 'effect';
import { fileErrorMessage } from '@porcelain/client/files/rules';
import type { EditFileRequest } from '@porcelain/contracts/files';
import { useWriteAllowed } from '../../access';
import type { Workspace } from '../../projects';
import { reconcileFileEdit } from '../rules/file-navigation';
import { fileNavigation } from '../store';

export type FileAction =
  | { kind: 'create'; folder: string; entryKind: 'file' | 'directory' }
  | { kind: 'move'; path: string };

export function useEditFile({ connection, scope, key }: Workspace) {
  const run = useAtomSet(editFile({ connection, scope }), {
    mode: 'promiseExit',
  });
  const editing = useAtomValue(fileEditing({ connection, scope }));
  const setNavigation = useAtomSet(fileNavigation(key));
  const allowed = useWriteAllowed(connection.environmentId);
  const submit = async (request: EditFileRequest) => {
    const exit = await run(request);
    if (
      Exit.isSuccess(exit) &&
      (request.kind === 'move' || request.kind === 'trash')
    )
      setNavigation((current) => reconcileFileEdit(current, request));
    return exit;
  };
  return {
    ...editing,
    trash: (path: string, onFailure: (message: string) => void) => {
      if (!allowed()) return;
      void submit({ kind: 'trash', path }).then((exit) => {
        if (Exit.isFailure(exit))
          onFailure(fileErrorMessage(Cause.squash(exit.cause)));
      });
    },
    submit: (
      action: FileAction,
      value: string,
      onClose: () => void,
      onCreated: (path: string) => void,
    ) => {
      if (!allowed()) return;
      const request: EditFileRequest =
        action.kind === 'move'
          ? { ...action, destination: value }
          : {
              kind: 'create',
              entryKind: action.entryKind,
              path: `${action.folder ? `${action.folder}/` : ''}${value}`,
            };
      void submit(request).then((exit) => {
        if (Exit.isSuccess(exit)) {
          onClose();
          if (action.kind === 'create' && action.entryKind === 'file')
            onCreated(exit.value.path);
        }
      });
    },
  };
}
