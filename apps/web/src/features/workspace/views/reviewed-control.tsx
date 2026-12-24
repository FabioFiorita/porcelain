import { useWorkspaceWriteBlock } from '@/shared/workspace/connection';
import { useReviewedMarks } from '../queries/reviewed';
import {
  mergeBranchChanges,
  mergeReviewChanges,
  type BranchFile,
  type ChangeList,
} from '@porcelain/client/changes/rules';
import { useId, useState, type ReactNode } from 'react';
import { SidebarActionMenu } from './sidebar-action-menu';
import { TruncatedText } from '@/shared/views/truncated-text';
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from '@/components/ui/tooltip';
import type { ReviewedOutcome } from '@porcelain/client/changes';
import { notify } from '@/shared/views/notify';
import {
  CheckIcon,
  CircleAlertIcon,
  EyeOffIcon,
  RotateCcwIcon,
} from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { cn } from '@/shared/lib/utils';
import {
  useReviewFiles,
  useToggleReviewed,
  useToggleStepReviewed,
} from '../commands/reviewed';
import {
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
  const [error, setError] = useState<string>();
  const { writeBlock, toggle } = useToggleReviewed(
    scope,
    context,
    (notice) => setError(notice.description),
    range,
  );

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
              disabled={Boolean(writeBlock) || !current}
              focusableWhenDisabled
              aria-description={writeBlock}
              aria-label={label}
              onClick={() => {
                setError(undefined);
                toggle({ path, fingerprint, reviewed });
              }}
            >
              <ReviewedIcon status={status} compact={compact} />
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
          text={error}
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
}: {
  scope: ReviewScope;
  context: ConnectionContext;
  path: string;
  fingerprint: string | null | undefined;
  status: ReviewStatus;
}) {
  const [error, setError] = useState<string>();
  const { writeBlock, toggle } = useToggleReviewed(scope, context, (notice) =>
    setError(notice.description),
  );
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
              disabled={!reviewable || Boolean(writeBlock)}
              onCheckedChange={() => {
                setError(undefined);
                toggle({ path, fingerprint, reviewed });
              }}
            />
          }
        />
        <TooltipContent role="tooltip" className="break-all">
          {error ?? hint}
        </TooltipContent>
      </Tooltip>
      <span id={hintId} hidden>
        {hint}
      </span>
      {error !== undefined && (
        <TruncatedText
          className="max-w-52 shrink-0 text-2xs text-destructive"
          render={<span role="alert" />}
          text={error}
        />
      )}
    </>
  );
}

export type StepReviewScope = {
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

export function FileReviewed({
  path,
  ...props
}: StepReviewScope & { path: string }) {
  const { reviewed, disabled, toggle, writeBlock, count } =
    useStepReview(props);
  if (count === 0) return null;
  return (
    <label
      title={writeBlock}
      className="flex min-h-7 shrink-0 cursor-pointer items-center gap-1.5 px-1 text-caption text-muted-foreground has-disabled:cursor-default"
    >
      <Checkbox
        checked={reviewed}
        aria-label={`${path} reviewed`}
        disabled={disabled}
        onCheckedChange={toggle}
      />
      <span aria-hidden className="hidden @lg:inline">
        Reviewed
      </span>
    </label>
  );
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
  const review = useReviewFiles(scope, context, range);
  const [outcome, settled] = useState<ReviewedOutcome>();
  const plan = markAllPlan(entries);
  const writeBlock = useWorkspaceWriteBlock(context);
  const disabled = plan.blocked || Boolean(writeBlock);
  const submit = () => {
    if (disabled) return;
    settled(undefined);
    review({
      ...(plan.unmarking
        ? { kind: 'unmark', paths: plan.reviewedPaths }
        : { kind: 'mark', entries: plan.entries }),
      settled,
    });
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
              {plan.unmarking ? <RotateCcwIcon /> : <CheckIcon />}
              {!compact && plan.text}
            </Button>
          }
        />
        <TooltipContent role="tooltip" className="break-all">
          {writeBlock ?? plan.label}
        </TooltipContent>
      </Tooltip>
      {outcome?.report && <BulkReport report={outcome.report} />}
      {outcome?.refusal && !outcome.report && (
        <span
          role="alert"
          className="max-w-64 text-right text-2xs text-destructive"
        >
          {outcome.refusal.description}
        </span>
      )}
    </span>
  );
}

function ReviewedIcon({
  status,
  compact,
}: {
  status: ReviewStatus;
  compact: boolean;
}) {
  if (status === 'reviewed') return <CheckIcon />;
  if (status === 'stale') return <RotateCcwIcon />;
  return <CheckIcon className={cn(compact && 'invisible')} />;
}

function reviewedText(status: ReviewStatus) {
  if (status === 'reviewed') return 'Reviewed';
  if (status === 'stale') return 'Review again';
  return 'Mark reviewed';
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
