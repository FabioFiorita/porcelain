import type { ReactNode } from 'react';
import {
  counted,
  type PileArea,
  type PiledFile,
  type PileTotals,
  type ReviewPile,
  type ReviewScope,
} from '@porcelain/client/changes/rules';
import { TruncatedText } from '@/shared/views/truncated-text';
import { cn } from '@/shared/lib/utils';
import type { ConnectionContext } from '@/shared/workspace/connection';
import type { SortedBranch } from '../queries/piles';
import type { DocumentRef, OpenDocument } from '../rules/documents';
import { ChangeCounts } from './change-counts';
import { MarkAllReviewed } from './reviewed-control';

const READING = ['code', 'tests'];

const lines = ({ additions, deletions }: PileTotals) => additions + deletions;

export function PileList({
  scope,
  context,
  sorted: { files, piles, range },
  onOpen,
}: {
  scope: ReviewScope;
  context: ConnectionContext;
  sorted: SortedBranch;
  onOpen: OpenDocument;
}) {
  const reading = piles
    .filter(({ id }) => READING.includes(id))
    .reduce((sum, pile) => sum + pile.files.length, 0);
  const reviewed = piles.reduce((sum, { totals }) => sum + totals.reviewed, 0);
  const most = Math.max(1, ...piles.map(({ totals }) => lines(totals)));
  const markAll = (entries: readonly PiledFile[]) => (
    <MarkAllReviewed
      compact
      scope={scope}
      context={context}
      entries={entries}
      range={range}
    />
  );
  return (
    <>
      <p className="max-w-reading text-prose">
        {`${reading} of ${counted(files.length, 'file')} hold code or tests to read.`}
        {reading < files.length &&
          ` The other ${files.length - reading} were moved, removed, got a small edit or hold docs and settings, so you can check them as a group.`}
      </p>
      <Progress
        className="mt-4 h-1.5 max-w-reading"
        reviewed={reviewed}
        total={files.length}
      />
      <p className="mt-1.5 text-caption text-muted-foreground tabular-nums">
        {`${reviewed} of ${counted(files.length, 'file')} reviewed`}
      </p>
      <ul aria-label="Branch overview" className="mt-6 divide-y border-y">
        {piles.map((pile) => (
          <li key={pile.id} className="py-1.5">
            <PileRow
              pile={pile}
              most={most}
              onOpen={onOpen}
              action={markAll(pile.files)}
            />
            {pile.areas.length > 0 && (
              <ul aria-label={`Folders in ${pile.name}`} className="pb-1.5">
                {pile.areas.map((area) => (
                  <li key={area.folder}>
                    <AreaRow
                      pile={pile}
                      area={area}
                      most={most}
                      onOpen={onOpen}
                      action={markAll(area.files)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function PileRow({
  pile,
  ...props
}: Omit<RowProps, 'document' | 'label' | 'counted' | 'children'> & {
  pile: ReviewPile;
}) {
  return (
    <Row
      {...props}
      document={{ kind: 'pile', pile: pile.id }}
      label={pile.name}
      counted={pile}
      className="py-2"
    >
      <span className="block text-card-title font-semibold">{pile.name}</span>
      <span className="block text-caption text-muted-foreground">
        {pile.about}
      </span>
    </Row>
  );
}

function AreaRow({
  pile,
  area,
  ...props
}: Omit<RowProps, 'document' | 'label' | 'counted' | 'children'> & {
  pile: ReviewPile;
  area: PileArea;
}) {
  const folder = area.folder || 'Project folder';
  return (
    <Row
      {...props}
      document={{ kind: 'pile', pile: pile.id, folder: area.folder }}
      label={`${pile.name} in ${folder}`}
      counted={area}
      className="py-1 pl-6"
    >
      <TruncatedText
        className="block font-mono text-caption"
        cut="start"
        text={folder}
      />
    </Row>
  );
}

type RowProps = {
  document: DocumentRef;
  label: string;
  counted: Pick<ReviewPile, 'files' | 'totals'>;
  most: number;
  onOpen: OpenDocument;
  action: ReactNode;
  className?: string;
  children: ReactNode;
};

function Row({
  document,
  label,
  counted: { files, totals },
  most,
  onOpen,
  action,
  className,
  children,
}: RowProps) {
  const done = totals.reviewed === files.length;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <button
        type="button"
        aria-label={`${label}, ${counted(files.length, 'file')}, ${totals.reviewed} reviewed`}
        onClick={(event) => onOpen(document, { toSide: event.altKey })}
        className={cn(
          'flex min-w-0 flex-1 items-center gap-4 rounded-md px-2 text-left tabular-nums outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',
          done && 'text-muted-foreground',
          className,
        )}
      >
        <span className="min-w-0 flex-1">{children}</span>
        <span className="hidden w-28 shrink-0 justify-end @2xl/pane:flex">
          <ChangeCounts counts={totals} />
        </span>
        <Lines totals={totals} most={most} />
        <span className="w-20 shrink-0 text-right text-caption">
          {totals.reviewed > 0
            ? `${totals.reviewed} of ${files.length}`
            : counted(files.length, 'file')}
        </span>
      </button>
      {action}
    </div>
  );
}

function Lines({ totals, most }: { totals: PileTotals; most: number }) {
  const share = (count: number) => `${(count / most) * 100}%`;
  return (
    <span
      aria-hidden
      className="hidden h-1.5 w-20 shrink-0 gap-0.5 @3xl/pane:flex"
    >
      {totals.additions > 0 && (
        <span
          className="min-w-0.5 rounded-xs bg-add-fg"
          style={{ width: share(totals.additions) }}
        />
      )}
      {totals.deletions > 0 && (
        <span
          className="min-w-0.5 rounded-xs bg-del-fg"
          style={{ width: share(totals.deletions) }}
        />
      )}
    </span>
  );
}

function Progress({
  reviewed,
  total,
  className,
}: {
  reviewed: number;
  total: number;
  className: string;
}) {
  return (
    <div
      role="progressbar"
      aria-label="Files reviewed"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={reviewed}
      className={cn('overflow-hidden rounded-full bg-muted', className)}
    >
      <div
        className="h-full origin-left rounded-full bg-primary transition-transform duration-base"
        style={{ transform: `scaleX(${total === 0 ? 0 : reviewed / total})` }}
      />
    </div>
  );
}
