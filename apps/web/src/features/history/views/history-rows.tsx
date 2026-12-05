import {
  HISTORY_GRAPH_ROW_GAP,
  HISTORY_GRAPH_ROW_HEIGHT,
  HISTORY_ROW_HEIGHT,
} from '@/config/limits';
import { historyBoundary } from '@porcelain/client/history/rules';
import {
  FULL_GUTTER,
  PANEL_GUTTER,
  historyGraphWidth,
  layoutGraph,
} from '../rules/graph';
import { AsyncResult } from 'effect/reactivity';
import { Button } from '@/components/ui/button';
import { PendingSpinner } from '@/shared/views/state-notice';
import { HistorySentinel } from '../adapters/history-sentinel';
import { useVisibleRows } from '../adapters/visible-rows';
import { mountedRows } from '../rules/visible-rows';
import type { useHistory } from '../queries/history';
import { CommitRow, type CommitRowLayout } from './commit-row';
import { HistoryGraph } from './history-graph';

type History = ReturnType<typeof useHistory>;

export function GraphRows({
  label,
  layout,
  history,
  selected,
  onSelect,
  sideLabel,
  highlightHead = false,
}: {
  highlightHead?: boolean;
  label: string;
  layout: CommitRowLayout;
  history: History;
  selected: string;
  onSelect: (oid: string, toSide?: boolean) => void;
  sideLabel: string;
}) {
  const rows = layoutGraph(history.commits);
  const gutter = layout === 'stacked' ? PANEL_GUTTER : FULL_GUTTER;
  const width = historyGraphWidth(rows, gutter);
  const rowHeight =
    layout === 'columns' ? HISTORY_GRAPH_ROW_HEIGHT : HISTORY_ROW_HEIGHT;
  const tip = history.snapshot?.tipOid;
  const { list, start, end } = useVisibleRows(rows.length, rowHeight);
  const mounted = mountedRows(
    { start, end },
    rows.findIndex((row) => row.commit.oid === selected),
    rows.length,
  );
  const headRef =
    history.snapshot?.head.kind === 'attached'
      ? history.snapshot.head.ref
      : undefined;
  return (
    <div className="relative py-2 pr-3 pl-1.5">
      <ol
        ref={list}
        aria-label={label}
        className="relative"
        style={{ height: rows.length * rowHeight }}
        onKeyDown={(event) => {
          if (
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey ||
            (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')
          )
            return;
          const buttons = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>(
              'button[aria-pressed]',
            ),
          );
          const row =
            event.target instanceof Element ? event.target.closest('li') : null;
          const index = buttons.findIndex(
            (button) => button.closest('li') === row,
          );
          if (index < 0) return;
          event.preventDefault();
          event.stopPropagation();
          const next = buttons[index + (event.key === 'ArrowDown' ? 1 : -1)];
          if (!next) return;
          next.focus();
          next.click();
        }}
      >
        {mounted.flatMap((index) => {
          const commit = rows[index]?.commit;
          if (!commit) return [];
          return [
            <li
              key={commit.oid}
              aria-setsize={rows.length}
              aria-posinset={index + 1}
              className="absolute inset-x-0"
              style={{ top: index * rowHeight }}
            >
              <HistoryRow
                commit={commit}
                selected={selected === commit.oid}
                height={rowHeight}
                inset={width + HISTORY_GRAPH_ROW_GAP}
                layout={layout}
                head={highlightHead && commit.oid === tip}
                headRef={headRef}
                onSelect={onSelect}
                sideLabel={sideLabel}
              />
            </li>,
          ];
        })}
      </ol>
      <HistoryGraph
        rows={rows}
        start={start}
        end={end}
        width={width}
        rowHeight={rowHeight}
        gutter={gutter}
      />
      <div style={{ paddingLeft: width }}>
        <HistoryEnd history={history} />
      </div>
    </div>
  );
}

function HistoryRow({
  commit,
  selected,
  height,
  inset,
  layout,
  head,
  headRef,
  onSelect,
  sideLabel,
}: {
  commit: History['commits'][number];
  selected: boolean;
  height: number;
  inset: number;
  layout: CommitRowLayout;
  head: boolean;
  headRef: string | undefined;
  onSelect: (oid: string, toSide?: boolean) => void;
  sideLabel: string;
}) {
  return (
    <CommitRow
      commit={commit}
      selected={selected}
      height={height}
      inset={inset}
      layout={layout}
      head={head}
      headRef={headRef}
      onSelect={(toSide) => onSelect(commit.oid, toSide)}
      openToSide={{
        label: sideLabel,
        open: () => onSelect(commit.oid, true),
      }}
    />
  );
}

function HistoryEnd({ history }: { history: History }) {
  return (
    <>
      <HistoryStatus history={history} />
      <HistorySentinel
        enabled={
          history.nextAfter !== null &&
          history.nextAfter !== undefined &&
          !history.result.waiting &&
          !AsyncResult.isFailure(history.result)
        }
        onVisible={history.readMore}
      />
    </>
  );
}

function HistoryStatus({ history }: { history: History }) {
  if (history.result.waiting)
    return (
      <p className="px-2 py-3">
        <PendingSpinner label="Reading older commits" />
      </p>
    );
  if (AsyncResult.isFailure(history.result))
    return (
      <div className="flex items-center gap-2 px-2 py-2 text-2xs text-muted-foreground">
        <span>Older commits could not be loaded.</span>
        <Button size="xs" variant="outline" onClick={history.readMore}>
          Try again
        </Button>
      </div>
    );
  if (history.nextAfter === null || history.nextAfter === undefined)
    return (
      <p className="px-2 py-3 text-2xs text-muted-foreground">
        {historyBoundary(history.boundary)}
      </p>
    );
  return null;
}
