import { expect, it } from 'vite-plus/test';
import type {
  WalkthroughJob,
  WalkthroughContent,
} from '@porcelain/walkthroughs/models';
import { Effect } from 'effect';
import {
  answerPrompts,
  decodeClaudeWriting,
  writingPrompts,
} from './writing-prompts.ts';

const job: WalkthroughJob = {
  run: {
    id: 'run',
    projectId: 'project',
    worktreeId: 'worktree',
    baseOid: 'a'.repeat(40),
    headOid: 'b'.repeat(40),
    baseRef: 'refs/heads/main',
    contentTreeOid: 'c'.repeat(40),
    includesUncommitted: true,
    writer: { provider: 'claude', model: 'fixture', effort: 'high' },
    createdAt: '2026-11-10T00:00:00Z',
    state: { status: 'queued' },
  },
  worktreePath: '/fixture',
  patch: '',
  files: [],
};
const content: WalkthroughContent = {
  version: 1 as const,
  outcome: 'nothing',
  title: 'A small change',
  summary: 'Changed.',
  growth: [],
  stops: [],
  onlyInTranscript: [],
  stillUnclear: [],
};
const promptFor = (kind: 'writing' | 'answer', input: WalkthroughJob) =>
  kind === 'writing'
    ? writingPrompts(
        input,
        { title: '', body: '', checks: undefined, assets: [] },
        [],
        '',
      ).first
    : answerPrompts({ ...input, content, text: 'Why?', stopTitle: undefined })
        .fresh;

it.each(['writing', 'answer'] as const)(
  'bounds inline UTF-8 patch bytes and names omitted files for %s',
  (kind) => {
    const patch = Array.from(
      { length: 12 },
      (_, index) =>
        `diff --git a/file-${index} b/file-${index}\n@@ -0,0 +1 @@\n+${'é'.repeat(16000)}\n`,
    ).join('');
    const prompt = promptFor(kind, {
      ...job,
      patch,
      omittedFiles: ['generated.txt'],
    });
    const inline =
      prompt.split('<captured_diff>\n')[1]?.split('</captured_diff>')[0] ?? '';
    expect(inline).toContain('diff --git a/file-0');
    expect(Buffer.byteLength(inline)).toBeLessThanOrEqual(128 * 1024);
    expect(inline).not.toContain('diff --git a/file-11');
    expect(prompt).toContain('generated.txt');
    expect(prompt).toContain('file-11');
    expect(prompt).toContain('read with the allowed commands if needed');
  },
);

it.each(['writing', 'answer'] as const)(
  'reads committed changes through the immutable range without inlining for %s',
  (kind) => {
    const prompt = promptFor(kind, {
      ...job,
      run: { ...job.run, includesUncommitted: false },
      patch: 'never inline this clean patch',
    });
    expect(prompt).toContain(
      `git diff --no-ext-diff --no-textconv ${'a'.repeat(40)}..${'b'.repeat(40)}`,
    );
    expect(prompt).not.toContain('never inline this clean patch');
    expect(prompt).not.toContain('<captured_diff>');
  },
);

it('keeps a guide whose writer sent null for the fields it left out', () => {
  const writing = Effect.runSync(
    decodeClaudeWriting({
      outcome: 'worth_knowing',
      title: 'Keep the draft',
      summary: 'A draft survives a reload.',
      care: null,
      headsUp: null,
      pictures: null,
      map: {
        cards: [
          {
            id: 'why',
            kind: 'cause',
            title: 'Lost',
            text: 'Lost.',
            step: null,
          },
        ],
        links: [],
      },
      stillUnclear: [],
      stops: [
        {
          paths: [],
          title: 'Kept',
          explanation: 'It is kept.',
          choice: null,
          watch: null,
          untested: null,
          blocks: [
            {
              kind: 'scenario',
              title: 'A reload',
              before: [],
              after: [
                { who: 'Page', does: 'Reloads.', state: null, anchor: null },
                { who: 'Page', does: 'Shows the draft.', result: 'good' },
              ],
            },
          ],
        },
      ],
    }),
  );
  expect(writing.map?.cards[0]?.step).toBeUndefined();
  expect(writing.stops[0]?.blocks).toHaveLength(1);
});
