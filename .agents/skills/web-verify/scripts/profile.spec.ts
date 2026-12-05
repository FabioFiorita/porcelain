import { expect, it } from 'vite-plus/test';
import { Refusal, Usage } from '../../verify-core/cli.ts';
import { journeySteps } from './agent-browser.ts';
import { hotFunctions, shift } from './measure.ts';
import {
  compareProfiles,
  portableRoute,
  profileOptions,
  type ProfileRecord,
} from './profile.ts';

const conditions = {
  route: '/project/worktree',
  journey: 'open-readme.ts',
  journeyHash: 'aaaaaaaaaaaa',
  cpu: 4,
  network: 'none',
  width: 1440,
  height: 900,
  webMode: 'test',
};

function record(
  settled: readonly number[],
  changed: Partial<ProfileRecord['conditions']> = {},
): ProfileRecord {
  return {
    build: { commit: 'abcdef1234567890', dirty: false },
    conditions: { ...conditions, ...changed },
    samples: settled.map((settledMs) => ({
      settledMs,
      journeyMs: settledMs,
      longTasks: 2,
      blockingMs: 100,
      scriptMs: 300,
      layoutMs: 10,
      styleMs: 20,
      layouts: 4,
      styleRecalcs: 30,
      heapMb: 34.7,
      domNodes: 1548,
    })),
  };
}

it('calls a fully separated slowdown worse and an unchanged metric within noise', () => {
  const table = compareProfiles(
    record([1000, 1010, 1020, 1030, 1040]),
    record([1500, 1510, 1520, 1530, 1540]),
  );
  expect(table).toContain(
    '| time until the page and its data requests stop changing (ms) | 1020 (1000–1040) | 1520 (1500–1540) | +49% | worse (p 0.008) |',
  );
  expect(table).toContain(
    '| DOM nodes | 1548 (1548–1548) | 1548 (1548–1548) | +0% | within noise (p 1) |',
  );
});

it('keeps interleaved samples within noise and reports a speed-up as better', () => {
  expect(
    shift([1000, 1300, 1100, 1400, 1200], [1050, 1350, 1150, 1250, 1450]),
  ).toEqual({ direction: 'higher', p: 0.69 });
  expect(shift([900, 910, 920], [500, 510, 520])).toEqual({
    direction: 'lower',
    p: 0.1,
  });
});

it('refuses to compare profiles taken with a different journey or CPU rate', () => {
  expect(() =>
    compareProfiles(
      record([1000, 1000, 1000]),
      record([1000, 1000, 1000], {
        journey: '../../other-worktree/open-readme.ts',
        journeyHash: 'bbbbbbbbbbbb',
        cpu: 1,
      }),
    ),
  ).toThrow(
    new Refusal(
      "The profiles ran under different conditions (journeyHash: aaaaaaaaaaaa vs bbbbbbbbbbbb; cpu: 4 vs 1); rerun one with the other's flags and the same journey file.",
    ),
  );
});

it('ranks functions by self time and leaves idle time out', () => {
  const frame = (functionName: string, url: string, lineNumber: number) => ({
    functionName,
    url,
    lineNumber,
    columnNumber: 0,
  });
  expect(
    hotFunctions({
      nodes: [
        { id: 1, callFrame: frame('(idle)', '', -1) },
        {
          id: 2,
          callFrame: frame(
            'isClipped',
            'http://127.0.0.1:5173/src/shared/views/truncated-text.tsx?t=1',
            78,
          ),
        },
        {
          id: 3,
          callFrame: frame('render', 'http://127.0.0.1:5173/app.tsx', 9),
        },
      ],
      samples: [1, 2, 3, 2],
      timeDeltas: [0, 5000, 2000, 1000],
    }),
  ).toEqual([
    {
      name: 'isClipped',
      where: '/src/shared/views/truncated-text.tsx:79:1',
      selfMs: 2,
    },
    { name: 'render', where: '/app.tsx:10:1', selfMs: 1 },
  ]);
});

it('refuses a single run because one sample cannot separate a change from noise', () => {
  expect(() =>
    profileOptions(['profile', '--route', '/', '--runs', '1']),
  ).toThrow(Usage);
});

it('reads one agent-browser command per journey line and keeps quoted words whole', () => {
  expect(
    journeySteps(
      "find role treeitem click --name README.md\n\n  wait --fn \"document.title === 'Porcelain'\"\nfill @e3 ''\n",
    ),
  ).toEqual([
    ['find', 'role', 'treeitem', 'click', '--name', 'README.md'],
    ['wait', '--fn', "document.title === 'Porcelain'"],
    ['fill', '@e3', ''],
  ]);
  expect(() => journeySteps('wait --text "open')).toThrow(
    'The journey line wait --text "open leaves a quote open.',
  );
});

it('records a route by its fixture names so two worktrees compare the same page', () => {
  expect(
    portableRoute('/2ae8eda6/0a57b44a', {
      projectId: '2ae8eda6',
      worktreeId: '0a57b44a',
      environmentId: 'e1',
    }),
  ).toBe('/$projectId/$worktreeId');
});
