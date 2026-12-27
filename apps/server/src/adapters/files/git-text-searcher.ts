import { captureGitPlatform } from '@porcelain/git/discovery';
import { searchText } from '@porcelain/git/inspection';
import type { TextSearchInput } from '@porcelain/files/models';
import { TextSearcher } from '@porcelain/files/ports';
import { Effect, Layer } from 'effect';
import type { Limits } from '../../config/limits.ts';
import { readGitEffect } from '../../runtime/git-io.ts';
import {
  listedWorktreeEffect,
  type ListedWorktrees,
} from '../projects/checkout-session.ts';

export const gitTextSearcherLayer = (
  worktrees: ListedWorktrees,
  limits: Limits['git'],
) =>
  Layer.effect(
    TextSearcher,
    Effect.gen(function* () {
      const provideGit = yield* captureGitPlatform();
      return {
        search: Effect.fn('GitTextSearcher.search')((input: TextSearchInput) =>
          readGitEffect(
            input.worktreeId,
            Effect.gen(function* () {
              const checkout = yield* listedWorktreeEffect(
                worktrees,
                input.worktreeId,
              );
              return yield* searchText(checkout.path, input.text, limits);
            }).pipe(provideGit),
          ).pipe(Effect.orDie),
        ),
      };
    }),
  );
