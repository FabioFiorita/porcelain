import { Cause, Effect, Exit, Option } from 'effect';
import { Atom, AsyncResult } from 'effect/reactivity';
import { DesktopHost } from '@/shared/adapters/desktop';
import type { WorktreeTarget } from '../rules/worktree-target';
import { projectFolder } from '../store';
import { useAtom, useAtomSet, useAtomValue } from '@effect/atom-react';
import { openProjectDialog, walkthroughSettingsDialog } from '../overlays';
import type { RegisterProjectResponse } from '@porcelain/contracts/projects';
import { openProject } from '@porcelain/client/projects';
import { ConnectionError } from '@porcelain/client/transport';
import { type Connection } from '@/shared/workspace/connection';

type Opened = (target: WorktreeTarget) => Promise<void>;

function askWhoStartsWalkthroughs(
  added: RegisterProjectResponse | undefined,
  remote: string | null,
) {
  if (added)
    void walkthroughSettingsDialog.open({
      payload: { project: added, remote, added: true },
    });
}

export function useOpenProject(
  connection: Connection,
  remote: string | null,
  close: () => void,
  selectWorktree: Opened,
  recover: (project: RegisterProjectResponse, path: string) => void,
  reconnectProjectId?: string,
) {
  const [registration, register] = useAtom(openProject(connection), {
    mode: 'promiseExit',
  });
  const setFolder = useAtomSet(projectFolder);
  const submit = (path: string) => {
    if (registration.waiting) return;
    return register({
      path,
      remote,
      recover,
      ...(reconnectProjectId ? { reconnectProjectId } : {}),
      complete: (added) => {
        setFolder(undefined);
        close();
        askWhoStartsWalkthroughs(added, remote);
      },
      select: (target) =>
        Effect.tryPromise({
          try: () => selectWorktree(target),
          catch: (cause) =>
            new ConnectionError({
              message: 'Could not open the selected worktree.',
              cause,
            }),
        }),
    });
  };
  return {
    result: registration,
    submit,
  };
}

export function useResetProjectBrowser() {
  const setFolder = useAtomSet(projectFolder);
  return (open: boolean) => {
    if (!open) setFolder(undefined);
  };
}

const desktopHost = Atom.runtime(DesktopHost.layer).atom(DesktopHost);
const pickProject = Atom.family((connection: Connection) =>
  connection.atoms(DesktopHost.layer).fn((selectWorktree: Opened, get) =>
    Effect.gen(function* () {
      const desktop = yield* DesktopHost;
      const path = yield* desktop.pickProject(connection.address);
      if (path === null) return;
      yield* get.setResult(openProject(connection), {
        path,
        remote: null,
        recover: (project, path) =>
          void openProjectDialog.open({
            payload: { remote: null, project, path },
          }),
        complete: (added) => askWhoStartsWalkthroughs(added, null),
        select: (target) =>
          Effect.tryPromise({
            try: () => selectWorktree(target),
            catch: (cause) =>
              new ConnectionError({
                message: 'Could not open the selected worktree.',
                cause,
              }),
          }),
      });
    }),
  ),
);

export function useNativeProjectPicker(
  connection: Connection,
  selectWorktree: Opened,
  fail: (error: Error) => void,
) {
  const desktop = Option.getOrUndefined(
    AsyncResult.value(useAtomValue(desktopHost)),
  );
  const [selection, run] = useAtom(pickProject(connection), {
    mode: 'promiseExit',
  });
  return (
    desktop?.canPickProject(connection.address) &&
    (() => {
      if (selection.waiting) return;
      void run(selectWorktree).then((exit) => {
        if (Exit.isFailure(exit)) {
          const error = Cause.squash(exit.cause);
          fail(
            error instanceof Error
              ? error
              : new ConnectionError({
                  message: 'Could not open the selected worktree.',
                  cause: error,
                }),
          );
        }
      });
    })
  );
}
