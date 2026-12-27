import { type WorktreeRead } from '@porcelain/effects/worktree';
import { type Effect, Context } from 'effect';
import {
  type TextSearchInput,
  type TextSearchRead,
} from '../models/text-search.ts';

export interface TextSearcher {
  search(
    input: TextSearchInput,
  ): Effect.Effect<TextSearchRead, never, WorktreeRead>;
}

export const TextSearcher = Context.Service<
  '@porcelain/files/TextSearcher',
  TextSearcher
>('@porcelain/files/TextSearcher');
