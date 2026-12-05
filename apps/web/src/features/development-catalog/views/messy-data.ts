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

export const longFileName =
  'billing-reconciliation-scheduler.integration-with-legacy-ledger-adapter.test.tsx';

export const deepPath = `packages/server/src/features/payments/adapters/stripe/webhooks/handlers/${longFileName}`;

export const longBranch =
  'feature/PORC-1182-reconcile-pending-ledger-entries-before-closing-billing-period';

export const failureMessage =
  'Request failed: 502 Bad Gateway from http://192.168.1.24:4738/api/environments/this-computer/worktrees/7f3c0a9e2b/history?after=4be1c2a — upstream closed the connection before sending a response.';

export const offlineMessage = 'The computer is offline.';

export type Row = {
  title: string;
  description: string;
  badge: string;
};

const typicalRows: readonly Row[] = [
  {
    title: 'MacBook Pro',
    description: 'Last seen now · macOS',
    badge: 'Local network',
  },
  {
    title: 'iPhone',
    description: 'Last seen 2 hours ago · iOS',
    badge: 'Remote',
  },
];

const messyRows: readonly Row[] = [
  {
    title:
      'Maximilian Alexander Featherstonehaugh-Montgomery’s iPhone 15 Pro Max (work)',
    description: `Last opened ${deepPath} on ${longBranch}`,
    badge: longBranch,
  },
  {
    title: '設定ファイル-日本語のドキュメント 🚀 launch checklist (final) v2',
    description: 'Last seen 3 weeks ago · Linux',
    badge: 'Local network',
  },
];

const manyRows: readonly Row[] = Array.from({ length: 60 }, (_, index) => ({
  title: `schema-${String(index).padStart(3, '0')}.ts`,
  description: 'src/generated',
  badge: 'Modified',
}));

export function rows(scenario: Scenario): readonly Row[] {
  if (scenario === 'messy') return messyRows;
  if (scenario === 'many') return manyRows;
  if (scenario === 'empty' || scenario === 'pending' || scenario === 'failed')
    return [];
  return typicalRows;
}
