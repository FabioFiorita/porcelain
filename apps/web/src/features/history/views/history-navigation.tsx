import { historyPlace } from '@porcelain/client/history';
import { TruncatedText } from '@/shared/views/truncated-text';
import {
  ChevronRightIcon,
  CircleDashedIcon,
  GitBranchIcon,
  GitGraphIcon,
  SearchIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group';
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import {
  useHistoryOverview,
  useHistorySearch,
  type useHistory,
} from '../queries/history';
import type { HistoryScope } from '@porcelain/client/history/rules';
import { historyHeading } from '@porcelain/client/history/rules';
import { BranchTracking } from './branch-tracking';
import { GraphRows } from './history-rows';
import { type Connection } from '@/shared/workspace/connection';
import { counted } from '@porcelain/client/changes/rules';
import { useHistoryScroll } from '../adapters/history-scroll';

export function HistoryNavigation({
  scope,
  connection,
  selected,
  onSelect,
  sideLabel,
  onOpenGraph,
  onOpenChanges,
}: {
  scope: HistoryScope;
  connection: Connection;
  selected: string;
  onSelect: (oid: string, toSide?: boolean) => void;
  sideLabel: string;
  onOpenGraph: () => void;
  onOpenChanges: () => void;
}) {
  const { history, overview, overviewPending, tracking } = useHistoryOverview(
    connection,
    scope,
  );
  const search = useHistorySearch(connection, scope, history);
  const uncommitted = search.searching ? 0 : (overview?.changes.length ?? 0);
  const scroll = useHistoryScroll(
    historyPlace({ connection, scope, kind: 'commits' }),
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <section
        aria-label="Branch"
        className="flex shrink-0 border-b px-3.5 py-2.5"
      >
        <BranchTracking tracking={tracking} />
      </section>
      {(history.commits.length > 0 || search.searching) && (
        <div className="shrink-0 px-2 pt-2">
          <InputGroup>
            <InputGroupInput
              type="search"
              aria-label="Search commits"
              placeholder="Search"
              spellCheck={false}
              autoComplete="off"
              value={search.query}
              onChange={(event) => search.setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && search.query.length > 0) {
                  event.stopPropagation();
                  search.setQuery('');
                }
              }}
            />
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
          </InputGroup>
        </div>
      )}
      <HistoryRestarted history={history} />
      <ScrollArea
        key={search.searching ? 'search' : 'history'}
        className="min-h-0 flex-initial"
        role="region"
        aria-label="History reading area"
        {...(search.searching ? {} : scroll)}
      >
        {uncommitted > 0 && (
          <div className="pt-2 pr-3 pl-1.5">
            <button
              type="button"
              onClick={onOpenChanges}
              className="flex h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-caption transition-colors hover:bg-accent"
            >
              <CircleDashedIcon className="size-3.5 shrink-0 text-muted-foreground" />
              <TruncatedText className="flex-1" text="Uncommitted changes" />
              <span className="text-2xs text-muted-foreground tabular-nums">
                {counted(uncommitted, 'file')}
              </span>
            </button>
          </div>
        )}
        {!overviewPending && history.commits.length === 0 && <NoCommits />}
        {!overviewPending && history.commits.length > 0 && (
          <GraphRows
            label="Commits"
            layout="stacked"
            history={history}
            selected={selected || history.selected || ''}
            onSelect={(oid, toSide) => {
              history.select(oid);
              onSelect(oid, toSide);
            }}
            sideLabel={sideLabel}
            search={search.searching ? search : undefined}
          />
        )}
      </ScrollArea>
      {history.commits.length > 0 && (
        <div className="shrink-0 border-t p-1.5">
          <Button
            variant="ghost"
            className="w-full justify-start"
            onClick={onOpenGraph}
          >
            <GitGraphIcon />
            Open graph
            <ChevronRightIcon className="ml-auto text-muted-foreground" />
          </Button>
        </div>
      )}
    </div>
  );
}

export function HistoryHeading({
  history,
}: {
  history: ReturnType<typeof useHistory>;
}) {
  return (
    <>
      {history.snapshot !== null && history.snapshot !== undefined && (
        <div className="flex h-8 shrink-0 items-center gap-2 border-b px-3.5 font-mono text-caption leading-4 text-muted-foreground">
          <GitBranchIcon className="size-3.5 shrink-0" />
          <TruncatedText
            className="min-w-0 flex-1 font-medium text-foreground"
            text={historyHeading(history.snapshot)}
          />
        </div>
      )}
      <HistoryRestarted history={history} />
    </>
  );
}

function HistoryRestarted({
  history,
}: {
  history: ReturnType<typeof useHistory>;
}) {
  if (!history.restarted) return null;
  return (
    <p
      role="status"
      className="shrink-0 border-b bg-muted/40 px-3.5 py-2 text-2xs text-muted-foreground"
    >
      History changed. Showing it from the top.
    </p>
  );
}

export function NoCommits() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>No commits yet</EmptyTitle>
      </EmptyHeader>
    </Empty>
  );
}
