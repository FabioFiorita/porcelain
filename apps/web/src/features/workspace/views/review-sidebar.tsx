import { TruncatedText } from '@/shared/views/truncated-text';
import { cn } from '@/shared/lib/utils';
import { leaveOnPress } from '@/shared/lib/motion';
import { useAtomValue } from '@effect/atom-react';
import { ALL_CHANGES, surfaceEntry, surfaceTitles } from '../rules/documents';
import { readyEntry } from '../store';
import { useElement } from '@/shared/hooks/use-element';
import type { ReactNode } from 'react';
import {
  FileDiffIcon,
  FolderTreeIcon,
  HistoryIcon,
  ListChecksIcon,
} from 'lucide-react';

import { FileNavigation } from '@/features/files/index';
import { HistoryNavigation } from '@/features/history/index';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

import type { OpenDocument } from '../rules/documents';
import type { ReviewScope } from '@porcelain/client/changes/rules';
import {
  type ChangeScope,
  isSurface,
  type Surface,
} from '@/shared/workspace/search';
import { ReviewBoundary } from './review-boundary';
import { SurfacePending } from './document-pending';
import { StateNotice } from '@/shared/views/state-notice';
import type { ReviewIndexProps } from './review-index';
import type { ComponentType } from 'react';
import { type ConnectionContext } from '@/shared/workspace/connection';

type ChangesScope = {
  scope: ChangeScope;
  base: string | undefined;
  onScope: (scope: ChangeScope) => void;
  onBase: (base: string | undefined) => void;
};

type SidebarProps = {
  changesNavigation: ComponentType<ReviewIndexProps>;
  scope: ReviewScope;
  context: ConnectionContext;
  worktreePath: string;
  surface: Surface;
  activeEntry: string | undefined;
  available: boolean;
  onOpen: OpenDocument;
  onFilesMoved: (from: string, to: string) => void;
  onFilesRemoved: (path: string) => void;
  sideLabel: string;
  changes: ChangesScope;
};

export function ReviewSidebar({
  layout,
  still,
  onSurface,
  ...props
}: SidebarProps & {
  layout: 'docked' | 'sheet';
  still: boolean;
  onSurface: (surface: Surface) => void;
}) {
  return (
    <SidePanel
      layout={layout}
      still={still}
      surfaces={SURFACES}
      names={surfaceNames()}
      published={false}
      surface={props.surface}
      onSurface={onSurface}
    >
      {(actionsTarget) => (
        <SidebarSurface {...props} actionsTarget={actionsTarget} />
      )}
    </SidePanel>
  );
}

function SidePanel({
  layout,
  still,
  surfaces,
  names,
  published,
  surface,
  onSurface,
  children,
}: {
  layout: 'docked' | 'sheet';
  still: boolean;
  surfaces: readonly Surface[];
  names: Record<Surface, string>;
  published: boolean;
  surface: Surface;
  onSurface: (surface: Surface) => void;
  children: (actionsTarget: HTMLElement | null) => ReactNode;
}) {
  const { element: actionsTarget, attach: setActionsTarget } =
    useElement<HTMLDivElement>();
  const toolbar = (
    <div
      ref={setActionsTarget}
      className="ml-auto flex shrink-0 items-center gap-0.5"
    />
  );
  const content = children(actionsTarget);
  return (
    <aside
      ref={layout === 'docked' ? leaveOnPress : undefined}
      aria-label="Review sidebar"
      data-testid="review-sidebar"
      className={cn(
        'flex h-full min-h-0 flex-col overflow-hidden rounded-paper bg-card shadow-paper',
        layout === 'docked' &&
          !still &&
          'motion-safe:animate-in motion-safe:fade-in-40 motion-safe:slide-in-from-right-2 duration-base ease-out',
      )}
    >
      {layout === 'docked' ? (
        <>
          <header
            id={SIDE_PANEL_HEADER}
            role="group"
            aria-label={names[surface]}
            tabIndex={-1}
            className="flex h-11 shrink-0 items-center gap-1 rounded-t-paper border-b pr-2.5 pl-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            <TruncatedText
              className="text-ui leading-5 font-semibold"
              render={<h2 />}
              text={names[surface]}
            />
            {toolbar}
          </header>
          <div className="min-h-0 flex-1 text-sm">{content}</div>
        </>
      ) : (
        <Tabs
          value={surface}
          onValueChange={(value) => {
            if (isSurface(value)) onSurface(value);
          }}
          className="min-h-0 flex-1"
        >
          <div className="flex h-11 shrink-0 items-center gap-1 border-b px-1.5">
            <TabsList className="h-8 min-w-0 flex-1">
              {surfaces.map((value) => (
                <TruncatedText
                  key={value}
                  text={names[value]}
                  renderTrigger={(label) => (
                    <TabsTrigger value={value} className="min-w-0">
                      <SurfaceIcon
                        published={published}
                        surface={value}
                        className="size-3.5 shrink-0"
                      />
                      {label}
                    </TabsTrigger>
                  )}
                />
              ))}
            </TabsList>
            {toolbar}
          </div>
          <TabsContent value={surface} className="min-h-0 overflow-hidden">
            {content}
          </TabsContent>
        </Tabs>
      )}
    </aside>
  );
}

export const SIDE_PANEL_HEADER = 'side-panel-header';

export const SURFACES: readonly Surface[] = ['files', 'changes', 'history'];

export function surfaceNames() {
  return surfaceTitles;
}

export function SurfaceIcon({
  published,
  surface,
  className,
}: {
  published: boolean;
  surface: Surface;
  className?: string;
}) {
  if (surface === 'files') return <FolderTreeIcon className={className} />;
  if (surface === 'history') return <HistoryIcon className={className} />;
  return published ? (
    <ListChecksIcon className={className} />
  ) : (
    <FileDiffIcon className={className} />
  );
}

function SidebarSurface({
  changesNavigation: ReviewIndex,
  scope,
  context,
  worktreePath,
  surface,
  activeEntry,
  available,
  onOpen,
  onFilesMoved,
  onFilesRemoved,
  sideLabel,
  changes,
  actionsTarget,
}: SidebarProps & { actionsTarget: HTMLElement | null }) {
  const ready = useAtomValue(readyEntry);
  if (!available)
    return (
      <div className="p-3">
        <StateNotice message="This worktree is unavailable." />
      </div>
    );

  const content = (
    <ReviewBoundary
      connection={context.connection}
      scope={scope}
      pending={<SurfacePending surface={surface} />}
      documentKey={surface}
      ready={ready === surfaceEntry(surface)}
    >
      {surface === 'changes' && (
        <ReviewIndex
          scope={scope}
          context={context}
          activeEntry={activeEntry}
          onOpen={onOpen}
          sideLabel={sideLabel}
          changeScope={changes.scope}
          base={changes.base}
          onChangeScope={changes.onScope}
          onBase={changes.onBase}
        />
      )}
      {surface === 'files' && (
        <FileNavigation
          scope={scope}
          context={context}
          worktreePath={worktreePath}
          selected={
            activeEntry?.startsWith('file:') ? activeEntry.slice(5) : ''
          }
          onOpen={onOpen}
          onMoved={onFilesMoved}
          onTrashed={onFilesRemoved}
          sideLabel={sideLabel}
          actionsTarget={actionsTarget}
        />
      )}
      {surface === 'history' && (
        <HistoryNavigation
          scope={scope}
          connection={context.connection}
          selected={
            activeEntry?.startsWith('commit:') ? activeEntry.slice(7) : ''
          }
          onSelect={(oid, toSide) =>
            onOpen(
              { kind: 'commit', oid },
              {
                toSide: toSide === true,
                preserveFocus: true,
              },
            )
          }
          sideLabel={sideLabel}
          onOpenGraph={() => onOpen({ kind: 'graph' })}
          onOpenChanges={() => onOpen(ALL_CHANGES)}
        />
      )}
    </ReviewBoundary>
  );
  return surface === 'changes' ? (
    <ScrollArea className="h-full">{content}</ScrollArea>
  ) : (
    <div className="flex h-full min-h-0 flex-col">{content}</div>
  );
}
