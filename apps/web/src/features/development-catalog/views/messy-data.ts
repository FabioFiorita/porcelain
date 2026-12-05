import {
  DEEP_PATH,
  LONG_BRANCH,
  LONG_PERSON,
  UNICODE_NAME,
  type Scenario,
} from '@porcelain/client/development/rules';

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
    title: `${LONG_PERSON}’s iPhone 15 Pro Max (work)`,
    description: `Last opened ${DEEP_PATH} on ${LONG_BRANCH}`,
    badge: LONG_BRANCH,
  },
  {
    title: UNICODE_NAME,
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
