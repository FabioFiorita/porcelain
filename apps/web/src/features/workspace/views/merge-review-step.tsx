import { useState } from 'react';
import { useAtom, useAtomSet } from '@effect/atom-react';
import {
  ArrowLeftIcon,
  CheckIcon,
  MessageSquareIcon,
  RotateCcwIcon,
} from 'lucide-react';
import {
  counted,
  markAllPlan,
  type ReviewRange,
} from '@porcelain/client/changes/rules';
import type { OverviewClaims } from '@porcelain/client/walkthroughs/rules';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/shared/lib/utils';
import { notify } from '@/shared/views/notify';
import { BarAction } from '@/shared/workspace/bar-action';
import { useWorkspaceWriteBlock } from '@/shared/workspace/connection';
import { useReviewFiles } from '../commands/reviewed';
import { useMergeNotes, useOpenRows } from '../queries/merge-review';
import { CODE_GUTTERS } from '../rules/code-gutters';
import { MERGE_REVIEW } from '../rules/documents';
import {
  type CountedClaim,
  filesLeft,
  mergeParts,
} from '../rules/merge-review';
import { mergeShowsCode, mergeStepPassed } from '../store';
import {
  BranchDocument,
  type BranchDocumentProps,
  type ComparedBranch,
} from './branch-document';
import { DocumentToolbar } from './document-toolbar';
import { MergeEvidence } from './merge-review-evidence';
import { MergeParts } from './merge-review-parts';

type StepProps = BranchDocumentProps & {
  branch: ComparedBranch;
  range: ReviewRange;
  claims: readonly CountedClaim[];
  shown: CountedClaim;
};

export function MergeReviewStep({
  branch,
  range,
  claims,
  shown,
  check,
  ...props
}: StepProps & { check: OverviewClaims['check'] }) {
  const { claim, items } = shown;
  const { worktreeId } = props.scope;
  const [showsCode, showCode] = useAtom(mergeShowsCode(worktreeId));
  const parts = mergeParts(shown);
  const rows = useOpenRows(
    worktreeId,
    claim.id,
    parts.length === 1 ? parts[0]?.id : undefined,
  );
  const back = (
    <BarAction
      label="All claims"
      iconOnly
      icon={ArrowLeftIcon}
      onClick={() => props.onOpen(MERGE_REVIEW)}
    />
  );
  const actions = (
    <StepActions
      {...props}
      branch={branch}
      range={range}
      claims={claims}
      shown={shown}
    />
  );
  const views = (
    <Tabs
      value={showsCode ? 'code' : 'parts'}
      onValueChange={(value) => showCode(value === 'code')}
    >
      <TabsList aria-label="How to read this claim">
        <TabsTrigger value="parts">By part</TabsTrigger>
        <TabsTrigger value="code">All the code</TabsTrigger>
      </TabsList>
    </Tabs>
  );
  if (showsCode)
    return (
      <BranchDocument
        {...props}
        compared={branch}
        pile={`merge-review:${claim.id}`}
        only={parts.flatMap((part) => part.items.map(({ path }) => path))}
        groups={
          new Map(
            parts.flatMap(({ name, items: own }) =>
              own.map(
                ({ path }) => [path, { label: name, folded: false }] as const,
              ),
            ),
          )
        }
        heading={{
          title: claim.title,
          titleLabel: claim.title,
          leading: back,
          after: actions,
          below: views,
        }}
      />
    );
  return (
    <>
      <DocumentToolbar
        inline
        title={claim.title}
        leading={back}
        subtitle={counted(items.length, 'file')}
        below={views}
      >
        {actions}
      </DocumentToolbar>
      <ScrollArea className="h-0 min-h-0 flex-1">
        <div
          className={cn(
            'mx-auto w-full max-w-280 space-y-8 pt-5 pb-16',
            CODE_GUTTERS,
          )}
        >
          <MergeEvidence
            shown={shown}
            files={branch.files}
            check={check}
            rows={rows}
            onOpen={props.onOpen}
          />
          <MergeParts
            {...props}
            branch={branch}
            range={range}
            parts={parts}
            title={parts.length > 1 ? 'Changes' : 'Files'}
            rows={rows}
          />
        </div>
      </ScrollArea>
    </>
  );
}

function StepActions({
  scope,
  context,
  onOpen,
  branch,
  range,
  claims,
  shown: { claim, items, left },
}: StepProps) {
  const review = useReviewFiles(scope, context, range);
  const pass = useAtomSet(mergeStepPassed(scope.worktreeId));
  const writeBlock = useWorkspaceWriteBlock(context);
  const plan = markAllPlan(items);
  const [saving, setSaving] = useState(false);
  const submit = () => {
    setSaving(true);
    const before = filesLeft(claims);
    review({
      ...(plan.unmarking
        ? { kind: 'unmark', paths: plan.reviewedPaths }
        : { kind: 'mark', entries: plan.entries }),
      settled: ({ refusal }) => {
        setSaving(false);
        if (refusal) {
          notify(refusal);
          return;
        }
        if (plan.unmarking) return;
        pass({ step: claim.id, left: before });
        onOpen(MERGE_REVIEW);
      },
    });
  };
  return (
    <>
      <StepNote
        worktreeId={scope.worktreeId}
        branch={branch.head.branch}
        step={claim.id}
      />
      <Button
        size="sm"
        variant={plan.unmarking ? 'outline' : 'default'}
        disabled={plan.blocked || saving || Boolean(writeBlock)}
        focusableWhenDisabled
        aria-busy={saving}
        aria-description={writeBlock}
        onClick={submit}
      >
        {plan.unmarking ? (
          <RotateCcwIcon data-icon="inline-start" />
        ) : (
          <CheckIcon data-icon="inline-start" />
        )}
        {plan.unmarking ? 'Review again' : `Looks right, ${left} fewer`}
      </Button>
    </>
  );
}

function StepNote({
  worktreeId,
  branch,
  step,
}: {
  worktreeId: string;
  branch: string | undefined;
  step: string;
}) {
  const { notes, write } = useMergeNotes(worktreeId, branch);
  const note = notes[step] ?? '';
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button size="sm" variant="outline">
            <MessageSquareIcon data-icon="inline-start" />
            {note.trim() ? 'Your note' : 'Something is off'}
          </Button>
        }
      />
      <PopoverContent align="end" className="w-80">
        <Textarea
          autoFocus
          aria-label="What is off"
          placeholder="What should the agent answer or fix?"
          value={note}
          onChange={(event) => write(step, event.target.value)}
        />
        <p className="text-muted-foreground">
          Saved here. Copy all your notes for the agent from the list of claims.
        </p>
      </PopoverContent>
    </Popover>
  );
}
