import { Effect, Layer } from 'effect';
import { admittedWrite } from '@porcelain/effects/worktree';
import { checkRemote, recordRemoteMove } from '@porcelain/git/actions';
import { captureGitPlatform } from '@porcelain/git/discovery';
import {
  type EffectCheckoutSession,
  makeGitSession,
} from '@porcelain/git/inspection';
import type { RemoteCheck } from '@porcelain/git-actions/models';
import { RemoteChecker } from '@porcelain/git-actions/ports';
import type { Limits } from '../../config/limits.ts';
import { readGitEffect } from '../../runtime/git-io.ts';
import {
  openCheckoutEffect,
  type ListedWorktrees,
} from '../projects/checkout-session.ts';

export const gitRemoteCheckerLayer = (
  worktrees: ListedWorktrees,
  limits: Limits['git'],
) =>
  Layer.effect(
    RemoteChecker,
    Effect.gen(function* () {
      const provideGit = yield* captureGitPlatform();
      const inCheckout = <A, E, R>(
        worktreeId: string,
        work: (checkout: EffectCheckoutSession) => Effect.Effect<A, E, R>,
      ) =>
        Effect.gen(function* () {
          const session = yield* makeGitSession(limits);
          const { checkout } = yield* openCheckoutEffect(
            worktrees,
            session,
            worktreeId,
          );
          yield* checkout.verify();
          return yield* work(checkout);
        }).pipe(Effect.scoped);
      return {
        check: Effect.fn('RemoteChecker.check')(({ worktreeId }) =>
          admittedWrite(worktreeId, () =>
            readGitEffect(
              worktreeId,
              inCheckout(worktreeId, (checkout) =>
                checkRemote(checkout.path, limits),
              ).pipe(
                Effect.map((found): RemoteCheck =>
                  found.kind === 'moved'
                    ? {
                        kind: 'moved',
                        move: {
                          worktreeId,
                          trackingRef: found.trackingRef,
                          from: found.from ?? undefined,
                          to: found.to,
                        },
                      }
                    : found,
                ),
                Effect.catchTag('GitActionRejectedError', () =>
                  Effect.succeed<RemoteCheck>({ kind: 'no-remote' }),
                ),
                provideGit,
              ),
            ),
          ),
        ),
        record: Effect.fn('RemoteChecker.record')((move) =>
          admittedWrite(move.worktreeId, () =>
            readGitEffect(
              move.worktreeId,
              inCheckout(move.worktreeId, (checkout) =>
                recordRemoteMove(
                  checkout.path,
                  { ...move, from: move.from ?? null },
                  limits,
                ),
              ).pipe(
                Effect.catchTag('GitActionRejectedError', () => Effect.void),
                provideGit,
              ),
            ),
          ),
        ),
      };
    }),
  );
