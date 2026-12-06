import { afterAll, beforeAll, expect } from 'vite-plus/test';
import { test as it } from '@porcelain/server/kit/server-test';
import { AgentPage } from '../../web-verify/scripts/agent-page.ts';
import {
  boards,
  type BoardRole,
  type BoardMap,
} from '../../web-verify/scripts/board-maps.ts';
import {
  compareRoles,
  measureRoles,
} from '../../web-verify/scripts/board-styles.ts';
import { unavailablePage } from '../../web-verify/scripts/browser.ts';
import {
  firstVisible,
  revealBoardRoles,
} from '../../web-verify/scripts/board-diff.ts';

function mappedRoles(name: string) {
  const map = boards[name];
  if (map === undefined) throw new Error(`The ${name} board map must exist`);
  return map.roles;
}

let board: AgentPage;
let app: AgentPage;
beforeAll(async () => {
  [board, app] = await Promise.all([
    AgentPage.open({ width: 1280, height: 720 }),
    AgentPage.open({ width: 1280, height: 720 }),
  ]);
});
afterAll(async () => {
  await Promise.all([board.close(), app.close()]);
});

const roles: BoardRole[] = [
  { role: 'row title', board: { selector: 'h2' }, app: { selector: 'h2' } },
];
const html = (text: string, extra = '') =>
  `<style>h2 {font:500 13px/17px sans-serif;letter-spacing:0;color:rgb(98,98,107);padding:4px 8px;border-radius:7px;display:flex;gap:6px;height:28px;box-sizing:border-box;${extra}}</style><h2>${text}<svg width="12" height="12"></svg></h2>`;

it('measures the same role with different wording and detects a real style change', async () => {
  await board.setContent(html('Board words'));
  await app.setContent(html('Different fixture title'));
  const expected = await measureRoles(board, roles, 'board');
  const samples = await measureRoles(app, roles, 'app');
  expect(samples[0]?.styles).toStrictEqual({
    fontSize: '13px',
    lineHeight: '17px',
    fontWeight: '500',
    letterSpacing: '0px',
    colour: '#62626b',
    padding: '4px 8px 4px 8px',
    radius: '7px 7px 7px 7px',
    gap: '0px 6px',
    height: '28.000px',
    icon: 'present',
  });
  expect(compareRoles(expected, samples).every((row) => row.match)).toBe(true);
  await app.setContent(html('Different fixture title', 'font-size:15px;'));
  expect(
    compareRoles(expected, await measureRoles(app, roles, 'app')).filter(
      (row) => !row.match,
    ),
  ).toStrictEqual([
    {
      role: 'row title',
      property: 'fontSize',
      board: '13px',
      app: '15px',
      match: false,
    },
  ]);
});

it.each([
  ['', 'selector matched 0 elements (expected one)'],
  ['<h2>one</h2><h2>two</h2>', 'selector matched 2 elements (expected one)'],
  ['<h2 hidden>hidden</h2>', 'element is hidden or has no size'],
  [
    '<div hidden><h2>hidden ancestor</h2></div>',
    'element is hidden or has no size',
  ],
])(
  'fails missing, ambiguous and hidden roles: %s',
  async (content, problem) => {
    await app.setContent(content);
    const samples = await measureRoles(app, roles, 'app');
    expect(samples[0]?.problem).toBe(problem);
    expect(compareRoles(samples, samples)[0]?.match).toBe(false);
  },
);

it.each([
  'Page not found',
  'Computer unavailable',
  'Worktree not found',
  'Revision not found',
  'Could not display the workspace',
  'Could not display',
])('rejects an HTTP-200 %s screen', async (title) => {
  await app.setContent(
    `<section data-slot="state-notice"><h2>${title}</h2></section>`,
  );
  expect(await unavailablePage(app)).toBe(title);
});

it.each([
  ['Page not found', '<p>Page not found</p><a href="/">Back to workspace</a>'],
  [
    'Could not display the workspace',
    '<p>Could not display the workspace.</p><button>Try again</button>',
  ],
])('rejects an HTTP-200 one-line %s notice', async (title, content) => {
  await app.setContent(
    `<section data-slot="state-notice" role="alert">${content}</section>`,
  );
  expect(await unavailablePage(app)).toBe(title);
});

it('ignores unavailable words in ordinary headings, prose, computer names and hidden notices', async () => {
  await app.setContent(
    '<section data-slot="state-notice" hidden><h2>Page not found</h2></section><p>Computer unavailable</p><h1>Page not found</h1><nav><span data-slot="breadcrumb-page">Computer unavailable</span></nav>',
  );
  expect(await unavailablePage(app)).toBeUndefined();
});

it('selects the visible responsive role when the desktop copy is hidden', async () => {
  await app.setContent('<h2 hidden>desktop</h2><h2>phone</h2>');
  const samples = await measureRoles(app, roles, 'app');
  expect(samples[0]?.problem).toBeUndefined();
  expect(samples[0]?.styles.fontWeight).toBe('700');
});

it('rejects a removed computer notice beside the Settings breadcrumb', async () => {
  await app.setContent(
    '<nav><span data-slot="breadcrumb-page">Computer unavailable</span></nav><h1>Computers</h1><div data-unavailable-page="Computer unavailable">This computer is no longer saved on this app.</div>',
  );
  expect(await unavailablePage(app)).toBe('Computer unavailable');
});

it.each([
  ['', 'removed'],
  ['<svg width="12" height="0"></svg>', 'zero height'],
  ['<svg width="0" height="12"></svg>', 'zero width'],
  ['<svg style="opacity:0" width="12" height="12"></svg>', 'transparent'],
  ['<svg style="display:none" width="12" height="12"></svg>', 'hidden'],
])('reports an absent icon when %s (%s)', async (icon) => {
  await board.setContent(html('A control'));
  await app.setContent(
    html('A control').replace('<svg width="12" height="12"></svg>', icon),
  );
  const rows = compareRoles(
    await measureRoles(board, roles, 'board'),
    await measureRoles(app, roles, 'app'),
  );
  expect(rows.filter((row) => !row.match)).toStrictEqual([
    {
      role: 'row title',
      property: 'icon',
      board: 'present',
      app: 'absent',
      match: false,
    },
  ]);
});

it('compares mapped text properties without treating different wrapping as a height defect', async () => {
  const textRoles: BoardRole[] = [
    {
      role: 'title',
      properties: [
        'fontSize',
        'lineHeight',
        'fontWeight',
        'letterSpacing',
        'colour',
      ],
      board: { selector: 'h2' },
      app: { selector: 'h2' },
    },
  ];
  await board.setContent(
    '<h2 style="font:500 13px/17px sans-serif;width:90px">Short title</h2>',
  );
  await app.setContent(
    '<h2 style="font:500 13px/17px sans-serif;width:90px">A much longer fixture title that wraps</h2>',
  );
  const expected = await measureRoles(board, textRoles, 'board');
  expect(
    compareRoles(expected, await measureRoles(app, textRoles, 'app')),
  ).toStrictEqual([
    {
      role: 'title',
      property: 'fontSize',
      board: '13px',
      app: '13px',
      match: true,
    },
    {
      role: 'title',
      property: 'lineHeight',
      board: '17px',
      app: '17px',
      match: true,
    },
    {
      role: 'title',
      property: 'fontWeight',
      board: '500',
      app: '500',
      match: true,
    },
    {
      role: 'title',
      property: 'letterSpacing',
      board: '0px',
      app: '0px',
      match: true,
    },
    {
      role: 'title',
      property: 'colour',
      board: '#000000',
      app: '#000000',
      match: true,
    },
  ]);
  await app.setContent(
    '<h2 style="font:500 15px/17px sans-serif;width:90px">A much longer fixture title that wraps</h2>',
  );
  expect(
    compareRoles(expected, await measureRoles(app, textRoles, 'app')).filter(
      (row) => !row.match,
    ),
  ).toStrictEqual([
    {
      role: 'title',
      property: 'fontSize',
      board: '13px',
      app: '15px',
      match: false,
    },
  ]);
});

it('compares rendered rounded corners rather than oversized CSS radius values', async () => {
  await board.setContent(html('A control', 'width:80px;border-radius:999px;'));
  await app.setContent(
    html('A control', 'width:80px;border-radius:33554400px;'),
  );
  const expected = await measureRoles(board, roles, 'board');
  expect(expected[0]?.styles.radius).toBe('14px 14px 14px 14px');
  expect(
    compareRoles(expected, await measureRoles(app, roles, 'app')).every(
      (row) => row.match,
    ),
  ).toBe(true);
  await app.setContent(
    `${html('A control', 'width:80px;border-radius:33554400px;')}<style>h2 { border-radius:7px; }</style>`,
  );
  expect(
    compareRoles(expected, await measureRoles(app, roles, 'app')).filter(
      (row) => !row.match,
    ),
  ).toStrictEqual([
    {
      role: 'row title',
      property: 'radius',
      board: '14px 14px 14px 14px',
      app: '7px 7px 7px 7px',
      match: false,
    },
  ]);
});

it('does not compare a nowrap flex row gap that cannot separate children', async () => {
  await board.setContent(html('A control'));
  await app.setContent(html('A control', 'row-gap:22px;'));
  expect(
    compareRoles(
      await measureRoles(board, roles, 'board'),
      await measureRoles(app, roles, 'app'),
    ).every((row) => row.match),
  ).toBe(true);
  await app.setContent(
    `${html('A control', 'row-gap:22px;')}<style>h2 { column-gap:12px; }</style>`,
  );
  expect(
    compareRoles(
      await measureRoles(board, roles, 'board'),
      await measureRoles(app, roles, 'app'),
    ).filter((row) => !row.match),
  ).toStrictEqual([
    {
      role: 'row title',
      property: 'gap',
      board: '0px 6px',
      app: '0px 12px',
      match: false,
    },
  ]);
});

it('limits explicitly desktop-only roles without suppressing a hidden applicable role', async () => {
  const desktop: BoardRole[] = [
    {
      role: 'desktop label',
      board: { selector: 'h2' },
      app: { selector: 'h2' },
      minWidth: 768,
    },
  ];
  await app.setContent(
    '<h2 hidden>Desktop label replaced by a phone icon</h2>',
  );
  expect(await measureRoles(app, desktop, 'app', 414)).toStrictEqual([]);
  expect((await measureRoles(app, desktop, 'app', 1440))[0]?.problem).toBe(
    'element is hidden or has no size',
  );
});

it('reveals a phone panel and its tab without toggling an already visible target closed', async () => {
  const map: Pick<BoardMap, 'reveal'> = {
    reveal: [
      { target: '#panel', trigger: '#open' },
      { target: '#history', trigger: '#tab' },
    ],
  };
  await app.setContent(
    '<button id="open" onclick="panel.hidden=!panel.hidden">Review</button><aside id="panel" hidden><button id="tab" onclick="historyContent.hidden=false">History</button><h2 id="historyContent" hidden><span id="history">History heading</span></h2></aside>',
  );
  await revealBoardRoles(app, map);
  expect(await app.evaluate(firstVisible, '#history')).toBe(true);
  await revealBoardRoles(app, map);
  expect(await app.evaluate(firstVisible, '#panel')).toBe(true);
});

it('the commit title map measures the heading itself', async () => {
  await app.setContent(
    '<section aria-label="Review content"><h1>Commit subject</h1></section>',
  );
  const roles = mappedRoles('commit').filter(
    (role) => role.role === 'commit title',
  );
  const samples = await measureRoles(app, roles, 'app');
  expect(samples[0]?.problem).toBeUndefined();
  expect(samples[0]?.styles.fontWeight).toBe('700');
});

it('the History map compares the selected commit after the uncommitted row', async () => {
  await board.setContent(
    '<ol aria-label="Commits"><li style="height:32px"><a><span>Uncommitted changes</span></a></li><li style="height:44px"><a aria-current="true"><span style="font:600 13px/18px sans-serif">Selected commit</span></a></li></ol>',
  );
  await app.setContent(
    '<ol aria-label="Commits"><li style="height:36px"><button aria-pressed="false"><span data-slot="tooltip-trigger" style="font:500 11px/16px sans-serif">Newer commit</span></button></li><li style="height:44px"><button aria-pressed="true"><span data-slot="tooltip-trigger" style="font:500 13px/18px sans-serif">Selected commit</span></button></li></ol>',
  );
  const roles = mappedRoles('history').filter(
    (role) => role.role !== 'history heading',
  );
  const rows = compareRoles(
    await measureRoles(board, roles, 'board'),
    await measureRoles(app, roles, 'app'),
  );
  expect(rows.find((row) => row.property === 'height')).toMatchObject({
    board: '44.000px',
    app: '44.000px',
    match: true,
  });
  expect(rows.find((row) => row.property === 'fontSize')).toMatchObject({
    board: '13px',
    app: '13px',
    match: true,
  });
  expect(rows.every((row) => row.match)).toBe(true);
});

it('the graph map compares row height only in the column layout', async () => {
  await board.setContent(
    '<ol aria-label="Commit graph"><li style="height:30px">Commit</li></ol>',
  );
  await app.setContent(
    '<ol aria-label="Commit graph"><li style="height:44px">Commit</li></ol>',
  );
  const roles = mappedRoles('graph').filter((role) => role.role !== 'HEAD ref');
  const narrow = compareRoles(
    await measureRoles(board, roles, 'board', 414),
    await measureRoles(app, roles, 'app', 414),
  );
  const wide = compareRoles(
    await measureRoles(board, roles, 'board', 1440),
    await measureRoles(app, roles, 'app', 1440),
  );
  expect(narrow.every((row) => row.match)).toBe(true);
  expect(wide.find((row) => row.property === 'height')?.match).toBe(false);
});
