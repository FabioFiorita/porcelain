import type { Effect } from 'effect';
import { Context } from 'effect';
import {
  type GitActionReceipt,
  type GitActionReceiptKey,
} from '../models/git-action-receipt.ts';

export interface GitActionReceiptStore {
  read(input: GitActionReceiptKey): Effect.Effect<GitActionReceipt | undefined>;
  accept(
    input: GitActionReceipt,
  ): Effect.Effect<
    { kind: 'inserted' } | { kind: 'existing'; receipt: GitActionReceipt }
  >;
  save(input: GitActionReceipt): Effect.Effect<void>;
}

export const GitActionReceiptStore = Context.Service<
  '@porcelain/git-actions/GitActionReceiptStore',
  GitActionReceiptStore
>('@porcelain/git-actions/GitActionReceiptStore');
