import type { ReactNode } from 'react';
import {
  visibleFileTreeRows,
  type FileChangeMarks,
  type FileTreeEntry,
} from '@porcelain/client/files/rules';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import type { HistoryEntry } from '../../../components/ui/commit-row';
import { Empty } from '../../../components/ui/empty';
import { ErrorState } from '../../../components/ui/error-state';
import type { FileTreeRow } from '../../../components/ui/file-tree';
import { GroupHeader } from '../../../components/ui/group-header';
import { Spinner } from '../../../components/ui/spinner';
import {
  manyCommits,
  manyExpanded,
  manyNodes,
  messyChanges,
  messyCommits,
  messyExpanded,
  messyNodes,
  pinnedRows,
  typicalCommits,
  typicalNodes,
} from './messy-data';
import {
  FAILURE_MESSAGE,
  OFFLINE_MESSAGE,
  type Scenario,
} from '@porcelain/client/development/rules';

const noop = () => undefined;

function treeRows(
  nodes: readonly FileTreeEntry[],
  expanded: ReadonlySet<string>,
  pinned: readonly FileTreeRow[],
  empty: boolean,
): FileTreeRow[] {
  return [
    ...(pinned.length
      ? [
          {
            key: 'pinned',
            header: <GroupHeader label="Pinned" count={pinned.length} />,
          },
          ...pinned,
        ]
      : []),
    { key: 'all', header: <GroupHeader label="All files" /> },
    ...(empty ? [{ key: 'empty', header: <Empty title="No files" /> }] : []),
    ...visibleFileTreeRows(nodes, expanded).map((row) => ({
      ...row,
      key: `all:${row.entry.path}`,
    })),
  ];
}

export function fileTreeScenario(
  scenario: Scenario,
  expanded: ReadonlySet<string>,
): {
  loaded: boolean;
  nodes: readonly FileTreeEntry[];
  rows?: readonly FileTreeRow[];
  expanded: ReadonlySet<string>;
  header?: ReactNode;
  changes?: FileChangeMarks;
} {
  switch (scenario) {
    case 'typical':
      return {
        loaded: true,
        nodes: typicalNodes,
        expanded,
        rows: treeRows(typicalNodes, expanded, [], false),
      };
    case 'messy':
      return {
        loaded: true,
        nodes: messyNodes,
        expanded: messyExpanded,
        changes: messyChanges,
        rows: treeRows(messyNodes, messyExpanded, pinnedRows, false),
      };
    case 'many':
      return {
        loaded: true,
        nodes: manyNodes,
        expanded: manyExpanded,
        rows: treeRows(manyNodes, manyExpanded, [], false),
      };
    case 'pending':
      return {
        loaded: false,
        nodes: [],
        expanded: new Set(),
        rows: [
          ...treeRows([], new Set(), [], false),
          { key: 'loading', header: <Spinner /> },
        ],
      };
    case 'empty':
      return {
        loaded: true,
        nodes: [],
        expanded: new Set(),
        rows: treeRows([], new Set(), [], true),
      };
    case 'failed':
      return {
        loaded: false,
        nodes: [],
        expanded: new Set(),
        header: (
          <ErrorState
            message={FAILURE_MESSAGE}
            retry={{ label: 'Read folders again', onPress: noop }}
          />
        ),
        rows: treeRows([], new Set(), [], false),
      };
    case 'offline':
      return {
        loaded: true,
        nodes: typicalNodes,
        expanded: new Set(['src']),
        header: (
          <ErrorState
            message={OFFLINE_MESSAGE}
            retry={{ label: 'Read folders again', onPress: noop }}
          />
        ),
        rows: treeRows(typicalNodes, new Set(['src']), [], false),
      };
    default:
      return scenario satisfies never;
  }
}

export function historyScenario(scenario: Scenario): {
  entries: readonly HistoryEntry[];
  loading?: boolean;
  hasMore?: boolean;
  unavailable?: boolean;
  uncommitted?: string;
  footer?: ReactNode;
  header?: ReactNode;
} {
  switch (scenario) {
    case 'typical':
      return { entries: typicalCommits, uncommitted: '3 files' };
    case 'messy':
      return { entries: messyCommits, uncommitted: '1,204 files' };
    case 'many':
      return {
        entries: manyCommits,
        hasMore: true,
        footer: (
          <Box padding={4}>
            <Button label="Load older commits" variant="tonal" onPress={noop} />
          </Box>
        ),
      };
    case 'pending':
      return { entries: [], loading: true };
    case 'empty':
      return { entries: [] };
    case 'failed':
      return {
        entries: [],
        unavailable: true,
        footer: (
          <Box padding={4}>
            <ErrorState
              message={FAILURE_MESSAGE}
              retry={{ label: 'Retry', onPress: noop }}
            />
          </Box>
        ),
      };
    case 'offline':
      return {
        entries: typicalCommits,
        hasMore: true,
        footer: (
          <Box padding={4}>
            <ErrorState
              message={OFFLINE_MESSAGE}
              retry={{ label: 'Retry', onPress: noop }}
            />
          </Box>
        ),
      };
    default:
      return scenario satisfies never;
  }
}
