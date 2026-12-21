import { useWorkspaceWriteBlock } from '@/shared/workspace/connection';
import { createPortal } from 'react-dom';
import { useHotkey } from '@tanstack/react-hotkeys';
import { BarAction } from '@/shared/workspace/bar-action';
import { SHORTCUTS } from '@/shared/workspace/shortcuts';
import type { DocumentInteraction } from '../rules/documents';
import { useReviewedMarks } from '../queries/reviewed';
import {
  mergeBranchChanges,
  mergeReviewChanges,
  type BranchFile,
  type ChangeList,
} from '@porcelain/client/changes/rules';
import { useId, type ReactNode } from 'react';
import { SidebarActionMenu } from './sidebar-action-menu';
import { TruncatedText } from '@/shared/views/truncated-text';
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from '@/components/ui/tooltip';
import { reviewedCommandFailure } from '@porcelain/client/changes';
import { Cause } from 'effect';
import { notify } from '@/shared/views/notify';
import { AsyncResult } from 'effect/reactivity';
import {
  CheckIcon,
  CircleAlertIcon,
  EyeOffIcon,
  LoaderCircleIcon,
  RotateCcwIcon,
} from 'lucide-react';
import { Checkbox } from '@/components/ui/shadcn/checkbox';
import { Button } from '@/components/ui/button';
import { cn } from '@/shared/lib/utils';
import {
  useMarkAllReviewed,
  useToggleStepReviewed,
  useMarkReviewed,
  useUnmarkReviewed,
} from '../commands/reviewed';
import {
  reviewErrorMessage,
  type ReviewChangeItem,
  type ReviewScope,
  type ReviewStatus,
} from '@porcelain/client/changes/rules';
import {
  type BulkReviewReport,
  bulkReportText,
  markAllPlan,
  type ReviewableItem,
  reviewedControlLabel,
  unavailableReviewText,
  type ReviewRange,
  WORKTREE_RANGE,
} from '@porcelain/client/changes/rules';
import { type ConnectionContext } from '@/shared/workspace/connection';

export function fileReviewControl(
  scope: ReviewScope,
  context: ConnectionContext,
  item: ReviewChangeItem,
  current = true,
) {
  return {
    path: item.path,
    fingerprint: item.fingerprint ?? null,
    reviewed: item.reviewStatus === 'reviewed',
    stale: item.reviewStatus === 'stale',
    current,
    control: (
      <ReviewedControl
        key={`review:${item.path}`}
        scope={scope}
        context={context}
        path={item.path}
        fingerprint={item.fingerprint}
        status={item.reviewStatus}
        current={current}
        compact
      />
    ),
  };
}

export function ReviewedControl({
  scope,
  context,
  path,
  fingerprint,
  status,
  current = true,
  compact = false,
  range = WORKTREE_RANGE,
}: {
  scope: ReviewScope;
  context: ConnectionContext;
  path: string;
  fingerprint: string | null | undefined;
  status: ReviewStatus;
  current?: boolean;
  compact?: boolean;
  range?: ReviewRange;
}) {
  const writeBlock = useWorkspaceWriteBlock(context);
  const mark = useMarkReviewed(scope, context, range);
  const unmark = useUnmarkReviewed(scope, context, range);
  const pending = mark.result.waiting || unmark.result.waiting;
  const error = reviewedCommandFailure(mark.result, unmark.result);

  if (fingerprint === null || fingerprint === undefined)
    return (
      <span
        title={unavailableReviewText([path])}
        className="inline-flex items-center gap-1 text-2xs text-muted-foreground"
      >
        <EyeOffIcon className="size-3" aria-hidden="true" />
        {compact ? 'Not reviewable' : 'Not reviewable: too large or unreadable'}
      </span>
    );

  const reviewed = status === 'reviewed';
  const label = reviewedControlLabel(path, status);
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              size={compact ? 'icon-xs' : 'xs'}
              variant={reviewed ? 'ghost' : 'outline'}
              aria-pressed={reviewed}
              disabled={pending || Boolean(writeBlock) || !current}
              focusableWhenDisabled
              aria-description={writeBlock}
              aria-label={label}
              onClick={() => {
                if (reviewed) unmark.start(path);
                else mark.start({ path, fingerprint });
              }}
            >
              <ReviewedIcon
                pending={pending}
                status={status}
                compact={compact}
              />
              {!compact && reviewedText(status)}
            </Button>
          }
        />
        <TooltipContent role="tooltip" className="break-all">
          {writeBlock ?? label}
        </TooltipContent>
      </Tooltip>
      {error !== undefined && (
        <TruncatedText
          className="max-w-52 text-2xs text-destructive"
          render={<span role="alert" />}
          text={reviewErrorMessage(error)}
        />
      )}
    </span>
  );
}

export function ReviewedCheckbox({
  scope,
  context,
  path,
  fingerprint,
  status,
  latest,
  onStart,
}: {
  scope: ReviewScope;
  context: ConnectionContext;
  path: string;
  fingerprint: string | null | undefined;
  status: ReviewStatus;
  latest: boolean;
  onStart: () => void;
}) {
  const writeBlock = useWorkspaceWriteBlock(context);
  const mark = useMarkReviewed(scope, context, WORKTREE_RANGE);
  const unmark = useUnmarkReviewed(scope, context, WORKTREE_RANGE);
  const busy = mark.result.waiting || unmark.result.waiting;
  const failure = reviewedCommandFailure(mark.result, unmark.result);
  const error = latest ? failure : undefined;
  const hintId = useId();
  const reviewed = status === 'reviewed';
  const reviewable = fingerprint !== null && fingerprint !== undefined;
  const staleHint =
    status === 'stale' ? 'Changed since reviewed' : 'Toggle reviewed';
  const hint =
    writeBlock ?? (reviewable ? staleHint : unavailableReviewText([path]));
  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <Checkbox
              checked={reviewed}
              aria-label={`${path} reviewed`}
              aria-describedby={hintId}
              aria-invalid={error !== undefined}
              disabled={busy || !reviewable || Boolean(writeBlock)}
              aria-busy={busy}
              onCheckedChange={() => {
                if (
                  writeBlock ||
                  busy ||
                  fingerprint === null ||
                  fingerprint === undefined
                )
                  return;
                onStart();
                if (reviewed) unmark.start(path);
                else mark.start({ path, fingerprint });
              }}
            />
          }
        />
        <TooltipContent role="tooltip" className="break-all">
          {error === undefined ? hint : reviewErrorMessage(error)}
        </TooltipContent>
      </Tooltip>
      <span id={hintId} hidden>
        {hint}
      </span>
      {error !== undefined && (
        <span role="alert" className="sr-only">
          {reviewErrorMessage(error)}
        </span>
      )}
    </>
  );
}

type StepReviewScope = {
  scope: ReviewScope;
  context: ConnectionContext;
  branchFiles: readonly BranchFile[];
  changes: ChangeList;
  committed: readonly string[];
  dirty: readonly string[];
  range: ReviewRange;
};

function useStepReview({
  scope,
  context,
  branchFiles,
  changes,
  committed,
  dirty,
  range,
}: StepReviewScope) {
  const branch = mergeBranchChanges(
    branchFiles,
    useReviewedMarks(scope, context, range),
    committed,
  );
  const worktree = mergeReviewChanges(
    changes,
    useReviewedMarks(scope, context),
    dirty,
  );
  const { reviewed, disabled, toggle, writeBlock } = useToggleStepReviewed(
    scope,
    context,
    range,
    branch,
    worktree,
    (notice) => notify(notice),
  );

  const entries = [...branch, ...worktree];
  return {
    reviewed,
    disabled,
    toggle,
    writeBlock,
    count: entries.length,
    done: entries.filter((item) => item.reviewStatus === 'reviewed').length,
  };
}

export function StepReviewMenu({
  label,
  children,
  ...props
}: StepReviewScope & { label: string; children: ReactNode }) {
  const { reviewed, disabled, toggle, writeBlock, count, done } =
    useStepReview(props);
  return (
    <SidebarActionMenu
      label={label}
      actions={[
        {
          id: 'review',
          label: reviewed ? 'Mark step unreviewed' : 'Mark step reviewed',
          disabled,
        },
      ]}
      writeBlock={writeBlock}
      onAction={toggle}
    >
      {(menu) => (
        <div className="flex min-w-0 items-center">
          {children}
          <span
            aria-label={`${done} of ${count} reviewed`}
            className="ml-auto text-2xs tabular-nums text-muted-foreground"
          >
            {done}/{count}
          </span>
          {menu}
        </div>
      )}
    </SidebarActionMenu>
  );
}

export function StepReviewed({
  interaction,
  ...props
}: StepReviewScope & { interaction: DocumentInteraction }) {
  const { reviewed, disabled, toggle, writeBlock } = useStepReview(props);
  if (!interaction.toolbarTarget) return null;
  return createPortal(
    <>
      {interaction.active && <StepReviewShortcut toggle={toggle} />}
      <BarAction
        label="Reviewed"
        description={
          writeBlock ??
          (reviewed ? 'Mark this step unreviewed' : 'Mark this step reviewed')
        }
        variant="outline"
        icon={CheckIcon}
        shortcut={SHORTCUTS.toggleReviewed}
        pressed={reviewed}
        disabled={disabled}
        onClick={toggle}
      />
    </>,
    interaction.toolbarTarget,
  );
}

function StepReviewShortcut({ toggle }: { toggle: () => void }) {
  useHotkey(SHORTCUTS.toggleReviewed, toggle, { ignoreInputs: true });
  return null;
}

export function MarkAllReviewed({
  scope,
  context,
  entries,
  compact = false,
  range = WORKTREE_RANGE,
}: {
  scope: ReviewScope;
  context: ConnectionContext;
  entries: readonly ReviewableItem[];
  compact?: boolean;
  range?: ReviewRange;
}) {
  const bulk = useMarkAllReviewed(scope, context, range);
  const plan = markAllPlan(entries);
  const pending = bulk.result.waiting;
  const writeBlock = useWorkspaceWriteBlock(context);
  const disabled = plan.blocked || pending || Boolean(writeBlock);
  const submit = () => {
    if (disabled) return;
    if (plan.unmarking)
      bulk.start({ kind: 'unmark', paths: plan.reviewedPaths });
    else bulk.start({ kind: 'mark', entries: plan.entries });
  };

  return (
    <span className="inline-flex min-w-0 flex-col items-end gap-1">
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              size={compact ? 'icon-xs' : 'sm'}
              variant="outline"
              disabled={disabled}
              focusableWhenDisabled
              aria-label={plan.label}
              aria-description={writeBlock}
              onClick={submit}
            >
              <MarkAllIcon pending={pending} unmarking={plan.unmarking} />
              {!compact && markAllText(pending, plan.unmarking, plan.text)}
            </Button>
          }
        />
        <TooltipContent role="tooltip" className="break-all">
          {writeBlock ?? plan.label}
        </TooltipContent>
      </Tooltip>
      {bulk.report && <BulkReport report={bulk.report} />}
      {AsyncResult.isFailure(bulk.result) && (
        <span
          role="alert"
          className="max-w-64 text-right text-2xs text-destructive"
        >
          {reviewErrorMessage(Cause.squash(bulk.result.cause))}
        </span>
      )}
    </span>
  );
}

function ReviewedIcon({
  pending,
  status,
  compact,
}: {
  pending: boolean;
  status: ReviewStatus;
  compact: boolean;
}) {
  if (pending) return <LoaderCircleIcon className="animate-spin" />;
  if (status === 'reviewed') return <CheckIcon />;
  if (status === 'stale') return <RotateCcwIcon />;
  return <CheckIcon className={cn(compact && 'invisible')} />;
}

function reviewedText(status: ReviewStatus) {
  if (status === 'reviewed') return 'Reviewed';
  if (status === 'stale') return 'Review again';
  return 'Mark reviewed';
}

function MarkAllIcon({
  pending,
  unmarking,
}: {
  pending: boolean;
  unmarking: boolean;
}) {
  if (pending) return <LoaderCircleIcon className="animate-spin" />;
  if (unmarking) return <RotateCcwIcon />;
  return <CheckIcon />;
}

function markAllText(pending: boolean, unmarking: boolean, text: string) {
  if (!pending) return text;
  return unmarking ? 'Unmarking…' : 'Marking…';
}

function BulkReport({ report }: { report: BulkReviewReport }) {
  const failed = report.failed.length;
  return (
    <span
      role={failed > 0 ? 'alert' : 'status'}
      className={cn(
        'max-w-64 text-right text-2xs leading-tight',
        failed > 0 ? 'text-destructive' : 'text-muted-foreground',
      )}
    >
      {failed > 0 && <CircleAlertIcon className="mr-1 inline size-3" />}
      {bulkReportText(report)}
    </span>
  );
}
