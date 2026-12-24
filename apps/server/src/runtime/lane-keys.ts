import { Context, Effect, Layer } from 'effect';
import { type Worktree } from '@porcelain/kernel/models';
import { type ListableProject } from '@porcelain/projects/models';

const ACCESS = 'access';
const REMOTE_ACCESS = 'remote-access';
const SERVICE_UPDATE = 'service-update';
const INVENTORY = 'inventory';
const FILESYSTEM = 'filesystem';

export class LaneKeys extends Context.Service<
  LaneKeys,
  {
    readonly walkthroughs: () => string;
    readonly walkthroughWriting: (worktreeId: string) => string;
    readonly walkthroughAnswers: () => string;
    readonly access: () => string;
    readonly remoteAccess: () => string;
    readonly serviceUpdate: () => string;
    readonly inventory: () => string;
    readonly filesystem: () => string;
    readonly project: (project: ListableProject) => string;
    readonly repository: (worktree: Worktree) => string;
    readonly remoteChecks: (worktree: Pick<Worktree, 'repositoryId'>) => string;
    readonly checkoutFiles: (
      worktree: Pick<Worktree, 'repositoryId'>,
    ) => string;
    readonly receipts: (worktree: Pick<Worktree, 'repositoryId'>) => string;
    readonly reviews: (worktree: Pick<Worktree, 'repositoryId'>) => string;
    readonly reviewedMarks: (worktree: Pick<Worktree, 'id'>) => string;
  }
>()('@porcelain/server/LaneKeys') {
  static readonly layer = Layer.effect(
    LaneKeys,
    Effect.sync(() => {
      function walkthroughs(): string {
        return 'walkthroughs';
      }
      function walkthroughWriting(worktreeId: string): string {
        return `walkthrough-writing:${worktreeId}`;
      }
      function walkthroughAnswers(): string {
        return 'walkthrough-answers';
      }
      function access(): string {
        return ACCESS;
      }
      function remoteAccess(): string {
        return REMOTE_ACCESS;
      }
      function serviceUpdate(): string {
        return SERVICE_UPDATE;
      }
      function inventory(): string {
        return INVENTORY;
      }
      function filesystem(): string {
        return FILESYSTEM;
      }
      function project(project: ListableProject): string {
        return project.repositoryIdentity;
      }
      function repository(worktree: Worktree): string {
        return worktree.repositoryId;
      }
      function remoteChecks(worktree: Pick<Worktree, 'repositoryId'>): string {
        return `remote-checks:${worktree.repositoryId}`;
      }
      function checkoutFiles(worktree: Pick<Worktree, 'repositoryId'>): string {
        return `checkout-files:${worktree.repositoryId}`;
      }
      function receipts(worktree: Pick<Worktree, 'repositoryId'>): string {
        return `git-actions:${worktree.repositoryId}`;
      }
      function reviews(worktree: Pick<Worktree, 'repositoryId'>): string {
        return worktree.repositoryId;
      }
      function reviewedMarks(worktree: Pick<Worktree, 'id'>): string {
        return `reviewed-marks:${worktree.id}`;
      }
      return {
        walkthroughs,
        walkthroughWriting,
        walkthroughAnswers,
        access,
        remoteAccess,
        serviceUpdate,
        inventory,
        filesystem,
        project,
        repository,
        remoteChecks,
        checkoutFiles,
        receipts,
        reviews,
        reviewedMarks,
      };
    }),
  );
}
