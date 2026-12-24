import { useState, type ReactNode } from 'react';
import { useAtomValue } from '@effect/atom-react';
import { ChevronRightIcon } from 'lucide-react';
import { readWalkthroughMergeReview } from '@porcelain/client/walkthroughs';
import {
  plainText,
  reviewCodeCount,
  type ReviewCode as ReviewCodeFiles,
  type WalkthroughChange,
  type WalkthroughContent,
  type WalkthroughRun,
} from '@porcelain/client/walkthroughs/rules';
import {
  checkState,
  mergeReadiness,
  walkthroughStanding,
} from '@porcelain/client/projects/rules';
import {
  CheckResultIcon,
  type ComparedBranch,
  type DocumentProps,
} from '@/features/workspace/index';
import { Side, Step } from './before-after-step';
import { MergePullRequest } from '@/features/projects/index';
import { Button } from '@/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { useWalkthroughPull, type WalkthroughPull } from '../queries/pull';
import { RichText } from './rich-text';
import { ReviewCode } from './walkthrough-code';
import { WalkthroughConversation } from './walkthrough-conversation';
import {
  StepBar,
  StepContents,
  scrollInPage,
  useStepPosition,
} from './before-after-steps';
import { ComparedPicture } from './walkthrough-evidence';

const SIDE_BY_SIDE = 760;
const NAMED_FAILURES = 5;
const CALL_FROM_TOP = 200;
export const TEST_FILE =
  /(^|\/)(spec|test|tests|__tests__)\/|\.(spec|test|integration)\./;

export type Source = {
  document: DocumentProps;
  run: WalkthroughRun;
  content: WalkthroughContent;
};

export function useWide(width = SIDE_BY_SIDE) {
  const [wide, setWide] = useState(true);
  const measure = (element: HTMLElement | null) => {
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setWide(element.clientWidth >= width),
    );
    observer.observe(element);
    return () => observer.disconnect();
  };
  return { wide, measure };
}

function useMergeReview({ document, run, content }: Source) {
  return useAtomValue(
    readWalkthroughMergeReview({
      connection: document.context.connection,
      scope: document.scope,
      runId: run.id,
      headOid: run.headOid,
      content,
    }),
  );
}

function showStep(root: Element | null | undefined, step: number) {
  const target = root?.querySelector<HTMLElement>(
    `[data-step="${step}"] #walkthrough-call`,
  );
  if (!target) return;
  scrollInPage(target, CALL_FROM_TOP);
  target.focus({ preventScroll: true });
}

export function Merge({
  pull,
  className,
  variant = 'default',
  ...source
}: Source & {
  pull: WalkthroughPull | undefined;
  className?: string;
  variant?: 'default' | 'outline';
}) {
  const review = useMergeReview(source);
  const detail = pull?.detail;
  if (!pull || detail?.state !== 'open') return null;
  return (
    <MergePullRequest
      className={className ?? ''}
      variant={variant}
      context={source.document.context}
      projectId={source.document.scope.projectId}
      pull={detail}
      label={`Merge #${pull.number}`}
      review={review}
      showBlock={false}
      reason={
        mergeReadiness({
          status: pull.status,
          baseBranch: detail.baseBranch,
          mergeMethods: detail.mergeMethods,
          review,
        }).waitsFor
      }
    />
  );
}

export function MergeLine({
  pull,
  decide = true,
  ...source
}: Source & {
  pull: WalkthroughPull | undefined;
  decide?: boolean;
}) {
  const review = useMergeReview(source);
  const standing = walkthroughStanding({ pull, review });
  if (!standing?.label) return null;
  const step = review?.undecidedCallStep;
  const failed = (pull?.status?.checks ?? [])
    .filter((check) => checkState(check) === 'failed')
    .slice(0, NAMED_FAILURES);
  return (
    <div
      role="status"
      aria-label="Merge status"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ui"
    >
      <p className="flex items-start gap-2 font-medium">
        <span className="flex h-4.5 shrink-0 items-center">
          <CheckResultIcon tone={standing.icon} />
        </span>
        {standing.label}
      </p>
      {standing.label === 'Ready to merge' && (
        <Merge {...source} pull={pull} variant="outline" />
      )}
      {decide && pull?.status && typeof step === 'number' && (
        <Button
          variant="outline"
          size="sm"
          onClick={(event) =>
            showStep(event.currentTarget.closest('[data-review-scroll]'), step)
          }
        >
          Decide
        </Button>
      )}
      {failed.map((check) => (
        <Button
          key={check.name}
          variant="link"
          size="flush"
          onClick={() => pull?.openCheck(check.name)}
        >
          {check.name}
        </Button>
      ))}
    </div>
  );
}

function WholeChange({
  document,
  run,
  change,
  wide,
}: Omit<Source, 'content'> & { change: WalkthroughChange; wide: boolean }) {
  const { example, nothingChanges, pictures } = change;
  const lead = nothingChanges ?? example;
  const picture = (side: 'before' | 'now') =>
    pictures && (
      <ComparedPicture
        scope={document.scope}
        context={document.context}
        run={run}
        item={pictures[side]}
        height="max-h-96"
      />
    );
  return (
    <section
      aria-label="Before and now"
      className="flex flex-col gap-4 rounded-lg border bg-muted/40 p-5"
    >
      {lead && (
        <p className="max-w-reading text-prose text-pretty">
          <RichText text={lead} />
        </p>
      )}
      {nothingChanges && example && (
        <p className="max-w-reading text-ui text-pretty text-muted-foreground">
          <RichText text={example} />
        </p>
      )}
      <div className={cn('grid gap-x-8 gap-y-6', wide && 'grid-cols-2')}>
        <Side name="Before" text={change.before} large>
          {picture('before')}
        </Side>
        <Side name="Now" text={change.now} large>
          {picture('now')}
        </Side>
      </div>
    </section>
  );
}

export function checksText(pull: WalkthroughPull | undefined) {
  const checks = pull?.status?.checks ?? [];
  const count = (state: ReturnType<typeof checkState>) =>
    checks.filter((check) => checkState(check) === state).length;
  const [passed, skipped] = [count('passed'), count('skipped')];
  return [
    passed > 0 && `${passed} ${passed === 1 ? 'check' : 'checks'} passed`,
    skipped > 0 && `${skipped} skipped`,
  ]
    .filter(Boolean)
    .join(', ');
}

function Rest({
  pull,
  outside,
  branch,
  ...source
}: Source & {
  pull: WalkthroughPull | undefined;
  outside: ReviewCodeFiles;
  branch: ComparedBranch | undefined;
}) {
  const { document, run, content } = source;
  const [open, setOpen] = useState(false);
  const files = reviewCodeCount(branch ? outside : { ...outside, branch: [] });
  const tests = new Set(
    [...(branch ? outside.branch : []), ...outside.worktree].filter((path) =>
      TEST_FILE.test(path),
    ),
  ).size;
  const checks = checksText(pull);
  const title = plainText(content.title);
  return (
    <footer className="flex flex-col gap-5 border-t pt-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-ui text-muted-foreground">
        {files > 0 && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="-ml-1 flex items-center gap-1 rounded-sm px-1 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ChevronRightIcon
              aria-hidden
              className={cn('size-3.5', open && 'rotate-90')}
            />
            {files} other {files === 1 ? 'file' : 'files'} changed
            {tests > 0 && `, ${tests} of them tests`}
          </button>
        )}
        {checks && (
          <button
            type="button"
            onClick={() => pull?.openCheck(undefined)}
            className="rounded-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            {checks}
          </button>
        )}
        <Merge {...source} pull={pull} className="ml-auto" />
      </div>
      {open && content.rest && (
        <ul className="flex max-w-reading flex-col gap-1.5 text-ui text-pretty">
          {content.rest.map(({ note }) => (
            <li key={note}>
              <RichText text={note} />
            </li>
          ))}
        </ul>
      )}
      {open && (
        <ReviewCode
          document={document}
          entry="review:not-covered"
          code={outside}
          branch={branch}
          eager
          label="Other files"
        />
      )}
      <WalkthroughConversation
        owner={{ ...document, run }}
        title={content.title}
        stepTitle={title}
        turns={[]}
        placeholder="Comment on this change, or ask the agent"
      />
    </footer>
  );
}

export function BeforeAfter({
  change,
  code,
  branch,
  banner,
  source: written,
  ...source
}: Source & {
  change: WalkthroughChange;
  code: { steps: readonly ReviewCodeFiles[]; outside: ReviewCodeFiles };
  branch: ComparedBranch | undefined;
  banner: ReactNode;
  source: ReactNode;
}) {
  const { document, run, content } = source;
  const pull = useWalkthroughPull(document, run);
  const { wide, measure } = useWide();
  const { current, goTo, track } = useStepPosition(content.stops.length);
  const numbered = content.stops.length > 1;
  return (
    <div className="mx-auto w-full max-w-300 px-4 pt-8 pb-16 @2xl/pane:px-8">
      <div ref={measure} className="flex min-w-0 flex-col gap-12">
        <div className="flex min-w-0 flex-col gap-6">
          <header className="flex flex-col gap-3">
            <h1 className="max-w-reading text-subpage-title font-semibold text-balance">
              <RichText text={content.title.replace(/\.$/, '')} />
            </h1>
            <p className="max-w-reading text-prose text-pretty text-foreground-2">
              <RichText text={content.summary} />
            </p>
            <MergeLine {...source} pull={pull} />
          </header>
          {banner}
          <WholeChange
            document={document}
            run={run}
            change={change}
            wide={wide}
          />
          {numbered && <StepContents content={content} onSelect={goTo} />}
          <p className="text-caption text-muted-foreground">{written}</p>
        </div>
        <div ref={track} className="flex min-w-0 flex-col">
          {numbered && (
            <StepBar
              document={document}
              stops={content.stops}
              current={current}
              onSelect={goTo}
            />
          )}
          <div className="flex min-w-0 flex-col gap-12">
            {content.stops.map((_, index) => (
              <Step
                key={index}
                {...source}
                step={index + 1}
                code={code.steps[index] ?? { branch: [], worktree: [] }}
                branch={branch}
                wide={wide}
              />
            ))}
          </div>
        </div>
        <Rest {...source} pull={pull} outside={code.outside} branch={branch} />
      </div>
    </div>
  );
}
