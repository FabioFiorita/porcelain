import { expect, it } from 'vite-plus/test';
import { diffLines } from './diff-lines.ts';
import { newFileContent } from './new-file.ts';

it('reads a new file as added lines, without a line after the last one', () => {
  const lines = (text: string) =>
    diffLines(newFileContent('notes/to do.md', text).patch);
  expect(lines('first\n\n--- last\n')).toMatchObject({
    lines: [
      { text: '@@ -0,0 +1,3 @@' },
      { text: 'first', kind: 'added', newLine: 1 },
      { text: '', kind: 'added', newLine: 2 },
      { text: '--- last', kind: 'added', newLine: 3 },
    ],
  });
  expect(lines('only')).toMatchObject({
    lines: [
      { text: '@@ -0,0 +1,1 @@' },
      { text: 'only', kind: 'added', newLine: 1 },
      { text: '\\ No newline at end of file' },
    ],
  });
  expect(newFileContent('empty.md', '').kind).toBe('metadata-only');
});
