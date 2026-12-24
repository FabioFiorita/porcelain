import { useNavigate, useRouter } from '@tanstack/react-router';
import { useAtomMount, useAtomSubscribe } from '@effect/atom-react';
import { notify } from '@/shared/views/notify';
import { connectionErrorMessage } from '@porcelain/client/access/rules';
import { readyWalkthrough } from '@porcelain/client/walkthroughs';
import { useRemoteConnections } from '@/features/access/index';
import {
  OpenProjectDialog,
  openProjectDialog,
  useNativeProjectPicker,
  worktreeLocation,
  type WorktreeTarget,
} from '@/features/projects/index';
import { defaultSettingsSection } from '@/app/settings-page';
import {
  desktopActions,
  desktopOpens,
  notifyWalkthroughReady,
} from '@/shared/adapters/desktop';
import { usePreferences } from '@/features/preferences/index';
import { useSidebar } from '@/components/ui/sidebar';
import type { Connection } from '@/shared/workspace/connection';

export function useOpenProjectOnThisComputer(
  connection: Connection,
  openWorktree: (target: WorktreeTarget) => Promise<void>,
) {
  const pick = useNativeProjectPicker(connection, openWorktree, (error) =>
    notify({
      title: 'Could not open the project',
      description: connectionErrorMessage(error),
      type: 'error',
    }),
  );
  return () =>
    pick ? pick() : void openProjectDialog.open({ payload: { remote: null } });
}

export function DesktopActions({
  connection,
  empty,
  settingsOpen,
}: {
  connection: Connection;
  empty: boolean;
  settingsOpen: boolean;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const remotes = useRemoteConnections();
  const { preferences } = usePreferences();
  const { setOpenMobile } = useSidebar();
  const openWorktree = (target: WorktreeTarget) => {
    setOpenMobile(false);
    return navigate({ ...worktreeLocation(target), replace: empty });
  };
  const openHere = useOpenProjectOnThisComputer(connection, openWorktree);
  useAtomMount(
    desktopActions((action) => {
      if (settingsOpen) return;
      if (action === 'open-settings')
        void navigate({
          to: '/settings/$section',
          params: { section: defaultSettingsSection },
        });
      else if (action === 'open-project') openHere();
    }),
  );
  useAtomMount(
    desktopOpens((route) => {
      setOpenMobile(false);
      router.history.push(route);
    }),
  );
  useAtomSubscribe(readyWalkthrough, (ready) => {
    if (ready === undefined || !preferences.notifyWalkthroughReady) return;
    const { environmentId, projectId, worktreeId } = ready;
    const remote =
      environmentId === connection.environmentId ? null : environmentId;
    notifyWalkthroughReady(
      router.buildLocation({
        ...worktreeLocation({ remote, projectId, worktreeId }),
        search: { entry: 'review' },
      }).href,
    );
  });
  return (
    <OpenProjectDialog
      connection={connection}
      remotes={remotes}
      onOpened={openWorktree}
    />
  );
}
