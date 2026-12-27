import type {
  BranchDetails,
  BranchDetailsRequest,
  ChangeStatusObservation,
  ReadWorktreeStatusInput,
} from '@porcelain/changes/models';
import type { GitIoFailure } from '@porcelain/git/errors';
import { Effect, Layer } from 'effect';
import { admittedRead } from '@porcelain/effects/worktree';
import {
  readCheckoutStatus,
  readBranchDetails,
  readHeadBranch,
} from '@porcelain/git/inspection';
import { ChangeStatusReader } from '@porcelain/changes/ports';
import { readGitEffect, settleGitFailures } from '../../runtime/git-io.ts';
import { captureGitPlatform } from '@porcelain/git/discovery';
import { fromGitChange } from './git-comparisons.ts';
import type { OpenInspection } from './inspection-checkouts.ts';
import { makeSharedReads } from '../../runtime/shared-reads.ts';

export const gitChangeStatusReaderLayer = (open: OpenInspection) =>
  Layer.effect(
    ChangeStatusReader,
    Effect.gen(function* () {
      const provideGit = yield* captureGitPlatform();
      const statusReads = yield* makeSharedReads<
        ChangeStatusObservation,
        GitIoFailure
      >();
      return {
        readStatus: Effect.fn('GitChangeStatusReader.readStatus')(
          (input: ReadWorktreeStatusInput) =>
            admittedRead(
              input.worktreeId,
              statusReads.run(
                JSON.stringify([input.worktreeId, input.paths ?? []]),
                () =>
                  settleGitFailures(
                    Effect.gen(function* () {
                      const { checkout, limits } = yield* open(
                        input.worktreeId,
                      );
                      const status = yield* readCheckoutStatus(
                        checkout,
                        limits,
                        input.paths,
                      );
                      return {
                        statusToken: status.statusToken,
                        headOid: status.headOid ?? undefined,
                        inProgress: status.inProgress ?? undefined,
                        mergeHeadOid: status.mergeHeadOid ?? undefined,
                        branch: status.branch && {
                          name: status.branch.name ?? undefined,
                          upstream: status.branch.upstream ?? undefined,
                          ahead: status.branch.ahead,
                          behind: status.branch.behind,
                        },
                        changes: status.changes.map(fromGitChange),
                        omittedChanges: status.omittedChanges,
                      };
                    }).pipe(provideGit),
                  ),
              ),
            ),
        ),
        readBranchName: Effect.fn('GitChangeStatusReader.readBranchName')(
          (input: ReadWorktreeStatusInput) =>
            readGitEffect(
              input.worktreeId,
              Effect.gen(function* () {
                const { checkout, limits } = yield* open(input.worktreeId);
                return yield* readHeadBranch(checkout, limits);
              }).pipe(provideGit),
            ),
        ),
        readBranchDetails: Effect.fn('GitChangeStatusReader.readBranchDetails')(
          (input: BranchDetailsRequest) =>
            readGitEffect(
              input.worktreeId,
              Effect.gen(function* () {
                const { checkout, limits } = yield* open(input.worktreeId);
                const details = yield* readBranchDetails(
                  checkout,
                  input.branchName ?? null,
                  input.headOid ?? null,
                  limits,
                );
                return {
                  remoteName: details.remoteName ?? undefined,
                  sourceRef: details.sourceRef ?? undefined,
                  upstreamOid: details.upstreamOid ?? undefined,
                  pushTarget: details.pushTarget
                    ? {
                        ...details.pushTarget,
                        ahead: details.pushTarget.ahead ?? undefined,
                      }
                    : undefined,
                  stashes: details.stashes,
                  discarded: details.discarded,
                  headCommit: details.headCommit ?? undefined,
                } satisfies BranchDetails;
              }).pipe(provideGit),
            ),
        ),
      };
    }),
  );
