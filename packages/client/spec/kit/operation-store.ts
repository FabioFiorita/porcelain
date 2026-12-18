import { afterEach } from 'vite-plus/test';
import { ManagedRuntime } from 'effect';
import { operationStoreLayer } from '../../src/features/git-actions/store/operations.ts';
import { OperationStore } from '../../src/features/git-actions/ports/operation-store.ts';
const owned = new Set<ManagedRuntime.ManagedRuntime<OperationStore, never>>();
afterEach(async () => {
  const runtimes = [...owned];
  owned.clear();
  await Promise.all(runtimes.map((runtime) => runtime.dispose()));
});

export function operationStoreFixture() {
  const runtime = ManagedRuntime.make(operationStoreLayer);
  owned.add(runtime);
  return { runtime, store: runtime.runSync(OperationStore) };
}
