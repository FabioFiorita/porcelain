import { useState, type ComponentProps, type ReactNode } from 'react';
import { useAtomValue } from '@effect/atom-react';
import { ChevronRightIcon } from 'lucide-react';
import { readWalkthroughMergeReview } from '@porcelain/client/walkthroughs';
import {
  attentionLabel,
  plainText,
  reviewCodeCount,
  stepTurns,
  stopConversations,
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
import { MergePullRequest } from '@/features/projects/index';
import { Button } from '@/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { TruncatedText } from '@/shared/views/truncated-text';
import {
  useConversations,
  type ConversationScope,
} from '../queries/conversations';
import { useWalkthroughPull, type WalkthroughPull } from '../queries/pull';
import { RichText } from './rich-text';
import { ReviewCode } from './walkthrough-code';
import {
  ConversationTurn,
  WalkthroughConversation,
} from './walkthrough-conversation';
import {
  StepBar,
  StepContents,
  StepNumber,
  scrollInPage,
  useStepPosition,
} from './before-after-steps';
import { StepCall, StepWarning } from './walkthrough-decision';
import { ComparedPicture } from './walkthrough-evidence';
import { ExcerptCode } from './walkthrough-excerpt';

const SIDE_BY_SIDE = 760;
const NAMED_FAILURES = 5;
const CALL_FROM_TOP = 200;
const TEST_FILE =
  /(^|\/)(spec|test|tests|__tests__)\/|\.(spec|test|integration)\./;

type Source = {
  document: DocumentProps;
  run: WalkthroughRun;
  content: WalkthroughContent;
};
type Sides = { readonly before: string; readonly now: string };

function useWide() {
  const [wide, setWide] = useState(true);
  const measure = (element: HTMLElement | null) => {
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setWide(element.clientWidth >= SIDE_BY_SIDE),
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

function Merge({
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

function MergeLine({
  pull,
  ...source
}: Source & { pull: WalkthroughPull | undefined }) {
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
      {pull?.status && typeof step === 'number' && (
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

function Side({
  name,
  text,
  children,
  large = false,
}: {
  name: 'Before' | 'Now';
  text: string;
  children?: ReactNode;
  large?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <h3
        className={cn(
          'font-semibold',
          large ? 'text-section' : 'text-ui',
          name === 'Before' && 'text-muted-foreground',
        )}
      >
        {name}
      </h3>
      <p
        className={cn(
          'max-w-reading text-pretty',
          large ? 'text-prose' : 'text-ui',
          name === 'Before' && 'text-foreground-2',
        )}
      >
        <RichText text={text} />
      </p>
      {children}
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

function CodeBox({ path, children }: { path: string; children: ReactNode }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-lg border">
      <div className="flex min-h-8 items-center border-b bg-muted/50 px-3 text-caption text-muted-foreground">
        <TruncatedText className="min-w-0 font-mono" cut="start" text={path} />
      </div>
      {children}
    </div>
  );
}

const changesBothSides = (patch: string) =>
  /^-(?!-- )/m.test(patch) && /^\+(?!\+\+ )/m.test(patch);

function Code({
  wide,
  excerpt,
  ...rest
}: Omit<ComponentProps<typeof ExcerptCode>, 'split'> & { wide: boolean }) {
  if (!excerpt.old)
    return (
      <CodeBox path={excerpt.path}>
        <ExcerptCode
          {...rest}
          excerpt={excerpt}
          split={wide && changesBothSides(excerpt.patch)}
        />
      </CodeBox>
    );
  return (
    <div
      className={cn('grid items-start gap-x-8 gap-y-3', wide && 'grid-cols-2')}
    >
      <CodeBox path={excerpt.old.path}>
        <ExcerptCode
          {...rest}
          turns={[]}
          excerpt={{ ...excerpt, ...excerpt.old, side: 'old', notes: [] }}
          split={false}
        />
      </CodeBox>
      <CodeBox path={excerpt.path}>
        <ExcerptCode {...rest} excerpt={excerpt} split={false} />
      </CodeBox>
    </div>
  );
}

function Step({
  document,
  run,
  content,
  step,
  code,
  branch,
  wide,
}: Source & {
  step: number;
  code: ReviewCodeFiles;
  branch: ComparedBranch | undefined;
  wide: boolean;
}) {
  const [whole, setWhole] = useState(false);
  const stop = content.stops[step - 1]!;
  const sides: Sides = stop.sides ?? { before: '', now: stop.summary };
  const owner: ConversationScope = { ...document, run };
  const { view } = useConversations(owner);
  const { onLines, below } = stepTurns(
    stop.excerpts,
    stopConversations(view, stop.title),
  );
  const { attention } = stop;
  const files = reviewCodeCount(code);
  const numbered = content.stops.length > 1;
  return (
    <article
      data-step={step}
      aria-label={plainText(stop.title)}
      className={cn('flex min-w-0 flex-col gap-4', numbered && 'border-t pt-6')}
    >
      <h2
        tabIndex={-1}
        className="flex items-start gap-3 text-section font-semibold text-pretty outline-none"
      >
        {numbered && <StepNumber step={step} large />}
        <span className="max-w-reading min-w-0">
          <RichText text={stop.title} />
        </span>
      </h2>
      <div className={cn('grid gap-x-8 gap-y-3', wide && 'grid-cols-2')}>
        <Side name="Before" text={sides.before} />
        <Side name="Now" text={sides.now} />
      </div>
      {attention && !attention.decision && <StepWarning {...attention} />}
      {attention?.decision && (
        <StepCall
          owner={owner}
          step={step}
          note={attention.note}
          label={attentionLabel(attention)}
          decision={attention.decision}
        />
      )}
      {!whole &&
        stop.excerpts.map((excerpt, index) => (
          <Code
            key={index}
            document={document}
            owner={owner}
            title={stop.title}
            excerpt={excerpt}
            turns={onLines[index]!}
            wide={wide}
          />
        ))}
      {files > 0 && (
        <Button
          variant="link"
          size="flush"
          className="self-start"
          aria-expanded={whole}
          onClick={() => setWhole(!whole)}
        >
          {whole
            ? 'Show only the lines that matter'
            : `Show the full diff${files > 1 ? ` of ${files} files` : ''}`}
        </Button>
      )}
      {whole && (
        <ReviewCode
          document={document}
          entry={`review:whole-${step}`}
          code={code}
          branch={branch}
          eager
          label={plainText(stop.title)}
        />
      )}
      {below.map((turn) => (
        <ConversationTurn
          key={turn.message.id}
          owner={owner}
          turn={turn}
          stepTitle={plainText(stop.title)}
        />
      ))}
    </article>
  );
}

function checksText(pull: WalkthroughPull | undefined) {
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
          {numbered && <StepContents stops={content.stops} onSelect={goTo} />}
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
