import { describe, expect, it } from 'vite-plus/test';
import type { WalkthroughStop } from '@porcelain/contracts/walkthroughs';
import { stepMarkdown } from './step-markdown.ts';

const HEAD = 'a'.repeat(40);
const run = {
  branch: 'feature/i18n',
  baseRef: 'refs/heads/main',
  headOid: HEAD,
  includesUncommitted: false,
  pullRequestNumber: 12,
};

const stop: WalkthroughStop = {
  title: 'Domain rules read through `t()`',
  summary: 'Summary rules now call `t()` with ICU arguments.',
  attention: {
    kind: 'contract',
    note: 'Per-request localization would need rework.',
    decision: {
      question: 'Do we accept a global `t()` in shared domain code?',
      options: [
        {
          label: 'Global t()',
          effect: 'Simple call sites.',
          implemented: true,
        },
        {
          label: 'Locale per call',
          effect: 'Every rule takes a language.',
          implemented: false,
        },
      ],
    },
  },
  pictures: [],
  excerpts: [
    {
      path: 'src/visit.ts',
      side: 'new',
      start: 10,
      end: 24,
      caption: 'The engine calls t().',
      notes: [
        { line: 12, title: 'One instance', body: 'Every rule shares it.' },
      ],
      patch: 'not copied',
    },
    {
      path: 'src/visit.ts',
      side: 'old',
      start: 7,
      end: 7,
      caption: '',
      notes: [],
      patch: 'not copied',
    },
  ],
  files: [{ note: 'The global instance.', paths: ['src/i18n.ts'] }],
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

## Your call · A contract to check

**Do we accept a global \`t()\` in shared domain code?**

Per-request localization would need rework.

- Global t(): Simple call sites. (in this change)
- Locale per call: Every rule takes a language. Needs a new commit: this change does not do this yet.

Not decided yet.

## Lines this step points to

- \`src/visit.ts\`, lines 10–24: The engine calls t().
  - Line 12, One instance: Every rule shares it.
- \`src/visit.ts\`, old line 7
- \`src/i18n.ts\`: The global instance.
`);
  });

  it('names the chosen option once the call is decided', () => {
    expect(
      stepMarkdown({
        run,
        stop,
        step: 2,
        total: 5,
        decisions: [{ step: 2, option: 'Locale per call' }],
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
        stop: { ...stop, attention: undefined, excerpts: [], files: [] },
        step: 1,
        total: 1,
        decisions: [],
      }),
    ).toBe(`# Walkthrough step 1 of 1: Domain rules read through \`t()\`

On this worktree, compared with \`main\`, head commit \`${HEAD}\`. Line numbers include the uncommitted changes in the worktree; old line numbers refer to the base.

Summary rules now call \`t()\` with ICU arguments.
`);
  });
});
