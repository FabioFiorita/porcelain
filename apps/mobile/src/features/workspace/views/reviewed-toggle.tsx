import { useState } from 'react';
import { useAtomSet } from '@effect/atom-react';
import { Exit, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { reviewedCommands } from '@porcelain/client/changes';
import { ButtonSurface } from '../../../components/ui/button-surface';
import { Icon } from '../../../components/ui/icon';
import { notify as notifyCommand } from '../../../shared/application/notify';
import { useWriteAllowed, useWritesBlocked } from '../../access';
import type { Workspace } from '../../projects/index';
import { useReviewMarks } from '../queries/review';
import {
  reviewFileAt,
  reviewRange,
  type ReviewSnapshot,
} from '../rules/comparison';
import { reviewedButtonLabel } from './review-actions';

export function ReviewedToggle({
  workspace,
  snapshot,
  path,
}: {
  workspace: Workspace;
  snapshot: ReviewSnapshot;
  path: string;
}) {
  const marks = Option.getOrUndefined(
    AsyncResult.value(useReviewMarks(workspace, snapshot).result),
  );
  const commands = reviewedCommands({
    connection: workspace.connection,
    scope: workspace.scope,
    range: reviewRange(snapshot),
  });
  const set = useAtomSet(commands.set, { mode: 'promiseExit' });
  const remove = useAtomSet(commands.remove, { mode: 'promiseExit' });
  const notify = useAtomSet(notifyCommand);
  const blocked = useWritesBlocked(workspace.connection.environmentId);
  const allowed = useWriteAllowed(workspace.connection.environmentId);
  const [sending, setSending] = useState(false);
  const file = marks ? reviewFileAt(snapshot, marks, path) : undefined;
  if (!file?.fingerprint) return null;
  const { fingerprint, reviewStatus } = file;
  const reviewed = reviewStatus === 'reviewed';
  const toggle = async () => {
    if (sending || !allowed()) return;
    setSending(true);
    const exit = await (reviewed ? remove(path) : set({ path, fingerprint }));
    setSending(false);
    if (Exit.isFailure(exit))
      notify({ kind: 'notice', title: 'The review mark could not be saved' });
  };
  return (
    <ButtonSurface
      variant="plain"
      size="icon"
      accessibilityLabel={`${reviewedButtonLabel(reviewStatus)}, ${path}`}
      disabled={blocked}
      onPress={() => void toggle()}
    >
      <Icon
        name={reviewed ? 'reviewed' : 'unreviewed'}
        tone={reviewed ? 'brand' : 'muted'}
        size="glyph"
      />
    </ButtonSurface>
  );
}
