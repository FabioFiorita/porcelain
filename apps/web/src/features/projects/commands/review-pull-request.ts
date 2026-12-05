import { useNavigate } from '@tanstack/react-router';
import { openPullRequestWorktree } from '@porcelain/client/projects';
import type { Connection } from '@/shared/workspace/connection';
import { useCommand } from '@/shared/lib/use-command';
import { worktreeLocation } from './worktree-location';

export function useReviewPullRequest(input: {
  connection: Connection;
  remote: string | null;
  projectId: string;
  onLeave: () => void;
}) {
  const [result, run] = useCommand(
    openPullRequestWorktree({
      connection: input.connection,
      projectId: input.projectId,
    }),
  );
  const navigate = useNavigate();
  const go = (worktreeId: string) => {
    input.onLeave();
    void navigate(
      worktreeLocation({
        remote: input.remote,
        projectId: input.projectId,
        worktreeId,
      }),
    );
  };
  return {
    result,
    pending: result.waiting,
    submit: (pull: Parameters<typeof run>[0]) => {
      void run(pull).then(
        (opened) => go(opened.worktreeId),
        () => undefined,
      );
    },
  };
}
