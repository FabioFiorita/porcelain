import {
  ClipboardIcon,
  Trash2Icon,
  GitBranchIcon,
  RefreshCwIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { NavigatorEntry } from '@porcelain/client/projects/rules';
import {
  useWorkspaceWriteBlock,
  type ConnectionContext,
} from '@/shared/workspace/connection';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { copyText } from '@/shared/workspace/copy';
import { deleteWorktreeDialog, switchWorktreeBranchDialog } from '../overlays';
import { createId } from '@/shared/lib/id';

export function NavigatorRowMenu({
  entry,
  context,
  children,
  onRetryChanges,
}: {
  entry: NavigatorEntry;
  context: ConnectionContext;
  children: ReactNode;
  onRetryChanges: () => void;
}) {
  const writeBlock = useWorkspaceWriteBlock(context);
  const worktreeId = entry.worktreeId;
  return (
    <ContextMenu>
      <ContextMenuTrigger render={<div className="min-w-0 flex-1" />}>
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuGroup>
          {entry.available &&
            entry.kind === 'worktree' &&
            entry.changes.state === 'unavailable' && (
              <ContextMenuItem onSelect={onRetryChanges}>
                <RefreshCwIcon />
                Retry changes
              </ContextMenuItem>
            )}
          {entry.path && (
            <ContextMenuItem
              className="cursor-pointer"
              onSelect={() =>
                entry.path && copyText(entry.path, 'worktree path')
              }
            >
              <ClipboardIcon />
              Copy worktree path
            </ContextMenuItem>
          )}
          {entry.kind === 'worktree' && worktreeId && (
            <ContextMenuItem
              className="cursor-pointer"
              disabled={!entry.available || Boolean(writeBlock)}
              aria-description={writeBlock}
              onSelect={() =>
                void switchWorktreeBranchDialog.open({
                  payload: {
                    entry,
                    context,
                    worktreeId,
                    requestId: createId(),
                  },
                })
              }
            >
              <GitBranchIcon />
              Switch branch
            </ContextMenuItem>
          )}
          {!entry.main && entry.kind === 'worktree' && worktreeId && (
            <ContextMenuItem
              destructive
              className="cursor-pointer"
              disabled={!entry.available || Boolean(writeBlock)}
              aria-description={writeBlock}
              onSelect={() =>
                void deleteWorktreeDialog.open({
                  payload: {
                    entry,
                    context,
                    worktreeId,
                    requestId: createId(),
                  },
                })
              }
            >
              <Trash2Icon />
              Delete
            </ContextMenuItem>
          )}
        </ContextMenuGroup>
      </ContextMenuContent>
    </ContextMenu>
  );
}
