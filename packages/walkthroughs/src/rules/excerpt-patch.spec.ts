import { processFile } from '@pierre/diffs/utils/parsePatchFiles';
import { expect, it } from 'vite-plus/test';
import { excerptPatch } from './excerpt-patch.ts';

const lines = (mark: string) =>
  [1, 2, 3, 4, 5].map((line) => `${mark}line ${line}`);
const patch = [
  'diff --git a/added.ts b/added.ts',
  'new file mode 100644',
  'index 0000000..1111111',
  '--- /dev/null',
  '+++ b/added.ts',
  '@@ -0,0 +1,5 @@',
  ...lines('+'),
  'diff --git a/removed.ts b/removed.ts',
  'deleted file mode 100644',
  'index 1111111..0000000',
  '--- a/removed.ts',
  '+++ /dev/null',
  '@@ -1,5 +0,0 @@',
  ...lines('-'),
  '',
].join('\n');

it.each([
  ['added.ts', 'new', '@@ -0,0 +3,2 @@'],
  ['removed.ts', 'old', '@@ -3,2 +0,0 @@'],
] as const)(
  'quotes the middle of %s, which is on one side only, as a diff the page can read',
  (path, side, header) => {
    const captured = excerptPatch(patch, { path, side, start: 3, end: 4 });
    expect(captured).toMatchObject({ start: 3, end: 4 });
    expect(captured?.patch).toContain(header);
    expect(
      processFile(captured?.patch ?? '', { throwOnError: true })?.hunks,
    ).toHaveLength(1);
  },
);
