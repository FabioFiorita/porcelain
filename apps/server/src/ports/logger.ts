import type { ProjectUnavailableReason } from '@porcelain/projects/models';
import { Context } from 'effect';

export type FailureReport =
  | {
      kind: 'request';
      requestId: string;
      method: string;
      url: string;
      error: unknown;
    }
  | { kind: 'job'; job: string; error: unknown }
  | {
      kind: 'worktree-listing';
      projectId: string;
      reason: ProjectUnavailableReason;
      error: unknown;
    }
  | { kind: 'git-action'; requestId: string; error: unknown }
  | { kind: 'review-refresh'; worktreeId: string; error: unknown }
  | { kind: 'reviewed-marks'; worktreeId: string; error: unknown }
  | { kind: 'file-preferences'; projectId: string; error: unknown }
  | { kind: 'live-updates'; error: unknown };

export interface Logger {
  failure(input: FailureReport): void;
}

export const Logger = Context.Service<'@porcelain/server/Logger', Logger>(
  '@porcelain/server/Logger',
);
