import { ChangeStatusReader } from '@porcelain/changes/ports';
import { ReadEnvironmentService } from '@porcelain/access/services';
import {
  CheckDiffSelectionService,
  ConfirmDiffObservationService,
  ReadChangeDiffsService,
  ReadChangeFingerprintsService,
} from '@porcelain/changes/services';
import {
  RepositoryUnavailableError,
  WorktreeChangedError,
} from '@porcelain/kernel/errors';
import type { TrackedComparison } from '@porcelain/kernel/models';
import type { ListedWorktree } from '@porcelain/projects/models';
import { Effect, Layer } from 'effect';
import { expect, it } from 'vite-plus/test';
import { CheckWorktreeUseCasePort } from '../../ports/check-worktree-use-case-port.ts';
import { LaneOptions } from '../../ports/lane-options.ts';
import { WorktreeConsistencyProbe } from '../../ports/worktree-consistency-probe.ts';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { Lanes } from '../../runtime/lanes.ts';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';
import { ReadChangeDiffsUseCase } from './read-change-diffs.ts';

const worktree: ListedWorktree = {
  id: 'worktree',
  projectId: 'project',
  repositoryId: 'repository',
  path: '/disposable',
  branch: 'refs/heads/main',
  available: true,
  main: true,
  administrativeDirectory: '/disposable/.git',
  commonDirectory: '/disposable/.git',
  metadataIdentity: 'directory',
  repositoryIdentity: 'repository',
};

const comparison: TrackedComparison = {
  scope: 'unstaged',
  kind: 'modified',
  oldPath: 'long.txt',
  newPath: 'long.txt',
  oldMode: '100644',
  newMode: '100644',
  oldOid: 'a'.repeat(40),
  newOid: undefined,
  supported: true,
};

function readWhileGitFails(rewrite: boolean) {
  let content = 'seen';
  const consistency = { execute: () => Effect.void };
  const access = WorktreeAccess.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Lanes.layer.pipe(
          Layer.provide(
            Layer.succeed(LaneOptions, {
              readCapacity: 2,
              deadlineMs: 10000,
              consistency,
            }),
          ),
        ),
        LaneKeys.layer,
        Layer.succeed(CheckWorktreeUseCasePort, {
          execute: () => Effect.succeed(worktree),
        }),
        Layer.succeed(WorktreeConsistencyProbe, consistency),
      ),
    ),
  );
  const services = Layer.mergeAll(
    access,
    CheckDiffSelectionService.layer,
    ConfirmDiffObservationService.layer,
    Layer.succeed(ChangeStatusReader, {
      readStatus: () =>
        Effect.succeed({
          statusToken: 'status',
          headOid: undefined,
          inProgress: undefined,
          mergeHeadOid: undefined,
          branch: undefined,
          changes: [comparison],
          omittedChanges: 0,
        }),
      readBranchName: () => Effect.die('not read'),
      readBranchDetails: () => Effect.die('not read'),
    }),
    Layer.succeed(ReadChangeFingerprintsService, {
      execute: () =>
        Effect.sync(() => ({
          changes: [
            {
              path: 'long.txt',
              fingerprint: content,
              comparisons: [comparison],
            },
          ],
          stamp: content,
        })),
    }),
    Layer.succeed(ReadChangeDiffsService, {
      execute: () =>
        Effect.suspend(() => {
          if (rewrite) content = 'rewritten';
          return Effect.fail(new RepositoryUnavailableError());
        }),
    }),
    Layer.succeed(ReadEnvironmentService, {
      execute: () => Effect.succeed({ environmentId: 'environment' }),
    }),
  );
  return Effect.gen(function* () {
    const useCase = yield* ReadChangeDiffsUseCase;
    return yield* useCase.execute({
      worktreeId: worktree.id,
      expectedStatusToken: 'status',
      expectedFiles: [{ path: 'long.txt', fingerprint: 'seen' }],
      selections: [
        { scope: 'unstaged', oldPath: 'long.txt', newPath: 'long.txt' },
      ],
    });
  }).pipe(
    Effect.flip,
    Effect.provide(ReadChangeDiffsUseCase.layer.pipe(Layer.provide(services))),
    Effect.runPromise,
  );
}

it.each([
  {
    worktree: 'rewritten while Git reads it',
    rewrite: true,
    answer: new WorktreeChangedError(),
  },
  {
    worktree: 'unchanged',
    rewrite: false,
    answer: new RepositoryUnavailableError(),
  },
])(
  'a diff read that Git fails on a worktree $worktree answers $answer._tag',
  async ({ rewrite, answer }) => {
    expect(await readWhileGitFails(rewrite)).toStrictEqual(answer);
  },
);
