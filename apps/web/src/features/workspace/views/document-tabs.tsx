import { Button } from '@/components/ui/button';
import { readCommit } from '@porcelain/client/history';
import { useAtomValue } from '@effect/atom-react';
import { AsyncResult } from 'effect/reactivity';
import { Option } from 'effect';
import type { HistoryScope } from '@porcelain/client/history/rules';
import type { Connection } from '@/shared/workspace/connection';
import { TruncatedText } from '@/shared/views/truncated-text';
import { WindowDragRegion } from '@/shared/views/window-drag-region';
import { formatForDisplay } from '@tanstack/react-hotkeys';
import {
  Columns2Icon,
  ChevronDownIcon,
  FileDiffIcon,
  FileTextIcon,
  FilesIcon,
  GitBranchIcon,
  GitPullRequestIcon,
  GitCommitHorizontalIcon,
  FileCodeIcon,
  HistoryIcon,
  ListChecksIcon,
  ListXIcon,
  PinIcon,
  PinOffIcon,
  SquareXIcon,
  Undo2Icon,
  XIcon,
} from 'lucide-react';
import type { KeyboardEvent, ReactNode } from 'react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { Kbd } from '@/components/ui/kbd';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  ScrollAreaRoot,
  ScrollStripViewport,
  ScrollBar,
} from '@/components/ui/scroll-area';
import { shortOid } from '@porcelain/client/history/rules';
import { cn } from '@/shared/lib/utils';
import { Gliding } from '@/shared/views/gliding';
import { parseEntry } from '../rules/documents';
import {
  permanentTab,
  openToSideText,
  REVIEW_TAB,
  type DocumentIds,
} from '../rules/tab-strip';
import { basename, sameNameFolders } from '@porcelain/client/changes/rules';
import { SHORTCUTS } from '@/shared/workspace/shortcuts';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

function revealTab(tab: HTMLElement | null) {
  const viewport = tab?.closest<HTMLElement>('[data-tab-viewport]');
  if (!tab || !viewport) return;
  const chip = tab.getBoundingClientRect();
  const frame = viewport.getBoundingClientRect();
  const left =
    chip.left < frame.left
      ? chip.left - frame.left
      : Math.max(0, chip.right - frame.right);
  viewport.scrollBy({ left });
}

function tabPath(key: string) {
  const ref = parseEntry(key);
  return ref && 'path' in ref ? [ref.path] : [];
}

function describeTab(key: string) {
  const ref = parseEntry(key);
  switch (ref?.kind) {
    case 'review':
      return {
        Icon: ListChecksIcon,
        title: 'Walkthrough',
        hint: 'What changed, one step at a time',
      };
    case 'all-changes':
      return {
        Icon: FileDiffIcon,
        title: 'All changes',
        hint: 'Every changed file',
      };
    case 'code':
      return {
        Icon: FileCodeIcon,
        title: 'Code changes',
        hint: 'Uncommitted changes without supporting files',
      };
    case 'supporting':
      return {
        Icon: FilesIcon,
        title: 'Supporting files',
        hint: 'Changed tests, docs, data, assets and deleted files',
      };
    case 'change':
    case 'branch-file': {
      const comparison =
        ref.kind === 'change' ? 'uncommitted diff' : 'branch diff';
      const label = `${ref.path} · ${comparison}`;
      return {
        Icon: FileDiffIcon,
        title: basename(ref.path),
        accessibleName: label,
        hint: label,
      };
    }
    case 'file':
      return {
        Icon: FileCodeIcon,
        title: basename(ref.path),
        accessibleName: ref.path,
        hint: ref.path,
      };
    case 'commit':
      return {
        Icon: GitCommitHorizontalIcon,
        title: shortOid(ref.oid),
        hint: `Commit ${ref.oid}`,
      };
    case 'branch-code':
      return {
        Icon: FileCodeIcon,
        title: 'Branch code changes',
        hint: 'Branch changes without supporting files',
      };
    case 'branch':
      return {
        Icon: GitBranchIcon,
        title: 'All branch changes',
        hint: 'Every change on the branch',
      };
    case 'pull-request':
      return {
        Icon: GitPullRequestIcon,
        title: `PR #${ref.number}`,
        hint: `Pull request #${ref.number}`,
      };
    case 'graph':
      return {
        Icon: GitBranchIcon,
        title: 'Graph',
        hint: 'Commit graph of the checked-out branch',
      };
    case 'timeline':
      return {
        Icon: HistoryIcon,
        title: `Timeline of ${basename(ref.path)}`,
        accessibleName: `Timeline of ${ref.path}`,
        hint: `${ref.path} · timeline`,
      };
    default:
      return { Icon: FileTextIcon, title: key, hint: key };
  }
}

type TabActions = {
  onActivate: (key: string) => void;
  onClose: (key: string, restoreFocus?: boolean) => void;
  onCloseOthers: (key: string) => void;
  onCloseUnpinned: () => void;
  onTogglePin: (key: string) => void;
  onOpenToSide?: ((key: string) => void) | undefined;
  onReopen?: (() => void) | undefined;
  onClosePane?: (() => void) | undefined;
};

export function DocumentTabs({
  tabs,
  pinned,
  active,
  side,
  leading,
  trailing,
  commitContext,
  ids,
  ...actions
}: TabActions & {
  ids: (key: string) => DocumentIds;
  tabs: readonly string[];
  pinned: readonly string[];
  active: string | null;
  side: 'left' | 'right' | null;
  leading?: ReactNode;
  trailing?: ReactNode;
  commitContext?: { connection: Connection; scope: HistoryScope };
}) {
  const [focusedTab, setFocusedTab] = useState<{
    active: string | null;
    key: string;
  } | null>(null);
  if (focusedTab !== null && focusedTab.active !== active) setFocusedTab(null);
  const tabStop =
    focusedTab !== null && tabs.includes(focusedTab.key)
      ? focusedTab.key
      : (active ?? tabs[0]);
  const folders = sameNameFolders(tabs.flatMap(tabPath));
  const moveTabFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    )
      return;
    const elements = [
      ...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'),
    ];
    const index = elements.findIndex((tab) => tab === event.target);
    if (index < 0) return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const next = elements[(index + step + elements.length) % elements.length];
    const key = next?.dataset.entry;
    if (!next || key === undefined) return;
    setFocusedTab({ active, key });
    next.focus({ preventScroll: true });
    revealTab(next);
  };
  const activateTab = (key: string) => {
    setFocusedTab(null);
    actions.onActivate(key);
  };
  return (
    <div
      data-pane-bar=""
      className={cn(
        'relative flex h-11 shrink-0 items-center gap-1.5 border-b px-2.5 text-ui',
        side !== null && side !== undefined && 'gap-2',
      )}
    >
      <WindowDragRegion />
      {leading !== null && leading !== undefined && (
        <div className="flex shrink-0 items-center">{leading}</div>
      )}
      <div
        role="tablist"
        onKeyDown={moveTabFocus}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setFocusedTab(null);
        }}
        aria-label={
          side === null || side === undefined
            ? 'Open documents'
            : `Open documents, ${side} pane`
        }
        className="flex h-full min-w-0 flex-1 items-center gap-1 overflow-hidden"
      >
        {tabs.includes(REVIEW_TAB) && (
          <span className="flex h-full shrink-0">
            <DocumentTab
              tabKey={REVIEW_TAB}
              ids={ids(REVIEW_TAB)}
              active={active === REVIEW_TAB}
              tabStop={tabStop === REVIEW_TAB}
              pinned={false}
              hasUnpinned={tabs.some(
                (key) => !permanentTab(key) && !pinned.includes(key),
              )}
              hasOthers={tabs.some(
                (key) => !permanentTab(key) && !pinned.includes(key),
              )}
              side={side}
              {...actions}
              onActivate={activateTab}
            />
          </span>
        )}
        <ScrollAreaRoot className="@container/tabs relative h-full min-w-0 flex-1">
          <ScrollStripViewport
            data-tab-viewport=""
            tabIndex={-1}
            className="size-full overflow-y-hidden"
            ref={(viewport) => {
              if (!viewport) return;
              const reveal = () =>
                revealTab(
                  viewport.querySelector<HTMLElement>(
                    '[role="tab"][aria-selected="true"]',
                  ),
                );
              let frame = 0;
              const observer = new ResizeObserver(() => {
                cancelAnimationFrame(frame);
                frame = requestAnimationFrame(reveal);
              });
              observer.observe(viewport);
              return () => {
                cancelAnimationFrame(frame);
                observer.disconnect();
              };
            }}
          >
            <Gliding order={tabs.join()}>
              {(bind) => (
                <div
                  ref={bind}
                  className="flex h-full w-full items-center gap-1 px-1.5"
                >
                  {tabs
                    .filter((key) => !permanentTab(key))
                    .map((key, index) => {
                      const isPinned = pinned.includes(key);
                      const endOfPinned =
                        isPinned &&
                        !pinned.includes(tabs[index + 1] ?? '') &&
                        index < tabs.length - 1;
                      const document = parseEntry(key);
                      const tabProps = {
                        tabKey: key,
                        folder: folders.get(tabPath(key)[0] ?? ''),
                        ids: ids(key),
                        active: key === active,
                        tabStop: key === tabStop,
                        pinned: isPinned,
                        hasUnpinned: tabs.some(
                          (item) =>
                            !permanentTab(item) && !pinned.includes(item),
                        ),
                        hasOthers: tabs.some(
                          (item) =>
                            item !== key &&
                            !permanentTab(item) &&
                            !pinned.includes(item),
                        ),
                        side,
                        ...actions,
                        onActivate: activateTab,
                      };
                      return (
                        <span
                          key={key}
                          className={cn(
                            'flex h-full items-center',
                            key === active ? 'shrink-0' : 'min-w-18 shrink',
                          )}
                        >
                          {commitContext && document?.kind === 'commit' ? (
                            <CommitTab
                              {...tabProps}
                              commitContext={commitContext}
                              oid={document.oid}
                            />
                          ) : (
                            <DocumentTab {...tabProps} />
                          )}
                          {endOfPinned && (
                            <span
                              aria-hidden="true"
                              className="mx-0.5 h-4 w-px shrink-0 bg-border"
                            />
                          )}
                        </span>
                      );
                    })}
                </div>
              )}
            </Gliding>
          </ScrollStripViewport>
          <ScrollBar
            orientation="horizontal"
            className="absolute inset-x-0 bottom-0 data-horizontal:h-1.5"
          />
        </ScrollAreaRoot>
      </div>
      {tabs.length > 1 && (
        <DropdownMenu>
          <Tooltip hoverable={false}>
            <TooltipTrigger
              render={
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="sm"
                      className="shrink-0"
                      aria-label="Open document list"
                    />
                  }
                />
              }
            >
              <span className="tabular-nums">
                {tabs.length}
                <span className="max-sm:hidden"> tabs</span>
              </span>
              <ChevronDownIcon data-icon="inline-end" />
            </TooltipTrigger>
            <TooltipContent>Open document list</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end">
            <DropdownMenuRadioGroup
              value={active ?? ''}
              onValueChange={(key: unknown) => {
                if (typeof key === 'string' && tabs.includes(key))
                  actions.onActivate(key);
              }}
            >
              {tabs.map((key) => {
                const {
                  Icon,
                  title,
                  hint,
                  accessibleName = title,
                } = describeTab(key);
                return (
                  <DropdownMenuRadioItem
                    key={key}
                    value={key}
                    closeOnSelect
                    aria-label={accessibleName}
                    className="items-start"
                  >
                    <Icon className="mt-0.5" />
                    <span className="min-w-0 whitespace-normal break-all">
                      {hint}
                    </span>
                    {pinned.includes(key) && (
                      <PinIcon aria-label="Pinned" className="mt-0.5" />
                    )}
                  </DropdownMenuRadioItem>
                );
              })}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {trailing !== null && trailing !== undefined && (
        <div className="relative flex shrink-0 items-center gap-1">
          {trailing}
        </div>
      )}
    </div>
  );
}

function DocumentTab({
  tabKey,
  folder,
  commitSubject,
  ids,
  active,
  tabStop,
  pinned,
  hasUnpinned,
  hasOthers,
  side,
  onActivate,
  onClose,
  onCloseOthers,
  onCloseUnpinned,
  onTogglePin,
  onOpenToSide,
  onReopen,
  onClosePane,
}: TabActions & {
  tabKey: string;
  folder?: string | undefined;
  ids: DocumentIds;
  commitSubject?: string | undefined;
  active: boolean;
  tabStop: boolean;
  pinned: boolean;
  hasUnpinned: boolean;
  hasOthers: boolean;
  side: 'left' | 'right' | null;
}) {
  const { Icon, title, hint, accessibleName = title } = describeTab(tabKey);
  const tabTitle = commitSubject ? `${title} ${commitSubject}` : title;
  const tabHint = commitSubject ? `${hint} · ${commitSubject}` : hint;
  const [movingFocus, setMovingFocus] = useState(false);
  const openToSideLabel = openToSideText(side);
  const activateTab = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onActivate(tabKey);
    }
  };

  return (
    <span className="inline-flex h-full min-w-0 flex-1">
      <ContextMenu
        onOpenChange={(open) => {
          if (open) setMovingFocus(false);
        }}
      >
        <TruncatedText
          className="min-w-0 flex-1"
          text={pinned ? `${tabHint} · pinned` : tabHint}
          disclose="always"
          renderTrigger={(label) => (
            <ContextMenuTrigger
              render={
                <div
                  ref={(tab) => {
                    if (active) revealTab(tab);
                  }}
                  role="tab"
                  id={ids.tab}
                  aria-controls={active ? ids.panel : undefined}
                  tabIndex={tabStop ? 0 : -1}
                  aria-selected={active}
                  aria-label={commitSubject ? tabTitle : accessibleName}
                  data-entry={tabKey}
                  className={cn(
                    'group relative flex h-full min-w-0 max-w-[min(100cqw,calc(var(--spacing)*45))] cursor-default items-center gap-1.5 rounded-sm px-2.5 text-caption font-medium outline-none transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring',
                    active
                      ? 'text-foreground after:pointer-events-none after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                    active && !permanentTab(tabKey) && !pinned && 'pr-0.5',
                  )}
                  onClick={() => onActivate(tabKey)}
                  onAuxClick={(event) => {
                    if (
                      event.button === 1 &&
                      !pinned &&
                      !permanentTab(tabKey)
                    ) {
                      event.preventDefault();
                      onClose(tabKey);
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.target === event.currentTarget)
                      activateTab(event);
                  }}
                />
              }
            >
              <Icon
                className="size-3.5 shrink-0"
                strokeWidth={permanentTab(tabKey) ? 1.75 : undefined}
              />
              {label}
              {!permanentTab(tabKey) && pinned && (
                <Tooltip hoverable={false}>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        tabIndex={-1}
                        aria-label={`Unpin ${title}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          onTogglePin(tabKey);
                        }}
                        variant="ghost"
                        size="icon-xs"
                      />
                    }
                  >
                    <PinIcon className="size-3" />
                  </TooltipTrigger>
                  <TooltipContent>{`Unpin ${title}`}</TooltipContent>
                </Tooltip>
              )}
              {!permanentTab(tabKey) && active && (
                <Tooltip hoverable={false}>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        tabIndex={-1}
                        aria-label={`Close ${title}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          onClose(tabKey);
                        }}
                        variant="ghost"
                        size="icon-xs"
                        className="mr-0.5"
                      />
                    }
                  >
                    <XIcon className="size-3" />
                  </TooltipTrigger>
                  <TooltipContent>
                    {`Close ${title}`}
                    <Kbd>{formatForDisplay(SHORTCUTS.closeTab)}</Kbd>
                  </TooltipContent>
                </Tooltip>
              )}
            </ContextMenuTrigger>
          )}
        >
          {folder && (
            <span className="font-normal text-muted-foreground">{folder}/</span>
          )}
          {tabTitle}
        </TruncatedText>
        <ContextMenuContent finalFocus={movingFocus ? 'none' : 'trigger'}>
          <ContextMenuItem
            disabled={permanentTab(tabKey)}
            onSelect={() => onTogglePin(tabKey)}
          >
            {pinned ? <PinOffIcon /> : <PinIcon />}
            {pinned ? 'Unpin' : 'Pin'}
          </ContextMenuItem>
          <ContextMenuItem
            disabled={onOpenToSide === undefined || permanentTab(tabKey)}
            onSelect={() => {
              flushSync(() => setMovingFocus(true));
              onOpenToSide?.(tabKey);
            }}
          >
            <Columns2Icon />
            {openToSideLabel}
            <ContextMenuShortcut>
              {formatForDisplay(SHORTCUTS.openToSide)}
            </ContextMenuShortcut>
          </ContextMenuItem>
          {onClosePane && (
            <ContextMenuItem onSelect={onClosePane}>
              <Columns2Icon />
              Close pane
            </ContextMenuItem>
          )}
          <ContextMenuSeparator />
          <ContextMenuItem
            disabled={permanentTab(tabKey)}
            onSelect={() => onClose(tabKey, true)}
          >
            <XIcon />
            Close
            <ContextMenuShortcut>
              {formatForDisplay(SHORTCUTS.closeTab)}
            </ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem
            disabled={!hasOthers}
            onSelect={() => onCloseOthers(tabKey)}
          >
            <SquareXIcon />
            Close others
          </ContextMenuItem>
          <ContextMenuItem disabled={!hasUnpinned} onSelect={onCloseUnpinned}>
            <ListXIcon />
            Close unpinned
          </ContextMenuItem>
          <ContextMenuItem
            disabled={onReopen === undefined}
            onSelect={() => {
              flushSync(() => setMovingFocus(true));
              onReopen?.();
            }}
          >
            <Undo2Icon />
            Reopen closed tab
            <ContextMenuShortcut>
              {formatForDisplay(SHORTCUTS.reopenTab)}
            </ContextMenuShortcut>
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    </span>
  );
}

function CommitTab(
  props: Parameters<typeof DocumentTab>[0] & {
    commitContext: { connection: Connection; scope: HistoryScope };
    oid: string;
  },
) {
  const { commitContext, oid, ...tab } = props;
  const result = useAtomValue(readCommit({ ...commitContext, oid, parent: 1 }));
  const commit = Option.getOrUndefined(AsyncResult.value(result));
  return <DocumentTab {...tab} commitSubject={commit?.commit.subject} />;
}
