import { useElement, type ElementTarget } from '@/shared/hooks/use-element';
import type { RemoteConnection } from '@porcelain/client/access';
import {
  type NavigatorEntry,
  firstAvailableWorktree,
  selectedWorktreeInProject,
} from '@porcelain/client/projects/rules';
import {
  detectPlatform,
  formatForDisplay,
  formatHotkey,
  parseHotkey,
  useHotkey,
} from '@tanstack/react-hotkeys';
import {
  Link,
  useLocation,
  useNavigate,
  useRouter,
} from '@tanstack/react-router';
import { type ComponentProps, type ReactNode, useState } from 'react';
import type { Sheet } from '@/components/ui/sheet';
import { StateNotice, StateSpinner } from '@/shared/views/state-notice';
import { Sidebar, SidebarTrigger, useSidebar } from '@/components/ui/sidebar';
import { Button, buttonVariants } from '@/components/ui/button';
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Kbd } from '@/components/ui/kbd';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  RemoteUnavailable,
  useConnectedContext,
  useRemoteConnections,
} from '@/features/access/index';
import { type RemoteStatus } from '@porcelain/client/access/rules';
import {
  openProjectDialog,
  ProjectNavigator,
  ProjectWorkspace,
  useInventory,
  worktreeLocation,
  type WorktreeTarget,
} from '@/features/projects/index';
import { type Inventory } from '@porcelain/client/projects/rules';
import { WorkspaceReview } from './workspace-review';
import { WorktreeAhead } from './worktree-reads';
import {
  entryKey,
  firstDocumentTitle,
  pullRequestDocument,
  REVIEW_TAB,
  workspaceTitle,
} from '@/features/workspace/index';
import { useDocumentTitle } from '@/shared/hooks/use-document-title';
import { useAtomSet, useAtomValue } from '@effect/atom-react';
import { navigatorFocusPending } from '@/shared/store';
import { useOpenProjectOnThisComputer } from '@/app/desktop-actions';
import { defaultSettingsSection } from '@/app/settings-page';
import { ShortcutsDialog } from '@/app/shortcuts-dialog';
import type {
  SetWorkspaceSearch,
  WorkspaceSearch,
} from '@/shared/workspace/search';
import { MODAL_CONTENT, SHORTCUTS } from '@/shared/workspace/shortcuts';
import { desktopShell } from '@/shared/shell';
import { cn } from '@/shared/lib/utils';
import type { ConnectionContext } from '@/shared/workspace/connection';

declare module '@tanstack/react-router' {
  interface HistoryState {
    implicitReview?: boolean;
  }
}

type Review = {
  selection: NonNullable<ReturnType<typeof selectedWorktreeInProject>>;
  search: WorkspaceSearch;
  inventory: Inventory;
};

const workspaceMessages = {
  'not-found': 'Page not found',
  'missing-worktree': 'Worktree not found',
  empty: 'Select a worktree on the left',
};

export function ConnectedWorkspace({
  review,
  remote,
  unavailable,
  connecting = false,
  remoteStatus,
  showRemoteNotice,
  notice,
  background = false,
}: {
  background?: boolean;
  review?: Review;
  remote?: RemoteConnection;
  unavailable?: RemoteStatus;
  connecting?: boolean;
  remoteStatus?: ConnectionContext['remoteStatus'];
  showRemoteNotice?: boolean | undefined;
  notice?: 'not-found' | 'missing-worktree' | undefined;
}) {
  const trigger = useElement<HTMLButtonElement>();
  const focusPending = useAtomValue(navigatorFocusPending);
  const setFocusPending = useAtomSet(navigatorFocusPending);
  const returnFocusTo = (element: HTMLButtonElement | null) => {
    if (!element || !focusPending || background) return;
    element.focus();
    if (document.activeElement === element) setFocusPending(false);
  };
  const navigationTrigger: ElementTarget<HTMLButtonElement> = {
    element: trigger.element,
    attach: (element) => {
      trigger.attach(element);
      returnFocusTo(element);
    },
  };
  const [restoreNavigatorFocus, setRestoreNavigatorFocus] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const { setOpenMobile, isMobile, open, openMobile, toggleSidebar } =
    useSidebar();
  const mobileNavigatorEvents: Pick<
    ComponentProps<typeof Sheet>,
    'onOpenChange' | 'onOpenChangeComplete'
  > = {
    onOpenChange: (next, details) => {
      setRestoreNavigatorFocus(!next && details.reason === 'escape-key');
      setOpenMobile(next);
    },
    onOpenChangeComplete: (next) => {
      if (!next && restoreNavigatorFocus) {
        setRestoreNavigatorFocus(false);
        navigationTrigger.element?.focus();
      }
      if (!next) returnFocusTo(navigationTrigger.element);
    },
  };
  const navigate = useNavigate();
  const router = useRouter();
  const implicitReview = useLocation({
    select: (location) => location.state.implicitReview === true,
  });
  const local = useConnectedContext();
  const localInventory = useInventory(local.connection);
  const recovery = selectedWorktreeInProject(
    localInventory,
    firstAvailableWorktree(localInventory)?.id,
  );
  const firstRun = !notice && localInventory.projects.length === 0;
  const message = workspaceMessages[notice ?? 'empty'];
  const remotes = useRemoteConnections();
  const context = { ...useConnectedContext(remote?.connection), remoteStatus };
  const shownOn = remote?.remote.environmentId ?? null;
  const shown = review && {
    remote: shownOn,
    projectId: review.selection.projectId,
    worktreeId: review.selection.worktree.id,
  };
  const firstTitle = useAtomValue(
    firstDocumentTitle(review?.selection.worktree.id ?? ''),
  );
  const title = review
    ? workspaceTitle({
        firstDocument: firstTitle,
        entry: review.search.entry,
        surface: review.search.surface,
        project: review.inventory.projects.find(
          (project) => project.id === review.selection.projectId,
        )?.name,
        environment:
          remote || review.inventory.environment.custom
            ? review.inventory.environment.name
            : undefined,
      })
    : 'Porcelain';
  useDocumentTitle(background ? undefined : title);
  const openWorktree = (target: WorktreeTarget) => {
    setOpenMobile(false);
    return navigate({
      ...worktreeLocation(target),
      replace: review === undefined,
    });
  };
  const openHere = useOpenProjectOnThisComputer(local.connection, openWorktree);
  const leaveForSettings = () => {
    const settingsFromNavigator = isMobile && openMobile;
    setOpenMobile(false);
    return { settingsFromNavigator };
  };
  const openSettings = (section = defaultSettingsSection) => {
    void navigate({
      to: '/settings/$section',
      params: { section },
      state: leaveForSettings(),
    });
  };
  const navigator = {
    remotes: desktopShell ? remotes : undefined,
    selected: shown,
    showRemoteNotice,
    onOpenPullRequest: (entry: NavigatorEntry) => {
      if (entry.pullRequest.state !== 'available' || !entry.pullRequest.number)
        return;
      setOpenMobile(false);
      const target =
        shown ??
        (entry.worktreeId
          ? {
              remote:
                entry.environmentId === local.connection.environmentId
                  ? null
                  : entry.environmentId,
              projectId: entry.projectId,
              worktreeId: entry.worktreeId,
            }
          : undefined);
      if (!target) return;
      const key = entryKey(
        pullRequestDocument({
          projectId: entry.projectId,
          number: entry.pullRequest.number,
          environmentId: entry.environmentId,
          shownOn: target.remote ?? local.connection.environmentId,
        }),
      );
      void navigate({
        ...worktreeLocation(target),
        search: { ...(review?.search ?? {}), entry: key },
      });
    },
    onOpenProject: (entry: RemoteConnection | null) =>
      entry
        ? void openProjectDialog.open({
            payload: {
              remote: entry.remote.environmentId,
            },
          })
        : openHere(),
    onOpenSettings: () => openSettings(),
    onManageComputers: () => openSettings('computers'),
    onOpenRemotes: (environmentId: string) => {
      void navigate({
        to: '/settings/$section/$environmentId',
        params: { section: 'computers', environmentId },
        state: leaveForSettings(),
      });
    },
    onOpenShortcuts: () => setShortcuts(true),
  };
  const onSearch: SetWorkspaceSearch = (update, options) => {
    if (!shown) return;
    const destination = worktreeLocation(shown);
    if (
      router.buildLocation({}).pathname !==
      router.buildLocation(destination).pathname
    )
      return;
    const keepImplicitReview =
      options?.implicitReview === true ||
      (implicitReview && !('entry' in update));
    void navigate({
      ...destination,
      search: (previous) => ({ ...previous, ...update }),
      replace: options?.replace ?? false,
      state: keepImplicitReview ? { implicitReview: true } : {},
    });
  };

  useHotkey(SHORTCUTS.toggleNavigator, ({ target }) => {
    if (target instanceof Element && target.closest(MODAL_CONTENT)) return;
    if (document.activeElement?.closest('[data-slot=sidebar]') && !isMobile)
      navigationTrigger.element?.focus();
    toggleSidebar();
  });
  useHotkey(SHORTCUTS.openSettings, () => openSettings(), {
    ignoreInputs: true,
  });
  useHotkey(SHORTCUTS.openShortcuts, () => setShortcuts(true), {
    ignoreInputs: true,
  });

  return (
    <>
      {isMobile && (
        <Sidebar variant="floating" {...mobileNavigatorEvents}>
          <ProjectNavigator
            {...navigator}
            onSelect={(target) => void openWorktree(target)}
          />
        </Sidebar>
      )}
      <ProjectWorkspace
        navigator={{
          ...navigator,
          onSelect: (target) => void openWorktree(target),
        }}
        isMobile={isMobile}
        open={open}
      >
        {review ? (
          <WorkspaceReview
            navigationTrigger={navigationTrigger}
            worktree={review.selection.worktree}
            projectId={review.selection.projectId}
            search={
              implicitReview && review.search.entry === undefined
                ? { ...review.search, entry: REVIEW_TAB }
                : review.search
            }
            onSearch={onSearch}
            context={context}
          />
        ) : (
          <EmptyWorkspace
            navigationTrigger={navigationTrigger}
            isMobile={isMobile}
            open={open}
            openMobile={openMobile}
          >
            <EmptyWorkspaceContent
              remote={remote}
              connecting={connecting}
              unavailable={unavailable}
              firstRun={firstRun}
              onOpenRemotes={navigator.onOpenRemotes}
              onOpenProject={() => {
                setOpenMobile(false);
                openHere();
              }}
              notice={
                <StateNotice
                  message={message}
                  action={
                    <EmptyWorkspaceAction notice={notice} recovery={recovery} />
                  }
                />
              }
            />
          </EmptyWorkspace>
        )}
      </ProjectWorkspace>

      <WorktreeAhead />
      <ShortcutsDialog open={shortcuts} onOpenChange={setShortcuts} />
    </>
  );
}

function EmptyWorkspace({
  navigationTrigger,
  isMobile,
  open,
  openMobile,
  children,
}: {
  navigationTrigger: ElementTarget<HTMLButtonElement>;
  isMobile: boolean;
  open: boolean;
  openMobile: boolean;
  children: ReactNode;
}) {
  return (
    <div className="relative grid h-full min-h-0 place-items-center rounded-paper border bg-card p-8 max-md:rounded-none max-md:border-0 [&>[data-slot=state-notice]]:justify-center [&>[data-slot=state-notice]]:text-center">
      <Tooltip>
        <TooltipTrigger
          render={
            <SidebarTrigger
              ref={(element) => navigationTrigger.attach(element)}
              className="absolute top-3 left-3"
              aria-label="Toggle Sidebar"
              aria-expanded={isMobile ? openMobile : open}
              aria-keyshortcuts={formatHotkey(
                parseHotkey(SHORTCUTS.toggleNavigator, detectPlatform()),
              )}
            />
          }
        />
        <TooltipContent side="right">
          Toggle sidebar
          <Kbd>{formatForDisplay(SHORTCUTS.toggleNavigator)}</Kbd>
        </TooltipContent>
      </Tooltip>
      {children}
    </div>
  );
}

function EmptyWorkspaceContent({
  remote,
  connecting,
  unavailable,
  firstRun,
  onOpenRemotes,
  onOpenProject,
  notice,
}: {
  remote: RemoteConnection | undefined;
  connecting: boolean;
  unavailable: RemoteStatus | undefined;
  firstRun: boolean;
  onOpenRemotes: (environmentId: string) => void;
  onOpenProject: () => void;
  notice: ReactNode;
}) {
  if (remote && connecting)
    return <StateSpinner label={`Connecting to ${remote.remote.name}`} />;
  if (remote && unavailable)
    return (
      <RemoteUnavailable
        name={remote.remote.name}
        status={unavailable}
        onRetry={() => remote.connection.liveUpdates.retry()}
        onOpenRemotes={() => onOpenRemotes(remote.remote.environmentId)}
      />
    );
  if (firstRun)
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            Porcelain helps you understand what your coding agent changed.
          </EmptyTitle>
        </EmptyHeader>
        <p className="max-w-sm text-xs/relaxed text-muted-foreground">
          Open a project and pick a worktree. Then read its changes, or ask for
          a Walkthrough that explains them one step at a time.
        </p>
        <Button size="sm" onClick={onOpenProject}>
          Open project
        </Button>
      </Empty>
    );
  return notice;
}

function EmptyWorkspaceAction({
  notice,
  recovery,
}: {
  notice: keyof typeof workspaceMessages | undefined;
  recovery: ReturnType<typeof selectedWorktreeInProject>;
}) {
  if (notice === 'missing-worktree' && recovery)
    return (
      <Link
        className={cn(buttonVariants({ size: 'sm' }))}
        to="/$projectId/$worktreeId"
        params={{
          projectId: recovery.projectId,
          worktreeId: recovery.worktree.id,
        }}
      >
        Open available worktree
      </Link>
    );
  if (notice)
    return (
      <Link
        className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
        to="/"
        search={{}}
      >
        Back to workspace
      </Link>
    );
  return null;
}
