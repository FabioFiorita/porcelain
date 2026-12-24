import { useAtomValue } from '@effect/atom-react';
import { minuteClock } from '@porcelain/client/history';
import { TruncatedText } from '@/shared/views/truncated-text';
import { relativeTime } from '@porcelain/client/history/rules';
import { Columns2Icon, CopyIcon, GitMergeIcon } from 'lucide-react';
import { useState, type MouseEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Badge } from '@/components/ui/badge';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { cn } from '@/shared/lib/utils';
import { copyText } from '@/shared/workspace/copy';
import {
  commitMessage,
  isCurrentBranch,
  type CommitRef,
  shortOid,
  shownRefs,
  type CommitSummary,
} from '@porcelain/client/history/rules';
import { CommitRefs } from './commit-refs';

export type CommitRowLayout = 'stacked' | 'columns';

export function CommitRow({
  commit,
  selected,
  height,
  inset,
  layout = 'stacked',
  head = false,
  headRef,
  onSelect,
  openToSide,
  children,
}: {
  commit: CommitSummary;
  selected: boolean;
  height?: number | undefined;
  inset?: number | undefined;
  layout?: CommitRowLayout;
  head?: boolean;
  headRef?: string | undefined;
  onSelect: (toSide?: boolean) => void;
  openToSide?: { label: string; open: () => void };
  children?: ReactNode;
}) {
  const [openingSide, setOpeningSide] = useState(false);
  const select = (event: MouseEvent<HTMLButtonElement>) =>
    onSelect(openToSide !== undefined && event.altKey);
  const current = (ref: CommitRef) => isCurrentBranch(ref, headRef);
  const refs = shownRefs(commit.refs).toSorted(
    (left, right) => Number(current(right)) - Number(current(left)),
  );
  const headBadge = head ? (
    <Badge variant="brand" className="relative shrink-0">
      HEAD
    </Badge>
  ) : null;
  const subject = (
    <span
      className={cn(
        'flex min-w-0 items-center gap-1 text-ui leading-4.5 font-normal',
        layout === 'stacked' && 'font-medium',
      )}
    >
      {commit.parentOids.length > 1 && (
        <GitMergeIcon
          aria-label="Merge commit"
          className="size-3.5 shrink-0 text-muted-foreground"
        />
      )}
      <TruncatedText text={commit.subject} />
      {layout === 'stacked' && headBadge}
    </span>
  );
  const now = useAtomValue(minuteClock);
  const age = relativeTime(commit.author.timestamp, now);
  return (
    <ContextMenu
      onOpenChange={(open) => {
        if (open) setOpeningSide(false);
      }}
    >
      <ContextMenuTrigger
        render={
          <div
            style={{ height, paddingLeft: inset }}
            className={cn(
              'relative flex w-full rounded-lg px-2 text-left transition-colors hover:bg-accent has-[button:focus-visible]:ring-2 has-[button:focus-visible]:ring-ring/60',
              layout === 'stacked'
                ? 'flex-col justify-center gap-0.5'
                : 'items-center gap-3',
              height === undefined && 'py-1.5',
              selected && 'bg-selection hover:bg-selection',
            )}
          />
        }
      >
        {layout === 'stacked' ? (
          <div className="flex min-w-0 items-start gap-1.5">
            <button
              type="button"
              aria-pressed={selected}
              onClick={select}
              className="block min-w-0 flex-1 text-left outline-none before:absolute before:inset-0 before:rounded-lg"
            >
              {subject}
              <span
                style={{ left: inset }}
                className="absolute inset-x-2 mt-0.5 flex min-w-0 items-baseline gap-1.5 text-caption leading-4 text-muted-foreground"
              >
                <code className="shrink-0 font-mono text-2xs text-foreground-2">
                  {shortOid(commit.oid)}
                </code>
                <TruncatedText text={commit.author.name} />
                <span aria-hidden="true">·</span>
                <span className="shrink-0 tabular-nums">{age}</span>
              </span>
              <span aria-hidden="true" className="mt-0.5 block h-4" />
              {children !== undefined && (
                <span className="flex min-w-0">{children}</span>
              )}
            </button>
            {refs.length > 0 && (
              <div className="flex h-4.5 max-w-2/5 min-w-0 shrink-0 flex-col justify-center">
                <CommitRefs
                  refs={refs}
                  current={current}
                  onOpenCommit={select}
                />
              </div>
            )}
          </div>
        ) : (
          <>
            <code className="hidden w-16 shrink-0 font-mono text-2xs text-muted-foreground @md/graph:block">
              {shortOid(commit.oid)}
            </code>
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <button
                type="button"
                aria-pressed={selected}
                onClick={select}
                className="flex min-w-0 items-center text-left outline-none before:absolute before:inset-0 before:rounded-lg"
              >
                {subject}
                <span className="sr-only">
                  {` ${shortOid(commit.oid)} ${commit.author.name} ${age}`}
                </span>
              </button>
              {headBadge}
              <div className="max-w-2/5 min-w-0 shrink-0 overflow-hidden">
                {refs.length > 0 && (
                  <CommitRefs
                    refs={refs}
                    current={current}
                    onOpenCommit={select}
                  />
                )}
              </div>
            </div>
            <TruncatedText
              className="hidden w-28 shrink-0 text-xs text-muted-foreground @2xl/graph:block @3xl/graph:w-40"
              text={commit.author.name}
            />
            <span
              aria-hidden="true"
              className="w-16 shrink-0 text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums"
            >
              {age}
            </span>
          </>
        )}
      </ContextMenuTrigger>
      <ContextMenuContent finalFocus={openingSide ? 'none' : 'trigger'}>
        {openToSide && (
          <ContextMenuItem
            onSelect={() => {
              flushSync(() => setOpeningSide(true));
              openToSide.open();
            }}
          >
            <Columns2Icon />
            {openToSide.label}
          </ContextMenuItem>
        )}
        <ContextMenuItem onSelect={() => copyText(commit.oid, 'commit id')}>
          <CopyIcon />
          Copy commit id
        </ContextMenuItem>
        <ContextMenuItem
          onSelect={() => copyText(commitMessage(commit), 'commit message')}
        >
          <CopyIcon />
          Copy message
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
