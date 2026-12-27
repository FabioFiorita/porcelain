import type { CSSProperties, ReactNode } from 'react';
import { useAtomSet, useAtomValue } from '@effect/atom-react';
import { CheckIcon, CopyIcon, GitMergeIcon } from 'lucide-react';
import { counted } from '@porcelain/client/changes/rules';
import type { OverviewClaims } from '@porcelain/client/walkthroughs/rules';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/shared/lib/utils';
import { PendingButton } from '@/shared/views/pending-button';
import { copyText } from '@/shared/workspace/copy';
import {
  useCheckClaims,
  useMergeNotes,
  useRemoveClaims,
} from '../queries/merge-review';
import {
  askedNotes,
  type ClaimStanding,
  claimStanding,
  type CountedClaim,
  filesLeft,
  notesForAgent,
  outdatedClaims,
} from '../rules/merge-review';
import { mergeSectionFocus, mergeStepPassed } from '../store';
import type { BranchDocumentProps, ComparedBranch } from './branch-document';
import { CopyAgentPrompt } from './copy-agent-prompt';
import { Squares } from './merge-review-squares';

export function MergeReviewOverview({
  scope,
  context,
  branch,
  review,
  claims,
  onOpen,
}: BranchDocumentProps & {
  branch: ComparedBranch;
  review: OverviewClaims;
  claims: readonly CountedClaim[];
}) {
  const passed = useAtomValue(mergeStepPassed(scope.worktreeId));
  const focusMerge = useAtomSet(mergeSectionFocus);
  const { notes } = useMergeNotes(scope.worktreeId, branch.head.branch);
  const asked = askedNotes(review, notes);
  const removal = useRemoveClaims(scope, context);
  const left = filesLeft(claims);
  const count: CSSProperties &
    Record<'--files-now' | '--files-before', number> = {
    '--files-now': left,
    '--files-before': passed?.left ?? left,
  };
  const next = claims.find((entry) => entry.left > 0);
  const open = (step: string) => onOpen({ kind: 'merge-review', step });
  const outdated = outdatedClaims(review, branch);
  const files = claims.reduce((sum, { items }) => sum + items.length, 0);
  return (
    <ScrollArea className="h-0 min-h-0 flex-1">
      <div className="mx-auto w-full max-w-240 px-4 pt-8 pb-16 @2xl/pane:px-6">
        <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
          <h1 className="flex items-baseline gap-3">
            <span
              aria-hidden
              className="files-left text-7xl leading-none font-semibold tracking-tighter tabular-nums"
              style={count}
            />
            <span className="sr-only">{left}</span>{' '}
            <span className="text-section text-muted-foreground">
              {left === 1 ? 'file left' : 'files left'}
            </span>
          </h1>
          <div className="flex flex-wrap gap-2">
            {asked.length > 0 && (
              <Button
                size="lg"
                variant="outline"
                onClick={() =>
                  copyText(notesForAgent(review, asked), 'fix request')
                }
              >
                <CopyIcon data-icon="inline-start" />
                {`Copy ${counted(asked.length, 'note')} for the agent`}
              </Button>
            )}
            {next ? (
              <Button size="lg" onClick={() => open(next.claim.id)}>
                {passed ? 'Next claim' : 'Start'}
              </Button>
            ) : (
              <Button
                size="lg"
                onClick={() => {
                  focusMerge(scope.worktreeId);
                  onOpen({ kind: 'review' });
                }}
              >
                <GitMergeIcon data-icon="inline-start" />
                Go to merge
              </Button>
            )}
          </div>
        </header>
        <div className="mt-6 flex flex-col gap-1 text-ui text-muted-foreground">
          <CheckLine scope={scope} context={context} review={review} />
          {outdated && (
            <div className="flex min-h-7 flex-wrap items-center gap-x-2">
              <p>{outdated}</p>
              <CopyAgentPrompt
                scope={scope}
                context={context}
                files={files}
                quiet
              />
            </div>
          )}
        </div>
        {[false, true].map((ships) => {
          const own = claims.filter(({ claim }) => claim.ships === ships);
          return (
            own.length > 0 && (
              <section key={String(ships)} className="mt-8">
                <h2 className="flex items-baseline justify-between gap-4 px-2 text-ui text-muted-foreground">
                  <span>
                    {ships
                      ? 'The code you release'
                      : 'Never reaches your users'}
                  </span>{' '}
                  <span className="tabular-nums">{filesLeft(own)}</span>
                </h2>
                <ol className="mt-2 divide-y border-y">
                  {own.map((entry) => (
                    <li key={entry.claim.id}>
                      <ClaimRow
                        entry={entry}
                        standing={
                          entry.explained
                            ? claimStanding(review.check, entry.claim.id)
                            : { state: 'unchecked' }
                        }
                        leaving={passed?.step === entry.claim.id}
                        noted={Boolean(notes[entry.claim.id]?.trim())}
                        onOpen={() => open(entry.claim.id)}
                      />
                    </li>
                  ))}
                </ol>
              </section>
            )
          );
        })}
        <PendingButton
          className="mt-6"
          pending={removal.waiting}
          size="sm"
          variant="ghost-muted"
          onClick={removal.remove}
        >
          Remove these claims
        </PendingButton>
      </div>
    </ScrollArea>
  );
}

function CheckLine({
  scope,
  context,
  review: { check },
}: Pick<BranchDocumentProps, 'scope' | 'context'> & {
  review: OverviewClaims;
}) {
  const again = useCheckClaims(scope, context);
  if (check.status === 'checking')
    return (
      <p role="status" className="flex min-h-7 items-center gap-2">
        <Spinner />
        Another agent is comparing these claims with the code.
      </p>
    );
  if (check.status === 'failed')
    return (
      <div className="flex min-h-7 flex-wrap items-center gap-x-2">
        <p role="status">
          {`Another agent could not check these claims. ${check.failure.message}`}
        </p>
        <PendingButton
          pending={again.waiting}
          size="sm"
          variant="outline"
          onClick={again.check}
        >
          Try again
        </PendingButton>
      </div>
    );
  const holds = check.verdicts.filter(
    ({ verdict }) => verdict === 'holds',
  ).length;
  return (
    <p className="flex min-h-7 items-center">
      {holds === check.verdicts.length
        ? 'Another agent compared every claim with the code, and they hold.'
        : `Another agent compared the claims with the code: ${holds} of ${check.verdicts.length} hold.`}
    </p>
  );
}

const doubts: Partial<Record<ClaimStanding['state'], string>> = {
  partly: 'Only partly true in the code',
  unproven: 'Not proven by the code',
};

function ClaimRow({
  entry: { claim, items, left },
  standing,
  leaving,
  noted,
  onOpen,
}: {
  entry: CountedClaim;
  standing: ClaimStanding;
  leaving: boolean;
  noted: boolean;
  onOpen: () => void;
}) {
  const done = left === 0;
  const squares = (count: number) => (
    <Squares filled={count} tone={claim.ships ? 'code' : 'quiet'} />
  );
  const doubt = doubts[standing.state];
  const toCheck = claim.watch.length;
  let line: ReactNode;
  if (noted) line = 'You wrote a note';
  else if (!done && doubt) line = doubt;
  else if (!done && toCheck > 0) line = `${counted(toCheck, 'thing')} to check`;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="grid min-h-14 w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6 gap-y-2.5 rounded-md px-2 py-3.5 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring @2xl/pane:grid-cols-[minmax(0,1fr)_18rem_3rem]"
    >
      <span className="min-w-0">
        <span
          className={cn(
            'block text-section font-semibold text-pretty transition-colors duration-slow',
            done && 'text-muted-foreground',
          )}
        >
          {claim.title}
        </span>
        {line && (
          <span className="block text-caption text-graph-4">{line}</span>
        )}
      </span>{' '}
      <span className="order-last col-span-2 @2xl/pane:order-none @2xl/pane:col-span-1 @2xl/pane:pt-1.5">
        {done
          ? leaving && (
              <span className="files-leaving block">
                {squares(items.length)}
              </span>
            )
          : squares(left)}
      </span>{' '}
      <span className="pt-0.5 text-right text-ui tabular-nums">
        {done ? (
          <CheckIcon
            role="img"
            aria-label="Done"
            className="ml-auto size-4 text-add-fg"
          />
        ) : (
          left
        )}
      </span>
    </button>
  );
}
