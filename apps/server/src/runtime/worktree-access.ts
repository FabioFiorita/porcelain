import { type WorktreeAccessFailure } from '../ports/worktree-access-failure.ts';
import { type ListedWorktree } from '@porcelain/projects/models';
import { Context, Effect, Layer } from 'effect';
import { CheckWorktreeUseCasePort } from '../ports/check-worktree-use-case-port.ts';
import { WorktreeConsistencyProbe } from '../ports/worktree-consistency-probe.ts';
import { type LaneOwners, Lanes } from './lanes.ts';
import { LaneKeys } from './lane-keys.ts';
import {
  withReadLease,
  withWriteLease,
  type WorktreeRead,
  type WorktreeWrite,
} from '@porcelain/effects';

type Look<A, E> = (
  worktree: ListedWorktree,
) => Effect.Effect<A, E, WorktreeRead>;
type Change<A, E> = (
  worktree: ListedWorktree,
) => Effect.Effect<A, E, WorktreeRead | WorktreeWrite>;
type PreparedChange = <Prepared, A, E, F>(
  worktreeId: string,
  prepare: Look<Prepared, E>,
  commit: (prepared: Prepared) => Effect.Effect<A, F>,
  committed: (value: A) => Effect.Effect<void>,
  options?: { requireAvailableProject?: boolean },
) => Effect.Effect<A, E | F | WorktreeAccessFailure>;

export class WorktreeAccess extends Context.Service<
  WorktreeAccess,
  {
    readonly read: <A, E>(
      worktreeId: string,
      operation: Look<A, E>,
    ) => Effect.Effect<A, E | WorktreeAccessFailure>;
    readonly write: <A, E>(
      worktreeId: string,
      operation: Change<A, E>,
    ) => Effect.Effect<A, E | WorktreeAccessFailure>;
    readonly editFiles: <A, E>(
      worktreeId: string,
      operation: Change<A, E>,
      committed: () => Effect.Effect<void>,
    ) => Effect.Effect<A, E | WorktreeAccessFailure>;
    readonly gitAction: <A, E>(
      worktreeId: string,
      options: { rewritesFiles: boolean },
      operation: Change<A, E>,
    ) => Effect.Effect<A, E | WorktreeAccessFailure>;
    readonly checkRemote: <A, E>(
      worktreeId: string,
      operation: Change<A, E>,
    ) => Effect.Effect<A, E | WorktreeAccessFailure>;
    readonly exclusive: <A, E>(
      worktreeId: string,
      operation: Change<A, E>,
    ) => Effect.Effect<A, E | WorktreeAccessFailure>;
    readonly reviews: <A, E>(
      worktreeId: string,
      mode: 'read' | 'write',
      operation: Look<A, E>,
    ) => Effect.Effect<A, E | WorktreeAccessFailure>;
    readonly reviewedMarks: <A, E>(
      worktreeId: string,
      operation: Look<A, E>,
    ) => Effect.Effect<A, E | WorktreeAccessFailure>;
    readonly changeReviewedMarks: PreparedChange;
    readonly transaction: PreparedChange;
  }
>()('@porcelain/server/WorktreeAccess') {
  static readonly layer = Layer.effect(
    WorktreeAccess,
    Effect.gen(function* () {
      const checkWorktree = yield* CheckWorktreeUseCasePort;
      const consistency = yield* WorktreeConsistencyProbe;
      const lanes = yield* Lanes;
      const keys = yield* LaneKeys;

      function look<A, E>(
        worktreeId: string,
        lane: (worktree: ListedWorktree) => string,
        operation: Look<A, E>,
      ): Effect.Effect<A, E | WorktreeAccessFailure> {
        return Effect.gen(function* () {
          const worktree = yield* checkWorktree.execute({
            worktreeId,
            requireAvailableProject: false,
          });
          return yield* lanes.runConsistent(lane(worktree), worktree, () =>
            Effect.flatMap(consistency.execute({ worktree }), () =>
              withReadLease(worktree.id, operation(worktree)),
            ),
          );
        });
      }
      function read<A, E>(worktreeId: string, operation: Look<A, E>) {
        return look(worktreeId, keys.repository, operation);
      }
      function change<A, E>(
        worktreeId: string,
        lane: (worktree: ListedWorktree) => LaneOwners,
        operation: (worktree: ListedWorktree) => Effect.Effect<A, E>,
        options: {
          requireAvailableProject?: boolean;
          deadlineMs?: number;
          settled?: () => Effect.Effect<void>;
        } = {},
      ): Effect.Effect<A, E | WorktreeAccessFailure> {
        return Effect.gen(function* () {
          const worktree = yield* checkWorktree.execute({
            worktreeId,
            requireAvailableProject: options.requireAvailableProject ?? true,
          });
          return yield* lanes.run(
            lane(worktree),
            'write',
            () =>
              Effect.flatMap(consistency.execute({ worktree }), () =>
                operation(worktree),
              ),
            options,
          );
        });
      }
      const everyChange = (worktree: ListedWorktree): LaneOwners => [
        keys.receipts(worktree),
        keys.checkoutFiles(worktree),
      ];
      function write<A, E>(
        worktreeId: string,
        operation: Change<A, E>,
      ): Effect.Effect<A, E | WorktreeAccessFailure> {
        return change(worktreeId, keys.repository, (worktree) =>
          withWriteLease(worktree.id, operation(worktree)),
        );
      }
      function editFiles<A, E>(
        worktreeId: string,
        operation: Change<A, E>,
        committed: () => Effect.Effect<void>,
      ): Effect.Effect<A, E | WorktreeAccessFailure> {
        return Effect.suspend(() => {
          let confirmed = false;
          return change(
            worktreeId,
            keys.checkoutFiles,
            (worktree) =>
              withWriteLease(worktree.id, operation(worktree), () => {
                confirmed = true;
              }),
            { settled: () => (confirmed ? committed() : Effect.void) },
          );
        });
      }
      function gitAction<A, E>(
        worktreeId: string,
        options: { rewritesFiles: boolean },
        operation: Change<A, E>,
      ): Effect.Effect<A, E | WorktreeAccessFailure> {
        return change(
          worktreeId,
          options.rewritesFiles ? everyChange : keys.receipts,
          (worktree) => withWriteLease(worktree.id, operation(worktree)),
          { deadlineMs: Infinity },
        );
      }
      function checkRemote<A, E>(
        worktreeId: string,
        operation: Change<A, E>,
      ): Effect.Effect<A, E | WorktreeAccessFailure> {
        return change(
          worktreeId,
          keys.remoteChecks,
          (worktree) => withWriteLease(worktree.id, operation(worktree)),
          { deadlineMs: Infinity },
        );
      }
      function exclusive<A, E>(
        worktreeId: string,
        operation: Change<A, E>,
      ): Effect.Effect<A, E | WorktreeAccessFailure> {
        return change(worktreeId, everyChange, () =>
          write(worktreeId, operation),
        );
      }
      function reviews<A, E>(
        worktreeId: string,
        mode: 'read' | 'write',
        operation: Look<A, E>,
      ) {
        return mode === 'read'
          ? look(worktreeId, keys.reviews, operation)
          : change(
              worktreeId,
              keys.reviews,
              (worktree) => withReadLease(worktree.id, operation(worktree)),
              { requireAvailableProject: false },
            );
      }
      function reviewedMarks<A, E>(worktreeId: string, operation: Look<A, E>) {
        return look(worktreeId, keys.reviewedMarks, operation);
      }
      const preparedChange =
        (lane: (worktree: ListedWorktree) => string): PreparedChange =>
        (worktreeId, prepare, commit, committed, options = {}) =>
          Effect.gen(function* () {
            const worktree = yield* checkWorktree.execute({
              worktreeId,
              requireAvailableProject: options.requireAvailableProject ?? false,
            });
            return yield* lanes.transaction(
              lane(worktree),
              () =>
                Effect.flatMap(consistency.execute({ worktree }), () =>
                  withReadLease(worktree.id, prepare(worktree)),
                ),
              (prepared) =>
                Effect.flatMap(consistency.execute({ worktree }), () =>
                  commit(prepared),
                ),
              committed,
            );
          });
      return {
        read,
        write,
        editFiles,
        gitAction,
        checkRemote,
        exclusive,
        reviews,
        reviewedMarks,
        changeReviewedMarks: preparedChange(keys.reviewedMarks),
        transaction: preparedChange(keys.reviews),
      };
    }),
  );
}
