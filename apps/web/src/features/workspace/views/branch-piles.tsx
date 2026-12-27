import { type ReactNode, useState } from 'react';
import { SearchIcon, XIcon } from 'lucide-react';
import {
  type BranchChangeItem,
  counted,
  matchesFilter,
  type PileArea,
  type PiledFile,
  type ReviewPile,
  type ReviewScope,
} from '@porcelain/client/changes/rules';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Fold, FoldIcon } from '@/shared/views/fold';
import { TruncatedText } from '@/shared/views/truncated-text';
import { cn } from '@/shared/lib/utils';
import type { ConnectionContext } from '@/shared/workspace/connection';
import type { SortedBranch } from '../queries/piles';
import {
  type DocumentRef,
  entryKey,
  type OpenDocument,
  shortFolder,
} from '../rules/documents';
import { ROW } from './change-row';
import { MarkAllReviewed } from './reviewed-control';

const OPEN_PILE_FILES = 8;

type Row = (file: BranchChangeItem) => ReactNode;

export function BranchPiles({
  scope,
  context,
  sorted: { piles, range },
  filter,
  activeEntry,
  onOpen,
  row,
}: {
  scope: ReviewScope;
  context: ConnectionContext;
  sorted: SortedBranch;
  filter: string;
  activeEntry: string | undefined;
  onOpen: OpenDocument;
  row: Row;
}) {
  const [choices, setChoices] = useState<Readonly<Record<string, boolean>>>({});
  const filtering = filter.trim() !== '';
  const section = (
    { files, totals }: Pick<ReviewPile, 'files' | 'totals'>,
    name: string,
    document: DocumentRef,
    startsOpen: boolean,
    children: (files: readonly PiledFile[]) => ReactNode,
  ) => {
    const matching = files.filter(({ path }) => matchesFilter(path, filter));
    if (matching.length === 0) return null;
    const key = entryKey(document);
    const done = totals.reviewed === files.length;
    const progress =
      totals.reviewed > 0
        ? `${totals.reviewed} of ${files.length}`
        : `${files.length}`;
    const choice = `${key}:${done}`;
    const open = filtering || (choices[choice] ?? (startsOpen && !done));
    return (
      <PileSection
        key={key}
        name={name}
        count={filtering ? `${matching.length}` : progress}
        done={done}
        open={open}
        active={activeEntry === key}
        onFold={() =>
          setChoices((current) => ({ ...current, [choice]: !open }))
        }
        onOpen={(toSide) => onOpen(document, { toSide })}
        action={
          <MarkAllReviewed
            compact
            scope={scope}
            context={context}
            entries={matching}
            range={range}
          />
        }
      >
        {children(matching)}
      </PileSection>
    );
  };
  const area = (pile: ReviewPile, entry: PileArea) =>
    section(
      entry,
      shortFolder(entry.folder),
      { kind: 'pile', pile: pile.id, folder: entry.folder },
      false,
      (files) => files.map(row),
    );
  const shown = piles.map((pile) =>
    section(
      pile,
      pile.name,
      { kind: 'pile', pile: pile.id },
      pile.areas.length > 0
        ? pile.id === 'code'
        : piles.length === 1 || pile.files.length <= OPEN_PILE_FILES,
      (files) =>
        pile.areas.length > 0
          ? pile.areas.map((entry) => area(pile, entry))
          : files.map(row),
    ),
  );
  return (
    <div className="mt-2 border-t pt-2">
      {shown.every((pile) => pile === null) ? (
        <p className="px-2 py-1 text-caption text-muted-foreground">
          No changed file matches this filter
        </p>
      ) : (
        shown
      )}
    </div>
  );
}

function PileSection({
  name,
  count,
  done,
  open,
  active,
  onFold,
  onOpen,
  action,
  children,
}: {
  name: string;
  count: string;
  done: boolean;
  open: boolean;
  active: boolean;
  onFold: () => void;
  onOpen: (toSide: boolean) => void;
  action: ReactNode;
  children: ReactNode;
}) {
  const label = `${open ? 'Hide' : 'Show'} files in ${name}`;
  return (
    <section aria-label={name}>
      <div className="group/pile flex min-w-0 items-center">
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                aria-label={label}
                aria-expanded={open}
                onClick={onFold}
                className="grid h-7 w-6 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
              >
                <FoldIcon open={open} className="size-3" />
              </button>
            }
          />
          <TooltipContent role="tooltip">{label}</TooltipContent>
        </Tooltip>
        <button
          type="button"
          className={cn(ROW, 'flex-1 px-1.5', done && 'text-muted-foreground')}
          aria-pressed={active}
          aria-label={name}
          onClick={(event) => onOpen(event.altKey)}
        >
          <TruncatedText className="min-w-0 flex-1" text={name} />
          <span className="shrink-0 text-2xs text-muted-foreground tabular-nums">
            {count}
          </span>
        </button>
        {action}
      </div>
      <Fold open={open}>
        <div className="pl-3">{children}</div>
      </Fold>
    </section>
  );
}

export function BranchFilter({
  value,
  onChange,
  matches,
}: {
  value: string;
  onChange: (value: string) => void;
  matches: number;
}) {
  return (
    <InputGroup className="mb-1.5">
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        aria-label="Filter changed files"
        placeholder="Filter by name or folder"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value !== '') {
            event.stopPropagation();
            onChange('');
          }
        }}
      />
      {value !== '' && (
        <InputGroupAddon align="inline-end">
          <span role="status" className="text-2xs tabular-nums">
            {counted(matches, 'file')}
          </span>
          <Tooltip>
            <TooltipTrigger
              render={
                <InputGroupButton
                  size="icon-xs"
                  aria-label="Clear filter"
                  onClick={() => onChange('')}
                >
                  <XIcon />
                </InputGroupButton>
              }
            />
            <TooltipContent role="tooltip">Clear filter</TooltipContent>
          </Tooltip>
        </InputGroupAddon>
      )}
    </InputGroup>
  );
}
