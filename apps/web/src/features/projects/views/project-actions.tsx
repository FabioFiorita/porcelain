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
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import type { EnvironmentIcon } from '@porcelain/client/access/rules';
import { EnvironmentGlyph } from '@/features/access/index';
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

export type ProjectSource = {
  environmentId: string | null;
  environmentName: string;
  environmentIcon: EnvironmentIcon;
  project: Project;
};

type Action = {
  label: string;
  icon: typeof CopyIcon;
  run: (() => void) | undefined;
  destructive?: boolean;
};

function sourceActions({ project, environmentId }: ProjectSource): Action[] {
  const target = { project, remote: environmentId };
  return [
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
          },
        ]
      : []),
    {
      label: 'Copy path',
      icon: CopyIcon,
      run: () => copyText(projectPath(project), 'project path'),
    },
    {
      label: 'Rename project',
      icon: PencilIcon,
      run: () => void renameProjectDialog.open({ payload: target }),
    },
    {
      label: 'Walkthrough settings',
      icon: SettingsIcon,
      run: () => void walkthroughSettingsDialog.open({ payload: target }),
    },
    {
      label: 'Remove from Porcelain',
      icon: FolderMinusIcon,
      run: () => void removeProjectDialog.open({ payload: target }),
      destructive: true,
    },
  ];
}

function item({ label, icon: Icon, run, destructive = false }: Action) {
  return (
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
}

function SourceItems({
  source,
  moves = [],
}: {
  source: ProjectSource;
  moves?: readonly Action[];
}) {
  const actions = sourceActions(source);
  return (
    <>
      <DropdownMenuGroup>
        {!source.project.available && (
          <DropdownMenuLabel>
            {projectUnavailableMessage(source.project)}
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
    </>
  );
}

export function ProjectActions({
  projectName,
  sources,
  order,
  className,
}: {
  projectName: string;
  sources: readonly ProjectSource[];
  order?: ProjectOrderActions | undefined;
  className?: string | undefined;
}) {
  const only = sources.length === 1 ? sources[0] : undefined;
  const moves: Action[] = order
    ? [
        { label: 'Move to top', icon: ArrowUpToLineIcon, run: order.top },
        { label: 'Move up', icon: ArrowUpIcon, run: order.up },
        { label: 'Move down', icon: ArrowDownIcon, run: order.down },
      ]
    : [];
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
                  aria-label={
                    only
                      ? `Project actions: ${projectName} · ${only.environmentName}`
                      : `Project actions: ${projectName}`
                  }
                />
              }
            />
          }
        >
          <EllipsisIcon />
        </TooltipTrigger>
        <TooltipContent>Project actions</TooltipContent>
      </Tooltip>
      <DropdownMenuContent>
        {only ? (
          <SourceItems source={only} moves={moves} />
        ) : (
          <>
            <DropdownMenuGroup>
              {sources.map((source) => (
                <DropdownMenuSub key={source.environmentId ?? 'this'}>
                  <DropdownMenuSubTrigger className="cursor-pointer">
                    <EnvironmentGlyph icon={source.environmentIcon} />
                    {source.environmentName}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <SourceItems source={source} />
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              ))}
            </DropdownMenuGroup>
            {moves.length > 0 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>{moves.map(item)}</DropdownMenuGroup>
              </>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
