import type { ReactNode } from 'react';
import { FileDiffIcon } from 'lucide-react';
import { basename } from '@porcelain/client/changes/rules';
import type {
  ClaimPlace,
  OverviewClaims,
  ReviewClaim,
} from '@porcelain/client/walkthroughs/rules';
import { Button } from '@/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { RichText } from '@/shared/views/rich-text';
import type { OpenDocument } from '../rules/documents';
import {
  claimFacts,
  claimStanding,
  type CountedClaim,
  pathNow,
  placeText,
} from '../rules/merge-review';
import type { OpenRows } from '../queries/merge-review';
import type { ComparedBranch } from './branch-document';
import { MergeRow } from './merge-review-row';
import { Squares } from './merge-review-squares';

type OpenPlace = (place: ClaimPlace, toSide: boolean) => void;

const verdicts = {
  holds: 'It holds.',
  partly: 'Only partly true.',
  unproven: 'Not proven by the code.',
};

export function MergeEvidence({
  shown: { claim, explained },
  files,
  check,
  rows,
  onOpen,
}: {
  shown: CountedClaim;
  files: ComparedBranch['files'];
  check: OverviewClaims['check'];
  rows: OpenRows;
  onOpen: OpenDocument;
}) {
  const openPlace: OpenPlace = (place, toSide) => {
    const { path, side, start, end } = place;
    if (side === 'old')
      onOpen({ kind: 'branch-file', path: pathNow(place, files) }, { toSide });
    else
      onOpen(
        { kind: 'file', path },
        { toSide, path, lines: { side: 'additions', start, end } },
      );
  };
  const facts = claimFacts(claim.facts);
  const standing = claimStanding(check, claim.id);
  return (
    <div className="space-y-8">
      <dl className="grid max-w-reading gap-x-6 gap-y-1 text-prose @2xl/pane:grid-cols-[7rem_minmax(0,1fr)] @2xl/pane:gap-y-3">
        {claim.says && (
          <Fact name="They say">
            <RichText text={claim.says} />
          </Fact>
        )}
        {facts && <Fact name="In the code">{facts}</Fact>}
        {explained && standing.state === 'checking' && (
          <Fact name="Second look">
            Another agent is still comparing this with the code.
          </Fact>
        )}
        {explained && standing.state === 'unchecked' && (
          <Fact name="Second look">No other agent has checked this.</Fact>
        )}
        {'note' in standing && (
          <Fact name="Second look">
            <span
              className={cn(
                'font-medium',
                standing.state !== 'holds' && 'text-graph-4',
              )}
            >
              {verdicts[standing.state]}
            </span>{' '}
            <RichText text={standing.note} />
          </Fact>
        )}
      </dl>
      {claim.watch.map((watch) => (
        <ToCheck key={watch.title} watch={watch} onOpen={openPlace} />
      ))}
      {claim.compare.length > 0 && (
        <section aria-label="Decisions">
          <h2 className="mb-2 flex items-baseline justify-between px-2 text-ui text-muted-foreground">
            <span>Decisions</span>{' '}
            <span className="text-caption">Places before and now</span>
          </h2>
          <ul className="divide-y border-y">
            {claim.compare.map((decision) => (
              <DecisionRow
                key={decision.title}
                decision={decision}
                open={rows.isOpen(decision.title)}
                onToggle={() => rows.toggle(decision.title)}
                onOpen={openPlace}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{name}</dt>
      <dd className="mb-2 text-pretty @2xl/pane:mb-0">{children}</dd>
    </>
  );
}

function ToCheck({
  watch: { title, text, lines },
  onOpen,
}: {
  watch: ReviewClaim['watch'][number];
  onOpen: OpenPlace;
}) {
  return (
    <section className="rounded-lg border border-graph-4/40 bg-graph-4/8 px-4 py-3">
      <h2 className="text-card-title font-semibold">{title}</h2>
      <p className="mt-1 max-w-reading text-ui text-pretty text-foreground-2">
        {text}
      </p>
      {lines.length > 0 && (
        <ul className="mt-1.5 -ml-2 flex flex-wrap gap-1">
          {lines.map((place) => (
            <li key={`${place.side}:${place.path}:${place.start}`}>
              <Button
                size="sm"
                variant="ghost-muted"
                title={place.path}
                onClick={(event) => onOpen(place, event.altKey)}
              >
                <FileDiffIcon data-icon="inline-start" />
                {place.label ?? `${basename(place.path)}:${place.start}`}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DecisionRow({
  decision: { title, before, now, note },
  open,
  onToggle,
  onOpen,
}: {
  decision: ReviewClaim['compare'][number];
  open: boolean;
  onToggle: () => void;
  onOpen: OpenPlace;
}) {
  const was = before.length;
  const is = now.length;
  return (
    <MergeRow
      open={open}
      onToggle={onToggle}
      title={title}
      aside={
        <span className="flex shrink-0 items-center gap-2.5 text-caption tabular-nums">
          <span className="sr-only">{`${was} places before, ${is} now`}</span>
          <span aria-hidden className="hidden w-38 @xl/pane:block">
            <Squares size="large" filled={was} tone="copy" />
          </span>
          <span aria-hidden className="w-6 text-right text-muted-foreground">
            {was}
          </span>
          <span aria-hidden className="hidden w-24 pl-2 @xl/pane:block">
            <Squares
              size="large"
              filled={is}
              tone={is < was ? 'code' : 'copy'}
            />
          </span>
          <span aria-hidden className="w-4 text-right font-semibold">
            {is}
          </span>
        </span>
      }
    >
      <div className="space-y-4">
        {note && <p className="text-ui text-foreground-2">{note}</p>}
        <Places label="Before" places={before} onOpen={onOpen} />
        <Places label="Now" places={now} onOpen={onOpen} />
      </div>
    </MergeRow>
  );
}

function Places({
  label,
  places,
  onOpen,
}: {
  label: string;
  places: readonly ClaimPlace[];
  onOpen: OpenPlace;
}) {
  if (places.length === 0) return null;
  return (
    <section aria-label={label}>
      <h3 className="mb-1 text-caption text-muted-foreground">{label}</h3>
      <ul className="space-y-1">
        {places.map((place) => (
          <li key={`${place.path}:${place.start}`}>
            <CodeLine place={place} onOpen={onOpen} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function CodeLine({ place, onOpen }: { place: ClaimPlace; onOpen: OpenPlace }) {
  return (
    <button
      type="button"
      title={place.path}
      onClick={(event) => onOpen(place, event.altKey)}
      className={cn(
        'flex w-full min-w-0 flex-col gap-x-4 rounded-md px-2.5 py-1.5 text-left font-mono text-caption transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring @2xl/pane:flex-row @2xl/pane:items-baseline',
        place.side === 'old'
          ? 'bg-del-fg/8 hover:bg-del-fg/14'
          : 'bg-add-fg/8 hover:bg-add-fg/14',
      )}
    >
      <span className="shrink-0 text-muted-foreground @2xl/pane:w-60">
        {basename(place.path)}:{place.start}
      </span>{' '}
      <span className="min-w-0 wrap-anywhere">{placeText(place)}</span>
    </button>
  );
}
