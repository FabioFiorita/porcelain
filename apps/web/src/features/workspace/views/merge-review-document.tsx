import {
  branchReviewRange,
  mergeBranchChanges,
} from '@porcelain/client/changes/rules';
import type { OverviewClaims } from '@porcelain/client/walkthroughs/rules';
import { StateNotice } from '@/shared/views/state-notice';
import { useMergeReview } from '../queries/merge-review';
import { useReviewedMarks } from '../queries/reviewed';
import { countedClaims } from '../rules/merge-review';
import type { BranchDocumentProps, ComparedBranch } from './branch-document';
import { BranchState } from './branch-state';
import { CopyAgentPrompt } from './copy-agent-prompt';
import { CodePending } from './document-pending';
import { MergeReviewOverview } from './merge-review-overview';
import { MergeReviewStep } from './merge-review-step';

export function MergeReviewDocument({
  step,
  ...props
}: BranchDocumentProps & { step: string | undefined }) {
  const { review, pending } = useMergeReview(props.scope, props.context);
  const waiting = <CodePending label="Loading the merge review" />;
  if (pending) return waiting;
  return (
    <BranchState
      scope={props.scope}
      context={props.context}
      base={props.base}
      pending={waiting}
    >
      {(branch) =>
        review ? (
          <CountedReview
            {...props}
            step={step}
            review={review}
            branch={branch}
          />
        ) : (
          <StateNotice
            message="No merge review yet. Ask the agent that built this branch to explain its files."
            action={
              <CopyAgentPrompt
                scope={props.scope}
                context={props.context}
                files={branch.files.length}
              />
            }
          />
        )
      }
    </BranchState>
  );
}

function CountedReview({
  step,
  review,
  branch,
  ...props
}: BranchDocumentProps & {
  step: string | undefined;
  review: OverviewClaims;
  branch: ComparedBranch;
}) {
  const range = branchReviewRange(branch);
  const claims = countedClaims(
    review.items,
    mergeBranchChanges(
      branch.files,
      useReviewedMarks(props.scope, props.context, range),
    ),
  ).filter(({ items }) => items.length > 0);
  const shown = claims.find(({ claim }) => claim.id === step);
  return shown ? (
    <MergeReviewStep
      key={shown.claim.id}
      {...props}
      branch={branch}
      range={range}
      claims={claims}
      shown={shown}
      check={review.check}
    />
  ) : (
    <MergeReviewOverview
      {...props}
      branch={branch}
      review={review}
      claims={claims}
    />
  );
}
