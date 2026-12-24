import { useAtomValue } from '@effect/atom-react';
import { openPullRequestCount } from '@porcelain/client/projects';
import type { RuntimeConnection } from '@porcelain/client/transport';
import { SidebarMenu, SidebarMenuItem } from '@/components/ui/sidebar';
import { reviewPullRequestDialog, type ProjectTarget } from '../overlays';

export function NavigatorPullRequestsRow({
  connection,
  target,
  environmentName,
  ownList,
}: {
  connection: RuntimeConnection;
  target: ProjectTarget;
  environmentName: string;
  ownList: boolean;
}) {
  const count = useAtomValue(
    openPullRequestCount({ connection, projectId: target.project.id }),
  );
  if (count === 0) return null;
  const total = count.toLocaleString('en-US');
  const row = (
    <SidebarMenuItem>
      <button
        type="button"
        data-navigator-row=""
        aria-label={`Pull requests of ${target.project.name}, ${environmentName}, ${total} open`}
        onClick={() =>
          void reviewPullRequestDialog.open({
            payload: { ...target, requestId: crypto.randomUUID() },
          })
        }
        className="flex h-7 w-full min-w-0 cursor-pointer items-center gap-2 rounded-md pr-2 pl-3 text-left text-ui text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <span className="min-w-0 flex-1">Pull requests</span>
        <span className="shrink-0 text-2xs tabular-nums">{total}</span>
      </button>
    </SidebarMenuItem>
  );
  return ownList ? <SidebarMenu>{row}</SidebarMenu> : row;
}
