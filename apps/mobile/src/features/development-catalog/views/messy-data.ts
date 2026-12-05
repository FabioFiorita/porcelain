import type { FileTreeEntry } from '@porcelain/client/files/rules';
import type { FileTreeRow } from '../../../components/ui/file-tree';
import type { HistoryEntry } from '../../../components/ui/commit-row';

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

export const typicalNodes: readonly FileTreeEntry[] = [
  { path: 'src/', kind: 'directory' },
  { path: 'src/button.tsx', kind: 'file' },
  { path: 'src/input.tsx', kind: 'file', ignored: true },
  { path: 'README.md', kind: 'file' },
];

export const messyNodes: readonly FileTreeEntry[] = [
  { path: 'packages/', kind: 'directory' },
  { path: 'packages/server/', kind: 'directory' },
  { path: `packages/server/${longFileName}`, kind: 'file' },
  {
    path: 'packages/server/設定ファイル-日本語のドキュメント.md',
    kind: 'file',
  },
  { path: 'packages/server/🚀 launch checklist (final) v2.md', kind: 'file' },
  {
    path: 'packages/server/node_modules-linked-from-a-very-long-workspace-name',
    kind: 'symlink',
    target: '../../node_modules',
  },
  { path: 'packages/server/vendor-design-system-monorepo', kind: 'submodule' },
  { path: 'packages/server/socket.sock', kind: 'other' },
  {
    path: 'packages/server/generated-openapi-client-with-an-unreasonably-long-name.ts',
    kind: 'file',
    ignored: true,
  },
  { path: 'README.md', kind: 'file' },
];

export const messyExpanded = new Set(['packages', 'packages/server']);

export const messyChanges = {
  files: new Map([
    [`packages/server/${longFileName}`, 'modified'],
    ['packages/server/🚀 launch checklist (final) v2.md', 'added'],
    ['README.md', 'deleted'],
  ] as const),
  folders: new Set(['packages', 'packages/server']),
};

export const pinnedRows: readonly FileTreeRow[] = [
  {
    key: 'pinned-missing',
    entry: { path: 'docs/archived/2023-q4-incident-review.md', kind: 'file' },
    depth: 0,
    pinned: true,
    availability: 'missing',
  },
  {
    key: 'pinned-unavailable',
    entry: { path: deepPath, kind: 'file' },
    depth: 0,
    pinned: true,
    availability: 'unavailable',
  },
];

export const manyNodes: readonly FileTreeEntry[] = [
  { path: 'src/', kind: 'directory' },
  { path: 'src/generated/', kind: 'directory' },
  ...Array.from({ length: 500 }, (_, index) => ({
    path: `src/generated/schema-${String(index).padStart(3, '0')}.ts`,
    kind: 'file' as const,
  })),
];

export const manyExpanded = new Set(['src', 'src/generated']);

export const typicalCommits: readonly HistoryEntry[] = [
  {
    id: 'one',
    subject: 'Add mobile primitives',
    author: 'Developer',
    time: '2 minutes ago',
    shortHash: 'a050966',
    refs: [{ kind: 'local-branch', name: 'main' }],
  },
  {
    id: 'two',
    subject: 'Keep native navigation',
    author: 'Developer',
    time: '1 hour ago',
    shortHash: '9be243a',
  },
];

export const messyCommits: readonly HistoryEntry[] = [
  {
    id: 'messy-one',
    subject:
      'Merge pull request #1182 from acme/feature/PORC-1182-reconcile-pending-ledger-entries-before-closing-billing-period',
    author: 'Maximilian Alexander Featherstonehaugh-Montgomery',
    time: '3 weeks ago',
    shortHash: '4be1c2a',
    refs: [
      { kind: 'head', name: 'HEAD' },
      { kind: 'local-branch', name: longBranch },
      { kind: 'remote-branch', name: `origin/${longBranch}` },
      { kind: 'tag', name: 'v0.90.1-rc.12+build.20261205' },
    ],
    graph: { merge: true, continues: true },
  },
  {
    id: 'messy-two',
    subject:
      'fix(payments): 修正支付回调中的重复记账问题 and keep idempotency keys stable across retries 🧾',
    author: 'José Ñúñez',
    time: 'yesterday',
    shortHash: 'e91f0d3',
    change: `Renamed from ${deepPath}`,
  },
  {
    id: 'messy-three',
    subject: 'WIP',
    author: 'bot',
    time: '1 year ago',
    shortHash: '0000000',
  },
];

export const manyCommits: readonly HistoryEntry[] = Array.from(
  { length: 300 },
  (_, index) => ({
    id: `many-${index}`,
    subject: `Regenerate schema snapshot ${index + 1}`,
    author: 'CI',
    time: `${index + 1} hours ago`,
    shortHash: (0x1a2b3c0 + index).toString(16).slice(0, 7),
  }),
);
