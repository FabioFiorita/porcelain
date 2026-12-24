import { useState, type ComponentProps, type ReactNode } from 'react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  FileCodeIcon,
  GitBranchIcon,
  MessageSquareIcon,
} from 'lucide-react';
import {
  commentCountsByPath,
  commentsAt,
} from '@porcelain/client/comments/rules';
import { useComments } from '@/features/comments/index';
import {
  branchChangedFile,
  branchReviewRange,
  basename,
  groupChangedFiles,
  sameNameFolders,
  worktreeChangedFile,
  type ChangedFile,
  type ReviewScope,
} from '@porcelain/client/changes/rules';
import {
  plainText,
  reviewCodeIn,
  reviewCodeSections,
  callState,
  type CallState,
  type WalkthroughContent,
  type WalkthroughRun,
  type WalkthroughStop,
} from '@porcelain/client/walkthroughs/rules';
import { useBranchChanges, useChanges } from '@/features/changes/index';
import { FileTreeIcon } from '@/features/files/index';
import { cn } from '@/shared/lib/utils';
import {
  ChangeCounts,
  StepReviewMenu,
  ALL_CHANGES,
  REVIEW,
  CODE_CHANGES,
  entryKey,
  ReviewIndex,
  ROW,
  SupportingSections,
  SidebarDocumentRow,
  type BranchFileGrouping,
  type ChangeGrouping,
  type OpenDocument,
  type ReviewIndexProps,
  type UncommittedFileGrouping,
  useWalkthroughReading,
} from '@/features/workspace/index';
import { TruncatedText } from '@/shared/views/truncated-text';
import { useSupportingFilesApart } from '@/features/preferences/index';
import type { ConnectionContext } from '@/shared/workspace/connection';
import { useWalkthroughContent } from '../queries/walkthrough';
import {
  useConversations,
  type ConversationScope,
} from '../queries/conversations';
import { useBranchFileSizes } from './cited-files';

type BranchSlot = ComponentProps<BranchFileGrouping>;

const CALL_MARKS: Record<
  CallState,
  { text: string; label: string; className: string }
> = {
  open: { text: 'Call', label: 'Your call', className: 'text-warn' },
  'needs-commit': {
    text: 'Needs commit',
    label: 'Your call, needs a new commit',
    className: 'text-warn',
  },
  decided: {
    text: 'Decided',
    label: 'Your call, decided',
    className: 'text-muted-foreground',
  },
};

function StepCallMark({
  owner,
  stop,
  step,
}: {
  owner: ConversationScope;
  stop: WalkthroughStop;
  step: number;
}) {
  const { view } = useConversations(owner);
  const decision = stop.attention?.decision;
  if (!decision) return null;
  const mark =
    CALL_MARKS[
      callState(
        decision,
        view?.decisions.find((entry) => entry.step === step),
      )
    ];
  return (
    <span
      role="img"
      aria-label={mark.label}
      className={cn('shrink-0 text-2xs font-medium', mark.className)}
    >
      {mark.text}
    </span>
  );
}
type UncommittedSlot = ComponentProps<UncommittedFileGrouping>;

function useReadyReading(
  worktreeId: string,
  ready: ReturnType<typeof useWalkthroughContent>,
) {
  return useWalkthroughReading(
    worktreeId,
    ready?.run.id ?? '',
    ready?.content.stops.length ?? 1,
  );
}

function useStepComments(scope: ReviewScope, context: ConnectionContext) {
  const { view } = useComments({ scope, context });
  const byPath = commentCountsByPath(view);
  return (stop: WalkthroughStop, paths: readonly string[]) => {
    const title = plainText(stop.title);
    return (
      paths.reduce((sum, path) => sum + (byPath.get(path) ?? 0), 0) +
      commentsAt(
        view,
        (anchor) =>
          (anchor.kind === 'step' || anchor.kind === 'node') &&
          anchor.title === title,
      ).length
    );
  };
}

type StepRows<File> = {
  code: ReturnType<typeof reviewCodeSections>['steps'][number];
  stop: WalkthroughStop;
  step: number;
  files: readonly File[];
  elsewhere: readonly string[];
  paths: readonly string[];
};

function Folded({
  className,
  summary,
  summaryClassName,
  children,
}: {
  className?: string;
  summary: string;
  summaryClassName?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className={className}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary
        className={cn(
          'cursor-pointer px-2 py-1 text-caption',
          summaryClassName,
        )}
      >
        {summary}
      </summary>
      {open && children}
    </details>
  );
}

function ElsewhereRow({
  path,
  folder,
  where,
  onOpen,
}: {
  path: string;
  folder: string | undefined;
  where: 'branch' | 'worktree';
  onOpen: OpenDocument;
}) {
  const place = where === 'worktree' ? 'Uncommitted' : 'Committed';
  const other = where === 'worktree' ? 'Uncommitted' : 'Branch';
  return (
    <button
      type="button"
      title={`${path}\n${place}: listed under ${other}, not in this list`}
      aria-label={`${basename(path)}${folder ? ` in ${folder}` : ''} · ${place}, listed under ${other}`}
      onClick={() =>
        onOpen(
          where === 'worktree'
            ? { kind: 'change', path }
            : { kind: 'branch-file', path },
        )
      }
      className={cn(ROW, 'text-muted-foreground')}
    >
      <span className="w-3.5 shrink-0" />
      <FileTreeIcon path={path} className="size-3.5 shrink-0 opacity-60" />
      <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
        <TruncatedText className="min-w-0" text={basename(path)} />
        {folder && (
          <TruncatedText
            className="min-w-0 shrink-[3] text-2xs"
            text={`in ${folder}`}
          />
        )}
      </span>
      <span className="shrink-0 text-2xs">{place}</span>
    </button>
  );
}

type CodeFirstFiles<File> = {
  files: readonly File[];
  describe: (file: File) => ChangedFile;
  row: (file: File) => ReactNode;
  context: ConnectionContext;
};

function CodeFirstRows<File>({
  files,
  describe,
  row,
  context,
}: CodeFirstFiles<File>) {
  const apart = useSupportingFilesApart(context.connection);
  const { code, sections } = groupChangedFiles(files, apart, describe);
  return (
    <>
      {code.map(row)}
      {sections.length > 0 && (
        <Folded
          summary={`Supporting files (${files.length - code.length})`}
          summaryClassName="text-muted-foreground"
        >
          <SupportingSections sections={sections} row={row} />
        </Folded>
      )}
    </>
  );
}

function StepList<File>({
  steps,
  review,
  describe,
  activeEntry,
  onOpen,
  row,
  comments,
  elsewhere,
  run,
  reading,
  goTo,
}: {
  run: WalkthroughRun;
  reading: { step: number };
  goTo: (step: number) => void;
  review: Omit<
    ComponentProps<typeof StepReviewMenu>,
    'children' | 'label' | 'committed' | 'dirty'
  >;
  describe: (file: File) => ChangedFile;
  steps: readonly StepRows<File>[];
  activeEntry: string | undefined;
  onOpen: OpenDocument;
  row: (file: File) => ReactNode;
  comments: (stop: WalkthroughStop, paths: readonly string[]) => number;
  elsewhere: 'branch' | 'worktree';
}) {
  const [overrides, setOverrides] = useState<Readonly<Record<number, boolean>>>(
    {},
  );
  if (steps.length === 0) return null;
  const folders = sameNameFolders(steps.flatMap((entry) => entry.paths));
  return (
    <div className="mt-1 flex flex-col">
      <p className="flex px-2 pt-2 pb-1 text-2xs text-muted-foreground">
        <span>By step</span>
        <span className="ml-auto">Reviewed</span>
      </p>
      {steps.map((entry) => {
        const { stop, step, files } = entry;
        const commented = comments(stop, entry.paths);
        const count = files.length + entry.elsewhere.length;
        const expanded = overrides[step] ?? (files.length > 0 && count <= 8);
        const Icon = expanded ? ChevronDownIcon : ChevronRightIcon;
        const active =
          activeEntry === entryKey(REVIEW) && reading.step === step;
        return (
          <div
            key={step}
            role="group"
            aria-label={`Step ${step}`}
            className="flex flex-col"
          >
            <StepReviewMenu
              {...review}
              label={`Actions for step ${step}`}
              committed={entry.code.branch}
              dirty={entry.code.worktree}
            >
              <button
                type="button"
                className="shrink-0 p-1"
                aria-label={`${expanded ? 'Collapse' : 'Expand'} step ${step}`}
                aria-expanded={expanded}
                onClick={() =>
                  setOverrides((current) => ({ ...current, [step]: !expanded }))
                }
              >
                <Icon className="size-3" />
              </button>
              <div className="min-w-0 flex-1">
                <SidebarDocumentRow
                  plain
                  label={`Step ${step}`}
                  active={active}
                  onOpen={() => {
                    goTo(step);
                    onOpen(REVIEW);
                  }}
                >
                  <span className="w-3.5 shrink-0 text-center font-mono text-2xs text-muted-foreground">
                    {step}
                  </span>
                  <TruncatedText
                    className="min-w-0 flex-1"
                    text={plainText(stop.title)}
                  />
                  <StepCallMark
                    owner={{
                      scope: review.scope,
                      context: review.context,
                      run,
                    }}
                    stop={stop}
                    step={step}
                  />
                  {commented > 0 && (
                    <span
                      aria-label={
                        commented === 1 ? '1 comment' : `${commented} comments`
                      }
                      className="flex shrink-0 items-center gap-0.5 text-2xs text-muted-foreground tabular-nums"
                    >
                      <MessageSquareIcon aria-hidden className="size-3" />
                      {commented}
                    </span>
                  )}
                  <span className="sr-only">
                    {count === 1 ? '1 file' : `${count} files`}
                  </span>
                </SidebarDocumentRow>
              </div>
            </StepReviewMenu>
            {expanded && (
              <div className="pl-3">
                <CodeFirstRows
                  files={files}
                  describe={describe}
                  row={row}
                  context={review.context}
                />
                {entry.elsewhere.map((path) => (
                  <ElsewhereRow
                    key={path}
                    path={path}
                    folder={folders.get(path)}
                    where={elsewhere}
                    onOpen={onOpen}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function stepRows<File>(
  content: WalkthroughContent,
  sections: ReturnType<typeof reviewCodeSections>,
  side: 'branch' | 'worktree',
  files: readonly File[],
  pathOf: (file: File) => string,
): StepRows<File>[] {
  return content.stops.flatMap((stop, index) => {
    const code = sections.steps[index];
    if (code === undefined) return [];
    const { here, elsewhere } = reviewCodeIn(code, side);
    const listed = files.filter((file) => here.includes(pathOf(file)));
    return [
      {
        stop,
        code,
        step: index + 1,
        files: listed,
        elsewhere,
        paths: [...listed.map(pathOf), ...elsewhere],
      },
    ];
  });
}

function NotInWalkthrough<File>(props: CodeFirstFiles<File>) {
  const count = props.files.length;
  if (count === 0) return null;
  return (
    <Folded className="mt-2" summary={`Other changed files (${count})`}>
      <CodeFirstRows {...props} />
    </Folded>
  );
}

function BranchSteps({
  scope,
  context,
  base,
  items,
  row,
  activeEntry,
  onOpen,
}: BranchSlot) {
  const ready = useWalkthroughContent(scope, context);
  const { reading, goTo } = useReadyReading(scope.worktreeId, ready);
  const comments = useStepComments(scope, context);
  const worktree = useChanges(scope, context.connection);
  const result = useBranchChanges(scope, context.connection, base).result;
  const branch = Option.getOrUndefined(AsyncResult.value(result));
  const sections = reviewCodeSections({
    content: ready?.content,
    branch: items,
    worktree: worktree.changes,
  });
  const size = useBranchFileSizes(
    scope,
    context.connection,
    base,
    sections.steps.flatMap((code) => code.branch),
  );
  if (!ready || ready.content.stops.length === 0)
    return (
      <CodeFirstRows
        files={items}
        describe={branchChangedFile}
        row={(item) => row(item)}
        context={context}
      />
    );
  const steps = stepRows(
    ready.content,
    sections,
    'branch',
    items,
    (item) => item.path,
  );
  const outside = new Set(sections.outside.branch);
  return (
    <>
      <StepList
        review={{
          scope,
          context,
          range: branchReviewRange(branch),
          branchFiles: branch?.files ?? [],
          changes: worktree,
        }}
        describe={branchChangedFile}
        steps={steps}
        activeEntry={activeEntry}
        onOpen={onOpen}
        row={(item) => {
          const counts = size(item.path);
          return row(item, {
            tick: true,
            trailing: counts && <ChangeCounts counts={counts} />,
          });
        }}
        comments={comments}
        elsewhere="worktree"
        reading={reading}
        goTo={goTo}
        run={ready.run}
      />
      <NotInWalkthrough
        files={items.filter((item) => outside.has(item.path))}
        describe={branchChangedFile}
        row={(item) => row(item, { tick: true })}
        context={context}
      />
    </>
  );
}

function UncommittedSteps({
  scope,
  context,
  base,
  paths,
  row,
  activeEntry,
  onOpen,
}: UncommittedSlot) {
  const ready = useWalkthroughContent(scope, context);
  const { reading, goTo } = useReadyReading(scope.worktreeId, ready);
  const branchResult = useBranchChanges(scope, context.connection, base).result;
  const branch = Option.getOrUndefined(AsyncResult.value(branchResult));
  const worktree = useChanges(scope, context.connection);
  const comments = useStepComments(scope, context);
  const apart = useSupportingFilesApart(context.connection);
  const changeByPath = new Map(
    worktree.changes.map((change) => [change.path, change]),
  );
  const describe = (path: string) =>
    worktreeChangedFile(changeByPath.get(path) ?? { path, comparisons: [] });
  const grouped = groupChangedFiles(paths, apart, describe);
  const allChanges = (
    <SidebarDocumentRow
      plain
      label="All changes"
      active={activeEntry === entryKey(ALL_CHANGES)}
      onOpen={() => onOpen(ALL_CHANGES)}
    >
      <GitBranchIcon className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">All changes</span>
      <span className="ml-auto text-2xs text-muted-foreground tabular-nums">
        {paths.length}
      </span>
    </SidebarDocumentRow>
  );
  const codeChanges = grouped.sections.length > 0 && (
    <SidebarDocumentRow
      plain
      label="Code changes"
      active={activeEntry === entryKey(CODE_CHANGES)}
      onOpen={() => onOpen(CODE_CHANGES)}
    >
      <FileCodeIcon className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">Code changes</span>
      <span className="ml-auto text-2xs text-muted-foreground tabular-nums">
        {grouped.code.length}
      </span>
    </SidebarDocumentRow>
  );
  if (!ready || ready.content.stops.length === 0)
    return (
      <div className="flex flex-col">
        {allChanges}
        {codeChanges}
        <CodeFirstRows
          files={paths}
          describe={describe}
          row={(path) => row(path)}
          context={context}
        />
      </div>
    );
  const sections = reviewCodeSections({
    content: ready.content,
    branch: branch?.files ?? [],
    worktree: worktree.changes.filter((change) => paths.includes(change.path)),
  });
  const steps = stepRows(
    ready.content,
    sections,
    'worktree',
    paths,
    (path) => path,
  );
  const outside = new Set(sections.outside.worktree);
  return (
    <div className="flex flex-col">
      {allChanges}
      {codeChanges}
      <StepList
        review={{
          scope,
          context,
          range: branchReviewRange(branch),
          branchFiles: branch?.files ?? [],
          changes: worktree,
        }}
        describe={describe}
        steps={steps}
        activeEntry={activeEntry}
        onOpen={onOpen}
        row={(path) => row(path, { tick: true })}
        comments={comments}
        elsewhere="branch"
        reading={reading}
        goTo={goTo}
        run={ready.run}
      />
      <NotInWalkthrough
        files={paths.filter((path) => outside.has(path))}
        describe={describe}
        row={(path) => row(path, { tick: true })}
        context={context}
      />
    </div>
  );
}

const STEP_GROUPING: ChangeGrouping = {
  branch: BranchSteps,
  uncommitted: UncommittedSteps,
};

export function WalkthroughIndex(props: ReviewIndexProps) {
  return <ReviewIndex {...props} grouping={STEP_GROUPING} />;
}
