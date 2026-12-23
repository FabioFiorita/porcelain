import { expect, it } from 'vite-plus/test';
import { askedLines, lineQuestion, stepTurns } from './line-questions.ts';

const excerpt = {
  path: 'src/retry.ts',
  side: 'new' as const,
  start: 10,
  end: 12,
  caption: '',
  notes: [],
  patch: [
    'diff --git a/src/retry.ts b/src/retry.ts',
    '--- a/src/retry.ts',
    '+++ b/src/retry.ts',
    '@@ -10,2 +10,3 @@',
    ' const first = 1;',
    '-const old = 2;',
    '+const next = 2;',
    '+const last = 3;',
    '',
  ].join('\n'),
};
const conversation = (text: string) => ({
  runId: 'run',
  anchor: { kind: 'stop' as const, title: 'Retry' },
  messages: [{ author: 'developer' as const, id: 'q', text, createdAt: '' }],
});

it('returns a question about lines to the excerpt that shows them', () => {
  const ask = (side: 'new' | 'old', line: number) =>
    lineQuestion({
      path: 'src/retry.ts',
      side,
      start: line,
      end: line,
      code: 'const next = 2;\n\nlast',
      text: ' Why two?\n\nAnd not three? ',
    });
  expect(askedLines(ask('new', 11))).toEqual({
    path: 'src/retry.ts',
    side: 'new',
    start: 11,
    end: 11,
    text: 'Why two?\n\nAnd not three?',
  });
  const turns = stepTurns(
    [excerpt],
    [ask('new', 12), ask('old', 11), ask('old', 12), 'Why?'].map(conversation),
  );
  expect(turns.onLines[0]?.map(({ asked }) => asked.side)).toEqual([
    'new',
    'old',
  ]);
  expect(turns.below).toHaveLength(2);
});

it('keeps a question within the message limit whatever the lines hold', () => {
  const text = 'w'.repeat(7900);
  const message = lineQuestion({
    path: 'a.ts',
    side: 'new',
    start: 1,
    end: 40,
    code: 'x'.repeat(9000),
    text,
  });
  expect(message.length).toBeLessThanOrEqual(8000);
  expect(message.endsWith(text)).toBe(true);
});
