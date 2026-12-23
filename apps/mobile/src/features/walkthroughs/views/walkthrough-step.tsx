import { useRouter } from 'expo-router';
import { commentsAt } from '@porcelain/client/comments/rules';
import {
  continuesInStep,
  nextStepLabel,
  plainText,
  reviewFilesLabel,
  stepMarkdown,
  stepTurns,
  stopConversations,
  type WalkthroughContent,
  type WalkthroughRun,
} from '@porcelain/client/walkthroughs/rules';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { RichText } from '../../../components/ui/rich-text';
import { Text } from '../../../components/ui/text';
import { useCopyText } from '../../../shared/application/copy';
import { DraftComments, newCommentParams, useComments } from '../../comments';
import type { Workspace } from '../../projects/index';
import { LineSelectionBar } from '../../workspace/index';
import { useMarkFiles } from '../commands/review';
import { useConversations } from '../queries/conversations';
import { useGuideReview } from '../queries/review';
import { useChangedFileOpening } from './changed-file-opening';
import { Column } from './column';
import { StepFiles } from './step-files';
import { WalkthroughConversation } from './walkthrough-conversation';
import { StepCall } from './walkthrough-decision';
import { StepPictures } from './walkthrough-evidence';
import { StepExcerpt } from './walkthrough-excerpt';

function StepActions({
  workspace,
  run,
  content,
  step,
}: {
  workspace: Workspace;
  run: WalkthroughRun;
  content: WalkthroughContent;
  step: number;
}) {
  const router = useRouter();
  const stop = content.stops[step - 1]!;
  const { view } = useConversations({ workspace, run });
  const copy = useCopyText('step', 'The step could not be copied.');
  return (
    <>
      <Button
        label="Comment"
        variant="plain"
        size="sm"
        accessibilityLabel="Comment on this step"
        onPress={() =>
          router.push({
            pathname: '/comment',
            params: newCommentParams(workspace.key, {
              kind: 'step',
              title: plainText(stop.title),
            }),
          })
        }
      />
      <Button
        label="Copy"
        variant="plain"
        size="sm"
        accessibilityLabel="Copy this step for an agent"
        onPress={() =>
          copy.copy(
            stepMarkdown({
              run,
              stop,
              step,
              total: content.stops.length,
              decisions: view?.decisions,
            }),
          )
        }
      />
      {copy.failure ? (
        <Text variant="caption" tone="destructive" accessibilityRole="alert">
          {copy.failure}
        </Text>
      ) : null}
    </>
  );
}

export function WalkthroughStep({
  workspace,
  run,
  content,
  step,
  onNext,
  onDone,
}: {
  workspace: Workspace;
  run: WalkthroughRun;
  content: WalkthroughContent;
  step: number;
  onNext: () => void;
  onDone?: (() => void) | undefined;
}) {
  const stop = content.stops[step - 1]!;
  const title = plainText(stop.title);
  const owner = { workspace, run };
  const page = `walkthrough:${run.id}:${step}`;
  const review = useGuideReview(workspace, content);
  const marking = useMarkFiles(workspace, review.range);
  const opening = useChangedFileOpening(workspace);
  const { view } = useConversations(owner);
  const { view: comments } = useComments(workspace);
  const { onLines, below } = stepTurns(
    stop.excerpts,
    stopConversations(view, stop.title),
  );
  const next = nextStepLabel(content.stops, step);
  const left = review.steps[step - 1]?.left ?? 0;
  const leave = next ? onNext : onDone;
  const decision = stop.attention?.decision;
  const call = stop.attention ? (
    <StepCall owner={owner} step={step} attention={stop.attention} />
  ) : null;
  return (
    <Column
      place={page}
      overlay={<LineSelectionBar workspace={workspace} page={page} />}
    >
      {(scroller) => (
        <>
          <Box gap={2}>
            <RichText text={stop.title} variant="title" />
            <RichText text={stop.summary} />
            {decision ? (
              <Text variant="secondary" tone="warn">
                <Text variant="secondary" tone="warn" weight="medium">
                  Your call:
                </Text>{' '}
                {plainText(decision.question)}
              </Text>
            ) : null}
          </Box>
          {decision ? null : call}
          <StepPictures
            workspace={workspace}
            run={run}
            step={step}
            pictures={stop.pictures}
          />
          {stop.excerpts.map((excerpt, index) => (
            <StepExcerpt
              key={index}
              owner={owner}
              page={page}
              title={stop.title}
              excerpt={excerpt}
              section={String(index)}
              turns={onLines[index]!}
              continues={continuesInStep(content.stops, step, excerpt.path)}
              review={review}
              marking={marking}
              opening={opening}
            />
          ))}
          {decision ? call : null}
          <StepFiles
            groups={stop.files}
            opening={opening}
            review={review}
            marking={marking}
          />
          {opening.failure}
          <DraftComments
            workspace={workspace}
            drafts={commentsAt(
              comments,
              (anchor) => anchor.kind === 'step' && anchor.title === title,
            )}
          />
          <WalkthroughConversation
            owner={owner}
            title={stop.title}
            stepTitle={title}
            turns={below}
            scroller={scroller}
            actions={
              <StepActions
                workspace={workspace}
                run={run}
                content={content}
                step={step}
              />
            }
          />
          {left > 0 || leave ? (
            <Box gap={2}>
              {marking.failure ? (
                <Text
                  variant="caption"
                  tone="destructive"
                  accessibilityRole="alert"
                >
                  {marking.failure}
                </Text>
              ) : null}
              <Button
                label={
                  left > 0
                    ? reviewFilesLabel(left)
                    : next
                      ? 'Continue'
                      : 'Back to all steps'
                }
                disabled={left > 0 && !marking.blocked && marking.disabled}
                onPress={() => {
                  if (left > 0)
                    marking.toggle(
                      review.closing[step - 1] ?? { branch: [], worktree: [] },
                    );
                  leave?.();
                }}
              />
              {next ? (
                <Text variant="caption" tone="muted" className="text-center">
                  {next}
                </Text>
              ) : null}
            </Box>
          ) : null}
        </>
      )}
    </Column>
  );
}
