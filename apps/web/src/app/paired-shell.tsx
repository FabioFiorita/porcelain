import type { ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  ProjectWorkspaceProvider,
  RemoveProjectDialog,
  RenameProjectDialog,
  ReviewPullRequestDialog,
  useNavigatorOpen,
  WalkthroughSettingsDialog,
  worktreeLocation,
} from '@/features/projects/index';
import { useLocalConnection } from '@/features/access/index';
import { FinishedWalkthroughNotices } from '@/features/walkthroughs/index';
import { ReviewShell } from '@/app/review-shell';

export function PairedShell({ children }: { children: ReactNode }) {
  const [navigatorOpen, setNavigatorOpen] = useNavigatorOpen();
  const connection = useLocalConnection();
  const navigate = useNavigate();
  return (
    <ReviewShell>
      <ProjectWorkspaceProvider
        open={navigatorOpen}
        onOpenChange={setNavigatorOpen}
      >
        {children}
        {connection && (
          <>
            <RenameProjectDialog connection={connection} />
            <WalkthroughSettingsDialog connection={connection} />
            <ReviewPullRequestDialog connection={connection} />
            <RemoveProjectDialog connection={connection} />
            <FinishedWalkthroughNotices
              onOpen={({ connection: { environmentId }, scope }) =>
                void navigate({
                  ...worktreeLocation({
                    remote:
                      environmentId === connection.environmentId
                        ? null
                        : environmentId,
                    projectId: scope.projectId,
                    worktreeId: scope.worktreeId,
                  }),
                  search: { entry: 'walkthrough' },
                })
              }
            />
          </>
        )}
      </ProjectWorkspaceProvider>
    </ReviewShell>
  );
}
