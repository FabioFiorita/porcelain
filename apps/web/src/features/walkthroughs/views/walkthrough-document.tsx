import { useWorkspaceWriteBlock } from '@/shared/workspace/connection';
import { type ComponentProps, type ReactNode, useState } from 'react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  careLabel,
  failureCopy,
  foldedGrowth,
  foldedNotSaid,
  growthSign,
  readyUpdate,
  initialWriteFailure,
  reviewCodeSections,
  uncoveredPaths,
  eagerSections,
  walkthroughMeta,
  walkthroughModelLabel,
  type MetaFiles,
  walkthroughEvidenceNotice,
  acknowledgedWalkthrough,
  walkthroughPhase,
  type ReviewCode as ReviewCodeFiles,
  type WalkthroughActivity,
  type WalkthroughContent,
  type WalkthroughFailure,
  type WalkthroughRun,
  plainText,
} from '@porcelain/client/walkthroughs/rules';
import { Button } from '@/components/ui/button';
import { Fold, Folds } from '@/components/ui/folds';
import {
  CODE_GUTTERS,
  NoChanges,
  type ComparedBranch,
  type DocumentProps,
} from '@/features/workspace/index';
import { useBranchChanges, useChanges } from '@/features/changes/index';
import { cn } from '@/shared/lib/utils';
import { TruncatedText } from '@/shared/views/truncated-text';
import { StateFailure, StateSpinner } from '@/shared/views/state-notice';
import { useHeldWhileHidden } from '@/shared/hooks/use-held-while-hidden';
import { useStartWalkthrough } from '../commands/start-walkthrough';
import { useWalkthrough, useWalkthroughActivity } from '../queries/walkthrough';
import { useWalkthroughPull } from '../queries/pull';
import { RichText } from './rich-text';
import {
  WalkthroughConversation,
  EarlierComments,
} from './walkthrough-conversation';
import {
  WalkthroughFailureLine,
  WalkthroughStatus,
} from './walkthrough-status';
import { Briefing } from './walkthrough-briefing';
import { WalkthroughTour, type GoTo } from './walkthrough-tour';
import { WalkthroughMap } from './walkthrough-map';
import { WalkthroughPictures } from './walkthrough-evidence';
import { CommentsSummary } from '@/features/comments/index';
import {
  StepScreen,
  type Conversation,
  type Decision,
} from './walkthrough-steps';
import { CallDecision } from './walkthrough-decision';
import { WalkthroughStart } from './walkthrough-start';
import { useWalkthroughWriter } from '../queries/writer';
import {
  WalkthroughWriterRow,
  type WriterAction,
} from './walkthrough-writer-notice';
import { WalkthroughMerge } from './walkthrough-merge';
import { WalkthroughStanding } from './walkthrough-standing';
import { ReviewCode } from './walkthrough-code-document';
import { DIFF_WINDOW_FILES } from '@/config/limits';

function Column({
  children,
  compact = false,
}: {
  children: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex w-full flex-col',
        CODE_GUTTERS,
        compact ? 'gap-5 py-4' : 'gap-10 py-8 @3xl:pt-10',
      )}
    >
      {children}
    </div>
  );
}

function Meta({
  run,
  content,
  writer,
  files,
}: {
  run: WalkthroughRun;
  content?: WalkthroughContent;
  writer?: ReturnType<typeof useWalkthroughWriter> | undefined;
  files?: MetaFiles | null;
}) {
  const model = content
    ? walkthroughModelLabel(run, writer?.settings)
    : undefined;
  const text = walkthroughMeta(run, content, model, files);
  if (content)
    return (
      <TruncatedText
        text={text}
        render={<p />}
        className="max-w-full text-caption text-muted-foreground"
      />
    );
  const notice = walkthroughEvidenceNotice(run);
  return (
    <div className="flex flex-col gap-0.5 text-caption text-muted-foreground">
      <p>{text}</p>
      {notice && <p>{notice}</p>}
    </div>
  );
}

function Headline({ content }: { content: WalkthroughContent }) {
  return (
    <h1
      tabIndex={-1}
      data-screen-title=""
      className="max-w-reading outline-none text-subpage-title font-semibold text-balance @3xl:text-page-title"
    >
      <RichText text={content.title.replace(/\.$/, '')} />
    </h1>
  );
}

function useFolded<T extends { hidden: number }>(fold: (open: boolean) => T) {
  const [open, setOpen] = useState(false);
  const folded = fold(open);
  return {
    ...folded,
    more:
      folded.hidden > 0 ? (
        <FoldedLink hidden={folded.hidden} onClick={() => setOpen(true)} />
      ) : null,
  };
}

function FoldedLink({
  hidden,
  onClick,
}: {
  hidden: number;
  onClick: () => void;
}) {
  return (
    <div className="-ml-2">
      <Button variant="link" size="sm" onClick={onClick}>
        {hidden} more
      </Button>
    </div>
  );
}

function Growth({ content }: { content: WalkthroughContent }) {
  const { shown, more } = useFolded((open) => foldedGrowth(content, open));
  return (
    <>
      <ul className="flex max-w-reading flex-col gap-1.5">
        {shown.map((item, index) => (
          <li
            key={`${index}:${item.what}`}
            className="grid grid-cols-[1rem_minmax(0,1fr)] text-prose"
          >
            <span
              aria-label={item.change}
              className={cn(
                'font-mono',
                item.change === 'added' && 'text-add-fg',
                item.change === 'removed' && 'text-del-fg',
                item.change === 'changed' && 'text-muted-foreground',
              )}
            >
              {growthSign(item)}
            </span>
            <span className="wrap-anywhere">
              <span className="font-medium">
                <RichText text={item.what} />.
              </span>{' '}
              <span className="text-foreground-2">
                <RichText text={item.note} />
              </span>
            </span>
          </li>
        ))}
      </ul>
      {more}
    </>
  );
}

function OverviewFolds({ content }: { content: WalkthroughContent }) {
  const { story, care, headsUp = [], growth } = content;
  return (
    <Folds aria-label="Before you start">
      {headsUp.map(({ title, text }) => (
        <Fold key={title} value={title} label={<RichText text={title} />} warns>
          <RichText text={text} />
        </Fold>
      ))}
      {care && (
        <Fold
          value="care"
          label={careLabel(care)}
          warns={care.level === 'close'}
        >
          <RichText text={care.why} />
        </Fold>
      )}
      {story && (
        <Fold value="story" label="The whole story">
          <RichText text={story} />
        </Fold>
      )}
      {growth.length > 0 && (
        <Fold value="growth" label="How the system grew">
          <Growth content={content} />
        </Fold>
      )}
    </Folds>
  );
}

function NotSaid({ content }: { content: WalkthroughContent }) {
  const { explained, unclear, more } = useFolded((open) =>
    foldedNotSaid(content, open),
  );
  return (
    <>
      <ul className="flex max-w-reading flex-col gap-1 py-1 text-ui">
        {unclear.map((item, index) => (
          <li key={`${index}:${item}`}>
            <RichText text={item} />
          </li>
        ))}
        {explained.map((item, index) => (
          <li key={`${index}:${item.point}`}>
            <span className="font-medium">
              <RichText text={item.point} />
            </span>{' '}
            <span className="text-muted-foreground">
              <RichText text={item.answer} />
            </span>
          </li>
        ))}
      </ul>
      {more}
    </>
  );
}

function Written({
  run,
  content,
  freshness,
  props,
  onUpdate,
  writeBlock,
  writer,
  updateFailure,
  progressRun,
  activity,
  requesting,
  reused,
  code,
}: {
  code: Code;
  activity: WalkthroughActivity | undefined;
  run: WalkthroughRun;
  content: WalkthroughContent;
  freshness: Parameters<typeof WalkthroughStatus>[0]['freshness'];
  progressRun: WalkthroughRun;
  requesting: boolean;
  reused: boolean;
  props: DocumentProps;
  onUpdate: () => void;
  writeBlock: string | undefined;
  writer: ReturnType<typeof useWalkthroughWriter>;
  updateFailure:
    | { failure: WalkthroughFailure; writer: WalkthroughRun['writer'] }
    | undefined;
}) {
  const owner = { ...props, run };
  const pull = useWalkthroughPull(props, run);
  const notSaid =
    foldedNotSaid(content, false).total > 0 ? (
      <NotSaid content={content} />
    ) : undefined;
  const uncovered = uncoveredPaths(
    code.sections.outside,
    code.branch !== undefined,
  );
  const outsideCount = uncovered.length;
  const conversation: Conversation = ({ step }) => {
    const title = content.stops[step - 1]!.title;
    return (
      <WalkthroughConversation
        key={title}
        owner={owner}
        title={title}
        stepTitle={plainText(title)}
      />
    );
  };
  const decision: Decision = ({ step, index, comparison }) => (
    <CallDecision
      owner={owner}
      step={step}
      index={index}
      comparison={comparison}
    />
  );
  const status = (
    <WalkthroughStatus
      run={progressRun}
      activity={activity}
      requesting={requesting}
      reused={reused}
      freshness={freshness}
      failure={updateFailure}
      onUpdate={onUpdate}
      writeBlock={writeBlock}
      meta={
        <Meta
          run={run}
          content={content}
          writer={writer}
          files={
            code.branch
              ? {
                  committed: code.branch.files.map((file) => file.path),
                  uncommitted: code.uncommitted,
                }
              : null
          }
        />
      }
      standing={
        <WalkthroughStanding
          document={props}
          run={run}
          content={content}
          pull={pull}
        />
      }
      controls={(action) => (
        <WalkthroughWriterRow
          document={props}
          writer={writer}
          action={action}
          existingMessage={updateFailure?.failure.message}
        />
      )}
    />
  );
  const headline = (
    <div className="flex flex-col gap-4">
      <Headline content={content} />
      <p className="max-w-reading text-lead text-pretty text-foreground-2">
        <RichText text={content.summary} />
      </p>
    </div>
  );
  if (content.outcome === 'nothing')
    return (
      <Column>
        <header className="flex flex-col gap-4">
          {headline}
          {status}
        </header>
        <Briefing
          run={run}
          content={content}
          owner={owner}
          pull={pull}
          notSaid={notSaid}
          onJump={() => undefined}
          comments={<CommentsSummary owner={props} />}
        />
        <ReviewCode
          document={props}
          entry="review:all"
          code={code.sections.outside}
          branch={code.branch}
          eager
          label="Every changed file"
        />
        <EarlierComments owner={owner} titles={[]} />
        <WalkthroughMerge document={props} run={run} content={content} />
      </Column>
    );
  const calm =
    freshness !== 'changed' &&
    !requesting &&
    !updateFailure &&
    progressRun.state.status === 'ready';
  const overview: ComponentProps<typeof WalkthroughTour>['overview'] = ({
    start,
    goTo,
  }) => (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col items-start gap-5">
        {headline}
        <OverviewFolds content={content} />
        {start}
      </header>
      {!calm && status}
      {content.map && <WalkthroughMap map={content.map} onOpen={goTo} />}
      {content.pictures && (
        <WalkthroughPictures
          scope={props.scope}
          context={props.context}
          run={run}
          pictures={content.pictures}
        />
      )}
      {calm && status}
    </div>
  );
  const step = (number: number) => (
    <StepScreen
      stop={content.stops[number - 1]!}
      step={number}
      total={content.stops.length}
      run={run}
      props={props}
      code={code.sections.steps[number - 1]}
      branch={code.branch}
      eager={code.eager.steps[number - 1] ?? true}
      conversation={conversation}
      decision={decision}
      pull={pull}
    />
  );
  const wrapUp = (goTo: GoTo) => (
    <div className="flex flex-col gap-8">
      <h2
        tabIndex={-1}
        data-screen-title=""
        className="text-subpage-title font-semibold outline-none"
      >
        Before you merge
      </h2>
      <Briefing
        run={run}
        content={content}
        owner={owner}
        pull={pull}
        notSaid={notSaid}
        onJump={goTo}
        comments={<CommentsSummary owner={props} />}
        scope={{ uncommitted: code.uncommitted, uncovered }}
      />
      <EarlierComments
        owner={owner}
        titles={content.stops.map((stop) => stop.title)}
      />
      {hasCode(code.sections.outside, code.branch) && (
        <details
          aria-labelledby="review-not-covered"
          className="flex flex-col gap-2.5 border-t pt-5"
        >
          <summary
            id="review-not-covered"
            className="text-section font-semibold text-pretty"
          >
            Other changed files ({outsideCount})
          </summary>
          <ReviewCode
            document={props}
            entry="review:not-covered"
            code={code.sections.outside}
            branch={code.branch}
            eager={code.eager.outside}
            label="Other changed files"
          />
        </details>
      )}
      <WalkthroughMerge document={props} run={run} content={content} />
    </div>
  );
  return (
    <div className={cn('pb-10', CODE_GUTTERS)}>
      <WalkthroughTour
        run={run.id}
        stops={content.stops}
        props={props}
        overview={overview}
        step={step}
        wrapUp={wrapUp}
      />
    </div>
  );
}

function Writing({
  run,
  activity,
  children,
}: {
  run: WalkthroughRun;
  activity: WalkthroughActivity | undefined;
  children: ReactNode;
}) {
  return (
    <Column compact>
      <header className="flex flex-col gap-3">
        <Meta run={run} />
        <WalkthroughStatus run={run} activity={activity} first />
      </header>
      {children}
    </Column>
  );
}

function Failed({
  run,
  failure,
  waiting,
  onRetry,
  writeBlock,
  document,
  writer,
  children,
}: {
  run: WalkthroughRun | undefined;
  failure: WalkthroughFailure;
  waiting: boolean;
  onRetry: () => void;
  writeBlock: string | undefined;
  document: DocumentProps;
  writer: ReturnType<typeof useWalkthroughWriter>;
  children: ReactNode;
}) {
  const row = (action: WriterAction) => (
    <WalkthroughWriterRow
      document={document}
      writer={writer}
      existingMessage={failure.message}
      action={action}
    />
  );
  const retry = {
    label: 'Try again',
    disabled: waiting || Boolean(writeBlock),
    description: writeBlock,
    onClick: onRetry,
  };
  return (
    <Column compact>
      <header className="flex flex-col gap-3">
        {run ? (
          <WalkthroughStatus
            run={run}
            requesting={waiting}
            first
            failure={{ failure, writer: run.writer }}
            onUpdate={onRetry}
            writeBlock={writeBlock}
            controls={row}
          />
        ) : (
          <section
            aria-label="Walkthrough status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-4 text-ui"
          >
            <WalkthroughFailureLine copy={failureCopy(failure, run)} />
            {row(retry)}
          </section>
        )}
      </header>
      {children}
    </Column>
  );
}

type Code = {
  sections: ReturnType<typeof reviewCodeSections>;
  eager: ReturnType<typeof eagerSections>;
  branch: ComparedBranch | undefined;
  uncommitted: readonly string[];
  settled: boolean;
};

const hasCode = (code: ReviewCodeFiles, branch: ComparedBranch | undefined) =>
  (branch !== undefined && code.branch.length > 0) || code.worktree.length > 0;

function useReviewCode(
  props: DocumentProps,
  content: WalkthroughContent | undefined,
): Code {
  const hidden = props.interaction.hidden === true;
  const changes = useHeldWhileHidden(
    useChanges(props.scope, props.context.connection),
    hidden,
  );
  const result = useHeldWhileHidden(
    useBranchChanges(props.scope, props.context.connection, props.base).result,
    hidden,
  );
  const branch = Option.getOrUndefined(AsyncResult.value(result));
  const sections = reviewCodeSections({
    content: content?.outcome === 'nothing' ? undefined : content,
    branch: branch?.files ?? [],
    worktree: changes.changes,
  });
  return {
    sections,
    eager: eagerSections(sections, branch !== undefined, DIFF_WINDOW_FILES),
    branch,
    uncommitted: changes.changes.map((change) => change.path),
    settled: branch !== undefined,
  };
}

export function ReviewDocument(props: DocumentProps) {
  const writer = useWalkthroughWriter(props);
  const writeBlock =
    useWorkspaceWriteBlock(props.context) ?? writer.status?.block;
  const {
    result,
    phase: observedPhase,
    read,
    refresh,
  } = useWalkthrough(props.scope, props.context);
  const activity = useWalkthroughActivity(props.scope, props.context);
  const write = useStartWalkthrough(
    props.scope,
    props.context,
    props.base,
    observedPhase && observedPhase.kind !== 'unwritten'
      ? observedPhase.run
      : undefined,
    writer.next,
  );
  const phase = read
    ? walkthroughPhase(acknowledgedWalkthrough(read, write.accepted))
    : observedPhase;
  const code = useReviewCode(
    props,
    phase?.kind === 'ready' ? phase.content : undefined,
  );
  const everyFile = (
    <ReviewCode
      document={props}
      entry="review:all"
      code={code.sections.outside}
      branch={code.branch}
      eager
      label="Every changed file"
    />
  );
  if (phase === undefined)
    return AsyncResult.isFailure(result) ? (
      <div data-review-scroll="" className="@container h-full overflow-auto">
        <Column compact>
          <StateFailure
            className="px-0"
            description="The walkthrough could not be read."
            onRetry={refresh}
          />
          {everyFile}
        </Column>
      </div>
    ) : (
      <StateSpinner label="Loading walkthrough" />
    );
  const body = () => {
    const startFailure = initialWriteFailure(phase, write.failure);
    if (startFailure)
      return (
        <Failed
          run={startFailure.run}
          failure={startFailure.failure}
          waiting={write.pending}
          onRetry={write.start}
          writeBlock={writeBlock}
          document={props}
          writer={writer}
        >
          {everyFile}
        </Failed>
      );
    switch (phase.kind) {
      case 'unwritten':
        if (code.settled && !hasCode(code.sections.outside, code.branch))
          return <NoChanges {...props} />;
        return (
          <Column compact>
            <WalkthroughStart
              document={props}
              writer={writer}
              waiting={write.pending}
              onWrite={write.start}
            />
            {everyFile}
          </Column>
        );
      case 'writing':
        return (
          <Writing run={phase.run} activity={activity}>
            {everyFile}
          </Writing>
        );
      case 'failed':
        return (
          <Failed
            run={phase.run}
            failure={phase.failure}
            waiting={write.pending}
            onRetry={write.start}
            writeBlock={writeBlock}
            document={props}
            writer={writer}
          >
            {everyFile}
          </Failed>
        );
      case 'ready': {
        const update = readyUpdate(phase, write);
        return (
          <Written
            key={phase.run.id}
            run={phase.run}
            content={phase.content}
            freshness={phase.freshness}
            props={props}
            onUpdate={write.start}
            writeBlock={writeBlock}
            writer={writer}
            progressRun={phase.attempt ?? phase.run}
            activity={activity}
            requesting={write.pending}
            reused={
              write.accepted?.state.status === 'ready' &&
              write.accepted.id === phase.run.id
            }
            updateFailure={update.failure}
            code={code}
          />
        );
      }
    }
  };
  return (
    <div data-review-scroll="" className="@container h-full overflow-auto">
      {body()}
    </div>
  );
}
