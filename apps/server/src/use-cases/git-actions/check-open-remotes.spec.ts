import { expect, it } from '@effect/vitest';
import { Context, Effect, Layer } from 'effect';
import { TestClock } from 'effect/testing';
import type { ReviewGitSettingsSnapshot } from '@porcelain/access/models';
import { ReadReviewGitSettingsService } from '@porcelain/access/services';
import { admittedWrite } from '@porcelain/effects';
import type { RemoteCheck } from '@porcelain/git-actions/models';
import { RemoteChecker } from '@porcelain/git-actions/ports';
import {
  CheckRemoteService,
  RecordRemoteMoveService,
} from '@porcelain/git-actions/services';
import type { ListedWorktree } from '@porcelain/projects/models';
import { CheckWorktreeUseCasePort } from '../../ports/check-worktree-use-case-port.ts';
import { LaneOptions } from '../../ports/lane-options.ts';
import { OpenWorktrees } from '../../ports/open-worktrees.ts';
import { WorktreeConsistencyProbe } from '../../ports/worktree-consistency-probe.ts';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { Lanes } from '../../runtime/lanes.ts';
import { RemoteCheckSchedule } from '../../runtime/remote-check-schedule.ts';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';
import { CheckOpenRemotesUseCase } from './check-open-remotes.ts';

const FIVE_MINUTES = 5 * 60_000;

const worktree = (id: string): ListedWorktree => ({
  id,
  projectId: '24f5e56c-3bf6-4cf2-bf34-2d3b58023d53',
  repositoryId: 'repo',
  path: '/disposable',
  branch: 'refs/heads/main',
  available: true,
  main: true,
  administrativeDirectory: '/disposable/.git',
  commonDirectory: '/disposable/.git',
  metadataIdentity: 'one',
  repositoryIdentity: 'one',
});

const settingsWith = (checkRemote?: boolean): ReviewGitSettingsSnapshot => ({
  revision: 1,
  settings: {
    pullStrategy: 'merge',
    collapseSpecs: true,
    archiveDeleteWorktree: true,
    archiveDeleteLocalBranch: true,
    archiveDeleteRemoteBranch: false,
    checkRemote,
  },
});

const checking = Effect.fn(function* () {
  const consistency = { execute: () => Effect.void };
  const world: {
    open: string[];
    answer: RemoteCheck;
    settings: ReviewGitSettingsSnapshot;
    asked: string[];
    recorded: string[];
  } = {
    open: ['tree'],
    answer: { kind: 'up-to-date' },
    settings: settingsWith(),
    asked: [],
    recorded: [],
  };
  const runtime = yield* Layer.build(
    CheckOpenRemotesUseCase.layer.pipe(
      Layer.provideMerge(RemoteCheckSchedule.layer({ everyMs: FIVE_MINUTES })),
      Layer.provide(CheckRemoteService.layer),
      Layer.provide(RecordRemoteMoveService.layer),
      Layer.provide(WorktreeAccess.layer),
      Layer.provide(LaneKeys.layer),
      Layer.provide(
        Lanes.layer.pipe(
          Layer.provide(
            Layer.succeed(LaneOptions, {
              readCapacity: 2,
              deadlineMs: 1000,
              consistency,
            }),
          ),
        ),
      ),
      Layer.provide(
        Layer.mergeAll(
          Layer.succeed(WorktreeConsistencyProbe, consistency),
          Layer.succeed(CheckWorktreeUseCasePort, {
            execute: ({ worktreeId }) => Effect.succeed(worktree(worktreeId)),
          }),
          Layer.succeed(OpenWorktrees, {
            list: () => Effect.sync(() => world.open),
          }),
          Layer.succeed(ReadReviewGitSettingsService, {
            execute: () => Effect.sync(() => world.settings),
          }),
          Layer.succeed(RemoteChecker, {
            check: ({ worktreeId }) =>
              admittedWrite(worktreeId, () =>
                Effect.sync(() => {
                  world.asked.push(worktreeId);
                  return world.answer;
                }),
              ),
            record: (move) =>
              admittedWrite(move.worktreeId, () =>
                Effect.sync(() => void world.recorded.push(move.to)),
              ),
          }),
        ),
      ),
    ),
  );
  return {
    world,
    schedule: Context.get(runtime, RemoteCheckSchedule),
    run: () => Context.get(runtime, CheckOpenRemotesUseCase).execute(),
  };
});

it.effect(
  'asks the remote of the open worktree at most every five minutes',
  () =>
    Effect.gen(function* () {
      const { world, run } = yield* checking();
      world.answer = {
        kind: 'moved',
        move: {
          worktreeId: 'tree',
          trackingRef: 'refs/remotes/origin/main',
          from: undefined,
          to: 'newer',
        },
      };
      yield* run();
      yield* TestClock.adjust(FIVE_MINUTES - 1);
      yield* run();
      expect(world).toMatchObject({ asked: ['tree'], recorded: ['newer'] });
      yield* TestClock.adjust(1);
      world.open = [];
      yield* run();
      expect(world.asked).toEqual(['tree']);
      world.open = ['tree'];
      yield* run();
      expect(world.asked).toEqual(['tree', 'tree']);
    }),
);

it.effect(
  'stops for the whole repository when the remote needs a person, until they reach it by hand',
  () =>
    Effect.gen(function* () {
      const { world, run, schedule } = yield* checking();
      world.answer = { kind: 'needs-person' };
      yield* run();
      world.open = ['tree', 'other'];
      yield* TestClock.adjust(FIVE_MINUTES);
      yield* run();
      expect(world.asked).toEqual(['tree']);
      yield* schedule.reachedByPerson('repo');
      world.answer = { kind: 'up-to-date' };
      yield* TestClock.adjust(FIVE_MINUTES);
      yield* run();
      expect(world.asked).toHaveLength(3);
    }),
);

it.effect('asks no remote until the setting is on again', () =>
  Effect.gen(function* () {
    const { world, run } = yield* checking();
    world.settings = settingsWith(false);
    yield* run();
    const whileOff = [...world.asked];
    world.settings = settingsWith();
    yield* run();
    expect({ whileOff, once: world.asked }).toEqual({
      whileOff: [],
      once: ['tree'],
    });
  }),
);
