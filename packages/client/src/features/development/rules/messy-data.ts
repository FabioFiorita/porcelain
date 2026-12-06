export const scenarios = [
  'typical',
  'messy',
  'many',
  'pending',
  'empty',
  'failed',
  'offline',
] as const;

export type Scenario = (typeof scenarios)[number];

export const scenarioLabels: Record<Scenario, string> = {
  typical: 'Typical',
  messy: 'Long names',
  many: 'Many rows',
  pending: 'Slow server',
  empty: 'Empty',
  failed: 'Failed',
  offline: 'Offline',
};

export const LONG_FILE_NAME =
  'billing-reconciliation-scheduler.integration-with-legacy-ledger-adapter.test.tsx';

export const DEEP_PATH = `packages/server/src/features/payments/adapters/stripe/webhooks/handlers/${LONG_FILE_NAME}`;

export const LONG_BRANCH =
  'feature/PORC-1182-reconcile-pending-ledger-entries-before-closing-billing-period';

export const LONG_PERSON = 'Maximilian Alexander Featherstonehaugh-Montgomery';

export const UNICODE_NAME =
  '設定ファイル-日本語のドキュメント 🚀 launch checklist (final) v2';

export const FAILURE_MESSAGE =
  'Request failed: 502 Bad Gateway from http://192.168.1.24:4738/api/environments/this-computer/worktrees/7f3c0a9e2b/history?after=4be1c2a — upstream closed the connection before sending a response.';

export const OFFLINE_MESSAGE = 'The computer is offline.';

const TYPICAL_COMMIT_MESSAGE = 'Keep native navigation';

export const commitMessages: Record<Scenario, string> = {
  typical: TYPICAL_COMMIT_MESSAGE,
  messy: `Merge ${LONG_BRANCH} into main and regenerate ${LONG_FILE_NAME}`,
  many: TYPICAL_COMMIT_MESSAGE,
  pending: TYPICAL_COMMIT_MESSAGE,
  empty: '',
  failed: TYPICAL_COMMIT_MESSAGE,
  offline: TYPICAL_COMMIT_MESSAGE,
};

export const fieldErrors: Record<Scenario, string | undefined> = {
  typical: undefined,
  messy: undefined,
  many: undefined,
  pending: undefined,
  empty: undefined,
  failed: FAILURE_MESSAGE,
  offline: OFFLINE_MESSAGE,
};

export const commitLabel: Record<'typical' | 'messy', string> = {
  typical: 'Commit message',
  messy: 'Commit message for the reconciliation scheduler change',
};

export const question: Record<'typical' | 'messy', string> = {
  typical: 'Why retry?',
  messy: `Why does ${DEEP_PATH} retry three times?`,
};

export const answer: Record<'typical' | 'messy', string> = {
  typical: 'A dropped connection would double-book a payment.',
  messy: `The adapter in ${DEEP_PATH} wraps the webhook call in an idempotent retry so a dropped connection from ${LONG_BRANCH} never double-books a payment.`,
};
