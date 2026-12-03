import { describe, expect, it } from 'vite-plus/test';
import type { WalkthroughExcerpt, WalkthroughStop } from './blocks.ts';
import { stepMarkdown } from './step-markdown.ts';

const HEAD = 'a'.repeat(40);
const run = {
  branch: 'feature/i18n',
  baseRef: 'refs/heads/main',
  headOid: HEAD,
  includesUncommitted: false,
  pullRequestNumber: 12,
};

const excerpt = (
  path: string,
  side: 'new' | 'old',
  start: number,
  end: number,
  lines: string,
  caption: string,
): WalkthroughExcerpt => ({
  path,
  side,
  start,
  end,
  caption,
  lines,
  position: 1,
  span: { startLine: start, endLine: end },
});

const stop: WalkthroughStop = {
  title: 'Domain rules read through `t()`',
  explanation: 'Summary rules now call `t()` with ICU arguments.',
  callouts: [
    {
      attention: {
        kind: 'contract',
        question: 'Do we accept a global `t()` in shared domain code?',
        note: 'Per-request localization would need rework.',
      },
      comparison: {
        columns: ['Global t()', 'Locale per call'],
        rows: [
          ['Simple call sites', 'Every rule takes a language'],
          ['Server is English | only', 'Server can answer in any language'],
        ],
        implemented: 'Global t()',
      },
    },
  ],
  blocks: [
    {
      kind: 'excerpt',
      excerpt: excerpt(
        'src/visit.ts',
        'new',
        10,
        24,
        'New lines 10–24',
        'The engine calls t().',
      ),
    },
    {
      kind: 'excerpt',
      excerpt: excerpt(
        'src/visit.ts',
        'old',
        7,
        7,
        'Old line 7',
        'The template filled by hand.',
      ),
    },
    {
      kind: 'files',
      files: [{ path: 'src/i18n.ts', note: 'The global instance.' }],
    },
    {
      kind: 'diagram',
      diagram: {
        title: undefined,
        layout: 'flow',
        edges: [],
        nodes: [
          {
            id: 'server',
            label: 'Server startup',
            anchor: {
              kind: 'lines',
              excerpt: excerpt(
                'src/server.ts',
                'new',
                3,
                5,
                'New lines 3–5',
                'Awaits the instance.',
              ),
            },
          },
          {
            id: 'web',
            label: 'Web routes',
            note: 'Remount on switch.',
            anchor: { kind: 'file', path: 'src/routes.tsx' },
          },
          { id: 'user', label: 'User', anchor: undefined },
        ],
      },
    },
    {
      kind: 'images',
      first: 0,
      screenshots: [],
    },
  ],
};

describe('stepMarkdown', () => {
  it('copies the step, its call with the choices, and the lines it cites without any code', () => {
    expect(
      stepMarkdown({
        run,
        stop,
        step: 2,
        total: 5,
        decisions: [],
      }),
    ).toBe(`# Walkthrough step 2 of 5: Domain rules read through \`t()\`

On \`feature/i18n\` (pull request #12), compared with \`main\`, head commit \`${HEAD}\`. Line numbers refer to the file at that commit; old line numbers refer to the base.

Summary rules now call \`t()\` with ICU arguments.

## Your call · Contract call

**Do we accept a global \`t()\` in shared domain code?**

Per-request localization would need rework.

| Global t() | Locale per call |
| --- | --- |
| Simple call sites | Every rule takes a language |
| Server is English \\| only | Server can answer in any language |

- Global t(): in this change. Keeps the code as it is.
- Locale per call: Needs a new commit: this change does not do this yet.

Not decided yet.

## Lines this step points to

- \`src/visit.ts\`, new lines 10–24: The engine calls t().
- \`src/visit.ts\`, old line 7: The template filled by hand.
- \`src/i18n.ts\`: The global instance.
- \`src/server.ts\`, new lines 3–5: diagram node “Server startup”: Awaits the instance.
- \`src/routes.tsx\`: diagram node “Web routes”: Remount on switch.
`);
  });

  it('names the chosen option once the call is decided', () => {
    expect(
      stepMarkdown({
        run,
        stop,
        step: 2,
        total: 5,
        decisions: [{ step: 2, call: 0, option: 'Locale per call' }],
      }),
    ).toContain('\n\nDecided: Locale per call.\n');
  });

  it('says nothing about the decision while decisions are unread', () => {
    const markdown = stepMarkdown({
      run,
      stop,
      step: 2,
      total: 5,
      decisions: undefined,
    });
    expect(markdown).not.toContain('decided');
    expect(markdown).not.toContain('Decided');
  });

  it('says new line numbers include uncommitted work when the walkthrough read the worktree', () => {
    expect(
      stepMarkdown({
        run: {
          ...run,
          branch: undefined,
          pullRequestNumber: undefined,
          includesUncommitted: true,
        },
        stop: { ...stop, callouts: [], blocks: [] },
        step: 1,
        total: 1,
        decisions: [],
      }),
    ).toBe(`# Walkthrough step 1 of 1: Domain rules read through \`t()\`

On this worktree, compared with \`main\`, head commit \`${HEAD}\`. New line numbers include the uncommitted changes in the worktree; old line numbers refer to the base.

Summary rules now call \`t()\` with ICU arguments.
`);
  });
});
