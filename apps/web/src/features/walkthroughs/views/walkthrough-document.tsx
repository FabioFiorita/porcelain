import { useWorkspaceWriteBlock } from '@/shared/workspace/connection';
import { useState, type ReactNode } from 'react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  failureCopy,
  readyUpdate,
  initialWriteFailure,
  reviewCodeSections,
  walkthroughModelLabel,
  acknowledgedWalkthrough,
  walkthroughPhase,
  type ReviewCode as ReviewCodeFiles,
  type WalkthroughActivity,
  type WalkthroughContent,
  type WalkthroughFailure,
  type WalkthroughRun,
  type WalkthroughStatusInput,
} from '@porcelain/client/walkthroughs/rules';
import {
  CODE_GUTTERS,
  NoChanges,
  type ComparedBranch,
  type DocumentProps,
} from '@/features/workspace/index';
import { useBranchChanges, useChanges } from '@/features/changes/index';
import { Button } from '@/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { StateFailure, StateSpinner } from '@/shared/views/state-notice';
import { useHeldWhileHidden } from '@/shared/hooks/use-held-while-hidden';
import { useStartWalkthrough } from '../commands/start-walkthrough';
import {
  useWalkthrough,
  useWalkthroughActivity,
  useWalkthroughInView,
} from '../queries/walkthrough';
import { fileReview } from '../queries/review';
import { useSteadyPhase } from '../queries/steady-phase';
import { useWalkthroughWriter } from '../queries/writer';
import { WalkthroughAbout, WalkthroughSource } from './walkthrough-about';
import { BeforeAfter } from './before-after';
import { SectionedChange } from './sectioned-change';
import { WalkthroughEnd } from './walkthrough-end';
import { WalkthroughGuide } from './walkthrough-guide';
import { WalkthroughStep } from './walkthrough-step';
import {
  WalkthroughFailureLine,
  WalkthroughStatus,
} from './walkthrough-status';
import { WalkthroughStart } from './walkthrough-start';
import {
  WalkthroughWriterRow,
  type WriterAction,
} from './walkthrough-writer-notice';
import { ReviewCode } from './walkthrough-code';

function Column({ children }: { children: ReactNode }) {
  return (
    <div className={cn('flex w-full flex-col gap-5 py-4', CODE_GUTTERS)}>
      {children}
    </div>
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
  freshness: WalkthroughStatusInput['freshness'];
  progressRun: WalkthroughRun;
  requesting: boolean;
  reused: boolean;
  props: DocumentProps;
  onUpdate: () => void;
  writeBlock: string | undefined;
  writer: ReturnType<typeof useWalkthroughWriter>;
  updateFailure: WalkthroughStatusInput['failure'];
}) {
  const changes = useChanges(props.scope, props.context.connection);
  const review = fileReview(props, code.branch, changes);
  const behind = freshness === 'changed';
  const unopened =
    progressRun.state.status === 'ready' && progressRun.id !== run.id;
  const updating =
    requesting ||
    updateFailure !== undefined ||
    progressRun.state.status !== 'ready' ||
    unopened;
  const controls = (action: WriterAction) => (
    <WalkthroughWriterRow
      document={props}
      writer={writer}
      action={action}
      existingMessage={updateFailure?.failure.message}
    />
  );
  const update: WriterAction = {
    label: 'Update',
    name: 'Update walkthrough',
    variant: behind ? 'outline' : 'ghost',
    disabled: Boolean(writeBlock),
    description: writeBlock,
    onClick: onUpdate,
  };
  const banner = () => {
    if (updating)
      return (
        <WalkthroughStatus
          run={progressRun}
          activity={activity}
          requesting={requesting}
          freshness={freshness}
          failure={updateFailure}
          onUpdate={onUpdate}
          writeBlock={writeBlock}
          controls={controls}
          unopened={unopened}
        />
      );
    if (behind)
      return (
        <section
          aria-label="Walkthrough status"
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-lg border bg-muted/50 py-1.5 pr-2 pl-3"
        >
          <p role="status" className="text-ui">
            Written before the latest changes.
          </p>
          {controls(update)}
        </section>
      );
    return reused ? (
      <p role="status" className="text-ui text-muted-foreground">
        Already up to date.
      </p>
    ) : undefined;
  };
  const written = (
    <>
      Written by {walkthroughModelLabel(run, writer.settings)} from reading the
      code, not from running it.
    </>
  );
  if (content.sections)
    return (
      <SectionedChange
        document={props}
        run={run}
        content={content}
        sections={content.sections}
        outside={code.sections.outside}
        banner={banner()}
        written={written}
      />
    );
  if (content.change)
    return (
      <BeforeAfter
        document={props}
        run={run}
        content={content}
        change={content.change}
        code={code.sections}
        branch={code.branch}
        banner={banner()}
        source={written}
      />
    );
  return (
    <WalkthroughGuide
      document={props}
      run={run}
      content={content}
      about={<WalkthroughAbout content={content} />}
      source={
        <WalkthroughSource
          document={props}
          run={run}
          content={content}
          model={walkthroughModelLabel(run, writer.settings)}
          controls={!updating && !behind && controls(update)}
        />
      }
      banner={banner()}
      review={review}
      steps={
        code.branch
          ? code.sections.steps
          : code.sections.steps.map(({ worktree }) => ({
              branch: [],
              worktree,
            }))
      }
      step={(step) => (
        <WalkthroughStep
          document={props}
          run={run}
          content={content}
          step={step}
          branch={code.branch}
          review={review}
        />
      )}
      end={(onOpen) => (
        <WalkthroughEnd
          document={props}
          run={run}
          content={content}
          outside={code.sections.outside}
          branch={code.branch}
          onOpen={onOpen}
        />
      )}
    />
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
}: {
  run: WalkthroughRun | undefined;
  failure: WalkthroughFailure;
  waiting: boolean;
  onRetry: () => void;
  writeBlock: string | undefined;
  document: DocumentProps;
  writer: ReturnType<typeof useWalkthroughWriter>;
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
  );
}

type Code = {
  sections: ReturnType<typeof reviewCodeSections>;
  branch: ComparedBranch | undefined;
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
    content,
    branch: branch?.files ?? [],
    worktree: changes.changes,
  });
  return {
    sections,
    branch,
    settled: branch !== undefined,
  };
}

function keepWritingInView() {
  document.activeElement
    ?.closest('[data-comment-composer]')
    ?.scrollIntoView({ block: 'nearest' });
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
  useWalkthroughInView(
    props.scope,
    props.context,
    props.interaction.hidden === true,
  );
  const write = useStartWalkthrough(
    props.scope,
    props.context,
    props.base,
    observedPhase && observedPhase.kind !== 'unwritten'
      ? observedPhase.run
      : undefined,
    writer.next,
  );
  const [page, setPage] = useState<HTMLElement | null>(null);
  const { phase, open } = useSteadyPhase(
    read
      ? walkthroughPhase(acknowledgedWalkthrough(read, write.accepted))
      : observedPhase,
    page,
  );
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
        <Column>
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
    const overCode = (header: ReactNode) => (
      <Column>
        {header}
        {everyFile}
      </Column>
    );
    const startFailure = initialWriteFailure(phase, write.failure);
    if (startFailure)
      return overCode(
        <Failed
          run={startFailure.run}
          failure={startFailure.failure}
          waiting={write.pending}
          onRetry={write.start}
          writeBlock={writeBlock}
          document={props}
          writer={writer}
        />,
      );
    switch (phase.kind) {
      case 'unwritten':
        if (code.settled && !hasCode(code.sections.outside, code.branch))
          return <NoChanges {...props} />;
        return overCode(
          <WalkthroughStart
            document={props}
            writer={writer}
            waiting={write.pending}
            olderVersion={phase.olderVersion === true}
            onWrite={write.start}
          />,
        );
      case 'writing':
        return overCode(
          <WalkthroughStatus run={phase.run} activity={activity} first />,
        );
      case 'failed':
        return overCode(
          <Failed
            run={phase.run}
            failure={phase.failure}
            waiting={write.pending}
            onRetry={write.start}
            writeBlock={writeBlock}
            document={props}
            writer={writer}
          />,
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
    <div className="flex h-full flex-col">
      <div
        ref={setPage}
        data-review-scroll=""
        className="@container min-h-0 flex-1 overflow-auto"
      >
        {body()}
      </div>
      {open && (
        <div
          ref={keepWritingInView}
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t bg-card px-4 py-2"
        >
          <p role="status" className="text-ui">
            The walkthrough is ready.
          </p>
          <Button size="sm" variant="outline" onClick={open}>
            Open walkthrough
          </Button>
        </div>
      )}
    </div>
  );
}
