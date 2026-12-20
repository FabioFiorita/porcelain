import { Effect, Option } from 'effect';
import type { GitActionReceipt } from '../../src/models/git-action-receipt.ts';
import type { GitActionReceiptStore } from '../../src/ports/git-action-receipt-store.ts';

export class InMemoryGitActionReceiptStore implements GitActionReceiptStore {
  private readonly rows: Map<string, GitActionReceipt>;

  constructor(receipts: readonly GitActionReceipt[] = []) {
    this.rows = new Map(receipts.map((row) => [row.requestId, row]));
  }

  read(input: {
    requestId: string;
  }): Effect.Effect<GitActionReceipt | undefined> {
    return Effect.sync(() => this.rows.get(input.requestId));
  }

  accept(input: GitActionReceipt): ReturnType<GitActionReceiptStore['accept']> {
    return Effect.sync(() =>
      Option.match(Option.fromUndefinedOr(this.rows.get(input.requestId)), {
        onSome: (existing) => ({ kind: 'existing', receipt: existing }),
        onNone: () => {
          this.rows.set(input.requestId, input);
          return { kind: 'inserted' };
        },
      }),
    );
  }

  save(input: GitActionReceipt): Effect.Effect<void> {
    return Effect.sync(() => {
      this.rows.set(input.requestId, input);
    });
  }

  all(): GitActionReceipt[] {
    return [...this.rows.values()];
  }
}
