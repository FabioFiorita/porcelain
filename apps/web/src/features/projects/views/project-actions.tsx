import {
  CopyIcon,
  EllipsisIcon,
  FolderMinusIcon,
  FolderGit2Icon,
  GitPullRequestIcon,
  PencilIcon,
  SettingsIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuGroup,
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

export function ProjectActions({
  environmentId,
  environmentName,
  project,
  icon,
}: {
  environmentId: string | null;
  environmentName: string;
  project: Project;
  icon?: ReactNode;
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
                  aria-label={`Project actions: ${project.name} · ${environmentName}`}
                />
              }
            />
          }
        >
          {icon ?? <EllipsisIcon />}
        </TooltipTrigger>
        <TooltipContent>
          {icon ? `Project actions · ${environmentName}` : 'Project actions'}
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent>
        <DropdownMenuGroup>
          {!project.available && (
            <DropdownMenuLabel>
              {projectUnavailableMessage(project)}
            </DropdownMenuLabel>
          )}
          {actions.map(({ label, icon: Icon, run, destructive }) => (
            <DropdownMenuItem
              key={label}
              className="cursor-pointer"
              destructive={destructive}
              onSelect={run}
            >
              <Icon />
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
