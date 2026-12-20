import { Effect, Layer } from 'effect';
import type { GitActionReceipt } from '@porcelain/git-actions/models';
import { GitActionReceiptStore } from '@porcelain/git-actions/ports';

export function inMemoryGitActionReceiptStoreLayer(options: {
  maxReceipts: number;
}) {
  return Layer.effect(
    GitActionReceiptStore,
    Effect.sync(() => {
      const receipts = new Map<string, GitActionReceipt>();
      function forgetOldest() {
        for (const [requestId, receipt] of receipts) {
          if (receipts.size <= options.maxReceipts) return;
          if (receipt.state !== 'running') receipts.delete(requestId);
        }
      }
      return GitActionReceiptStore.of({
        read: ({ requestId }) => Effect.sync(() => receipts.get(requestId)),
        accept: (receipt) =>
          Effect.sync(() => {
            const existing = receipts.get(receipt.requestId);
            if (existing) return { kind: 'existing', receipt: existing };
            receipts.set(receipt.requestId, receipt);
            forgetOldest();
            return { kind: 'inserted' };
          }),
        save: (receipt) =>
          Effect.sync(() => {
            receipts.set(receipt.requestId, receipt);
          }),
      });
    }),
  );
}
