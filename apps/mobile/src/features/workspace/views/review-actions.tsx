import { useState, type ReactNode } from 'react';
import { Box } from '../../../components/ui/box';
import type { TopBarAction } from '../../../components/ui/top-bar-items';
import { useAtomSet } from '@effect/atom-react';
import { reviewedCommand } from '@porcelain/client/changes';
import {
  reviewToggle,
  unavailableReviewText,
} from '@porcelain/client/changes/rules';
import { Text } from '../../../components/ui/text';
import type { Workspace } from '../../projects/index';
import { useWriteAllowed, useWritesBlocked } from '../../access';
import {
  reviewRange,
  type ReviewFile,
  type ReviewSnapshot,
} from '../rules/comparison';

export function useReviewedAction(
  workspace: Workspace,
  snapshot: ReviewSnapshot,
  file: ReviewFile,
): { action: TopBarAction | undefined; notice: ReactNode } {
  const review = useAtomSet(
    reviewedCommand({
      connection: workspace.connection,
      scope: workspace.scope,
      range: reviewRange(snapshot),
    }),
  );
  const [failure, setFailure] = useState<{ path: string; message: string }>();
  const blocked = useWritesBlocked(workspace.connection.environmentId);
  const allowed = useWriteAllowed(workspace.connection.environmentId);
  const { path, fingerprint } = file;
  const error = failure?.path === path ? failure.message : undefined;
  const input = reviewToggle({
    path,
    fingerprint,
    reviewed: file.reviewStatus === 'reviewed',
  });
  return {
    action: input
      ? {
          kind: 'button',
          id: 'reviewed',
          label: reviewedButtonLabel(file.reviewStatus),
          icon:
            file.reviewStatus === 'reviewed'
              ? 'unmarkReviewed'
              : 'markReviewed',
          disabled: blocked,
          onPress: () => {
            if (!allowed()) return;
            setFailure(undefined);
            review({
              ...input,
              settled: ({ refusal }) =>
                setFailure(refusal && { path, message: refusal.description }),
            });
          },
        }
      : undefined,
    notice:
      fingerprint && !error ? null : (
        <Box paddingX={4} paddingY={2} gap={2}>
          {fingerprint ? null : (
            <Text variant="caption" tone="muted">
              {unavailableReviewText([path])}
            </Text>
          )}
          {error ? (
            <Text
              variant="caption"
              tone="destructive"
              accessibilityRole="alert"
            >
              {error}
            </Text>
          ) : null}
        </Box>
      ),
  };
}

function reviewedButtonLabel(status: ReviewFile['reviewStatus']) {
  if (status === 'reviewed') return 'Unmark reviewed';
  if (status === 'stale') return 'Review again';
  return 'Mark reviewed';
}
