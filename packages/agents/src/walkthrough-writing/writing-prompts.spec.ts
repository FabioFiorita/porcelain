import { expect, it } from 'vite-plus/test';
import type {
  WalkthroughJob,
  WalkthroughContent,
} from '@porcelain/walkthroughs/models';
import { answerPrompts, writingPrompt } from './writing-prompts.ts';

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
  version: 2,
  title: 'A small change',
  summary: 'Changed.',
  facts: [],
  stops: [],
};
const promptFor = (kind: 'writing' | 'answer', input: WalkthroughJob) =>
  kind === 'writing'
    ? writingPrompt(
        input,
        { title: '', body: '', checks: undefined, assets: [] },
        [],
        '',
      )
    : answerPrompts({
        ...input,
        content,
        text: 'Why?',
        stopTitle: undefined,
        earlier: [],
      }).fresh;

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

it('repeats the latest earlier questions that fit, because another agent may have answered them', () => {
  const ask = (earlier: readonly { question: string; answer: string }[]) =>
    answerPrompts({
      ...job,
      content,
      text: 'And the other case?',
      stopTitle: 'Retry',
      earlier,
    });
  const first = { question: 'What about a timeout?', answer: 'It retries.' };
  const { fresh, resume } = ask([first]);
  expect(fresh).toContain(
    '<earlier_comments>\nDEVELOPER: What about a timeout?\nYOU: It retries.\n</earlier_comments>',
  );
  expect(resume).toContain('YOU: It retries.');
  const long = { question: 'Long', answer: 'x'.repeat(19_970) };
  expect(ask([first, long]).fresh).toContain('DEVELOPER: Long');
  expect(ask([first, long]).fresh).not.toContain('What about a timeout?');
  expect(ask([]).fresh).not.toContain('earlier_comments');
});
