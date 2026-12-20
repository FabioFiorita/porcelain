import {
  ArrowDownIcon,
  ArrowUpIcon,
  ArrowUpToLineIcon,
  CopyIcon,
  EllipsisIcon,
  FolderMinusIcon,
  FolderGit2Icon,
  GitPullRequestIcon,
  PencilIcon,
  SettingsIcon,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuGroup,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from '@/components/ui/tooltip';
import { copyText } from '@/shared/workspace/copy';
import {
  openProjectDialog,
  removeProjectDialog,
  renameProjectDialog,
  reviewPullRequestDialog,
  walkthroughSettingsDialog,
} from '../overlays';
import {
  projectPath,
  projectUnavailableMessage,
  type Project,
} from '@porcelain/client/projects/rules';

export type ProjectOrderActions = {
  top: (() => void) | undefined;
  up: (() => void) | undefined;
  down: (() => void) | undefined;
};

export function ProjectActions({
  environmentId,
  environmentName,
  project,
  showComputer = false,
  order,
  className,
}: {
  environmentId: string | null;
  environmentName: string;
  project: Project;
  showComputer?: boolean;
  order?: ProjectOrderActions | undefined;
  className?: string | undefined;
}) {
  const target = { project, remote: environmentId };
  const actions = [
    ...(!project.available
      ? [
          {
            label: 'Reconnect project',
            icon: FolderGit2Icon,
            run: () =>
              void openProjectDialog.open({
                payload: {
                  ...target,
                  ...(projectPath(project)
                    ? { path: projectPath(project) }
                    : {}),
                },
              }),
            destructive: false,
          },
        ]
      : []),
    ...(project.available
      ? [
          {
            label: 'Review a pull request…',
            icon: GitPullRequestIcon,
            run: () =>
              void reviewPullRequestDialog.open({
                payload: { ...target, requestId: crypto.randomUUID() },
              }),
            destructive: false,
          },
        ]
      : []),
    {
      label: 'Copy path',
      icon: CopyIcon,
      run: () => copyText(projectPath(project), 'project path'),
      destructive: false,
    },
    {
      label: 'Rename project',
      icon: PencilIcon,
      run: () => void renameProjectDialog.open({ payload: target }),
      destructive: false,
    },
    {
      label: 'Walkthrough settings',
      icon: SettingsIcon,
      run: () => void walkthroughSettingsDialog.open({ payload: target }),
      destructive: false,
    },
    {
      label: 'Remove from Porcelain',
      icon: FolderMinusIcon,
      run: () => void removeProjectDialog.open({ payload: target }),
      destructive: true,
    },
  ];
  const moves = order
    ? [
        { label: 'Move to top', icon: ArrowUpToLineIcon, run: order.top },
        { label: 'Move up', icon: ArrowUpIcon, run: order.up },
        { label: 'Move down', icon: ArrowDownIcon, run: order.down },
      ]
    : [];
  const item = ({
    label,
    icon: Icon,
    run,
    destructive = false,
  }: {
    label: string;
    icon: typeof CopyIcon;
    run: (() => void) | undefined;
    destructive?: boolean;
  }) => (
    <DropdownMenuItem
      key={label}
      className="cursor-pointer"
      destructive={destructive}
      disabled={!run}
      onSelect={() => run?.()}
    >
      <Icon />
      {label}
    </DropdownMenuItem>
  );
  return (
    <DropdownMenu>
      <Tooltip hoverable={false}>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className={className}
                  aria-label={`Project actions: ${project.name} · ${environmentName}`}
                />
              }
            />
          }
        >
          <EllipsisIcon />
        </TooltipTrigger>
        <TooltipContent>
          {showComputer
            ? `Project actions · ${environmentName}`
            : 'Project actions'}
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent>
        <DropdownMenuGroup>
          {!project.available && (
            <DropdownMenuLabel>
              {projectUnavailableMessage(project)}
            </DropdownMenuLabel>
          )}
          {actions.filter(({ destructive }) => !destructive).map(item)}
        </DropdownMenuGroup>
        {moves.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>{moves.map(item)}</DropdownMenuGroup>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {actions.filter(({ destructive }) => destructive).map(item)}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
