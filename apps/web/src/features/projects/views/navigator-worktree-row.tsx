import { Fragment, type ReactNode, type Ref } from 'react';
import { compactRelativeTime } from '@porcelain/client/history/rules';
import {
  navigatorBranchParts,
  navigatorCardChangesLabel,
  navigatorChecksLabel,
  navigatorEntryLabel,
  navigatorRowSubtitle,
  navigatorRowTitle,
  navigatorUncommittedLabel,
  type NavigatorEntry,
} from '@porcelain/client/projects/rules';
import type { ConnectionContext } from '@/shared/workspace/connection';
import { TruncatedText } from '@/shared/views/truncated-text';
import { Button } from '@/components/ui/button';
import { SidebarMenuItem } from '@/components/ui/sidebar';
import { cn } from '@/shared/lib/utils';
import { NavigatorRowMenu } from './navigator-row-menu';

type Props = {
  entry: NavigatorEntry;
  active: boolean;
  project?: { actions: ReactNode; identity: string } | undefined;
  showEnvironment: boolean;
  unavailable: boolean;
  attach: Ref<HTMLButtonElement> | undefined;
  context: ConnectionContext;
  onOpen: () => void;
  onOpenPullRequest: () => void;
  onRetryChanges: () => void;
};

const quiet = 'text-2xs font-normal text-muted-foreground tabular-nums';
export const summaryReveal =
  'not-pointer-fine:mr-6 pointer-fine:group-hover/heading:invisible pointer-fine:group-focus-within/heading:invisible pointer-fine:group-has-[[aria-haspopup=menu][aria-expanded=true]]/heading:invisible';

export function NavigatorWorktreeRow({
  entry,
  active,
  project,
  showEnvironment,
  unavailable,
  attach,
  context,
  onOpen,
  onOpenPullRequest,
  onRetryChanges,
}: Props) {
  const review =
    entry.pullRequest.state === 'available' ? entry.pullRequest : undefined;
  const title = navigatorRowTitle(entry);
  const subtitle = navigatorRowSubtitle(entry, {
    compact: project !== undefined,
  });
  const failed =
    review?.checks?.state === 'available' && review.checks.result === 'failed';
  const failedLabel = failed
    ? `Checks failed${review ? ` on #${review.number}` : ''}`
    : undefined;
  const changes =
    entry.changes.state === 'available' && entry.changes.count > 0
      ? entry.changes.count
      : undefined;
  const age = entry.headCommittedAt
    ? compactRelativeTime(entry.headCommittedAt, Date.now())
    : undefined;
  const { prefix, slug, end } = project
    ? { prefix: '', slug: entry.projectName, end: '' }
    : navigatorBranchParts(entry.name);
  const disclosure = [
    project?.identity,
    !project && showEnvironment ? entry.environmentName : undefined,
    title,
    entry.name !== title ? entry.name : undefined,
    entry.path,
    project && changes !== undefined
      ? navigatorCardChangesLabel(entry.changes)
      : undefined,
    unavailable ? 'Unavailable' : undefined,
    failedLabel,
  ]
    .filter(Boolean)
    .join(' · ');
  const label = `${navigatorEntryLabel(entry)}${failedLabel ? `, ${failedLabel.toLowerCase()}` : ''}${active ? ', Current' : ''}`;
  const summary = project
    ? [
        changes === undefined ? undefined : navigatorUncommittedLabel(changes),
        age,
      ]
        .filter(Boolean)
        .join(' · ')
    : age;
  const line = (piece: (part: (typeof subtitle)[number]) => ReactNode) => (
    <span
      className={cn(
        '-mt-1 flex h-5 min-w-0 items-center gap-1 pr-2 pb-1 leading-4',
        quiet,
        project ? 'pl-2' : 'pl-3',
      )}
    >
      {subtitle.map((part, index) => (
        <Fragment key={part.kind}>
          {index > 0 && (
            <span aria-hidden="true" className="shrink-0">
              ·
            </span>
          )}
          {piece(part)}
        </Fragment>
      ))}
    </span>
  );
  const linked = subtitle.some((part) => part.kind === 'pull-request');
  const firstLine = project ? 'h-8 pl-2' : 'h-7 pl-3';
  return (
    <SidebarMenuItem className={project ? 'group/heading' : undefined}>
      <NavigatorRowMenu
        onRetryChanges={onRetryChanges}
        entry={entry}
        context={context}
      >
        <div
          data-navigator-card=""
          className={cn(
            'grid min-w-0 rounded-md',
            active ? 'bg-selection' : 'hover:bg-accent',
          )}
        >
          <TruncatedText
            text={disclosure}
            disclose="always"
            renderTrigger={(_label, clip) => (
              <button
                type="button"
                ref={attach}
                disabled={!entry.available}
                data-sidebar="menu-button"
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                onClick={onOpen}
                className="col-start-1 row-start-1 flex min-w-0 cursor-pointer flex-col rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-default disabled:opacity-50"
              >
                <span
                  className={cn(
                    'flex min-w-0 items-center gap-2 pr-2',
                    firstLine,
                  )}
                >
                  <span
                    className={cn(
                      'flex min-w-0 flex-1 leading-5',
                      project
                        ? 'text-ui font-semibold text-foreground'
                        : 'text-ui',
                    )}
                  >
                    {prefix && (
                      <span className="shrink-0 text-muted-foreground">
                        {prefix}
                      </span>
                    )}
                    {clip(
                      slug,
                      cn(
                        'min-w-0',
                        !project &&
                          (active ? 'text-foreground' : 'text-foreground-2'),
                      ),
                      project ? 'end' : { keep: end },
                    )}
                  </span>
                  {summary && (
                    <span
                      className={cn(
                        'shrink-0 leading-5',
                        quiet,
                        project && summaryReveal,
                      )}
                    >
                      {summary}
                    </span>
                  )}
                </span>
                {subtitle.length > 0 &&
                  line((part) =>
                    part.kind === 'title' ? (
                      clip(part.text, 'min-w-0')
                    ) : (
                      <span
                        data-text={part.text}
                        className={cn(
                          'shrink-0',
                          part.kind === 'pull-request' &&
                            cn(
                              pullRequestText(part),
                              'invisible before:content-[attr(data-text)]',
                            ),
                        )}
                      >
                        {part.kind === 'changes' && part.text}
                      </span>
                    ),
                  )}
              </button>
            )}
          />
          {linked && (
            <span className="pointer-events-none invisible col-start-1 row-start-1 flex min-w-0 flex-col">
              <span className={firstLine} />
              {line((part) =>
                part.kind === 'pull-request' ? (
                  <Button
                    variant="link"
                    size="flush"
                    className={cn(
                      'pointer-events-auto visible h-4 cursor-pointer border-0 text-2xs tabular-nums underline-offset-2',
                      pullRequestText(part),
                    )}
                    aria-label={`Open PR #${part.number} · ${entry.projectName} · ${entry.environmentName} · ${navigatorChecksLabel(review?.checks)}${part.merged ? ' · Merged' : ''}`}
                    data-merged={part.merged ? '' : undefined}
                    onClick={onOpenPullRequest}
                  >
                    {part.text}
                  </Button>
                ) : (
                  <span
                    data-text={part.text}
                    className={cn(
                      'whitespace-nowrap before:content-[attr(data-text)]',
                      part.kind === 'title'
                        ? 'min-w-0 overflow-hidden'
                        : 'shrink-0',
                    )}
                  />
                ),
              )}
            </span>
          )}
        </div>
      </NavigatorRowMenu>
      {project && (
        <span className="absolute top-0 right-1 flex h-8 w-6 items-center justify-end">
          {project.actions}
        </span>
      )}
    </SidebarMenuItem>
  );
}

function pullRequestText(part: { failed: boolean }) {
  return part.failed
    ? 'font-medium text-del-fg'
    : 'font-normal text-muted-foreground';
}
