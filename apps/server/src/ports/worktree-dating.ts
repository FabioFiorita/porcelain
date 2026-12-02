import { Context } from 'effect';
import type { ProjectNotFoundError } from '@porcelain/projects/errors';
import type { JobRunner } from './job-runner.ts';
export const WorktreeDating = Context.Service<
  '@porcelain/server/WorktreeDating',
  JobRunner<ProjectNotFoundError>
>('@porcelain/server/WorktreeDating');
