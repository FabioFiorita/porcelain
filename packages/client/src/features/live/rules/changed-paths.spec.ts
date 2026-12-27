import { expect, it } from 'vite-plus/test';
import { changesRead } from './changed-paths.ts';

it.each([
  { surface: 'text', shown: 'src/a.ts', changed: 'src/a.ts', stale: true },
  { surface: 'text', shown: 'src/a.ts', changed: 'src/b.ts', stale: false },
  { surface: 'text', shown: 'src/a.ts', changed: 'src', stale: true },
  { surface: 'text', shown: 'src2/a.ts', changed: 'src', stale: false },
  { surface: 'text', shown: 'Notes.md', changed: 'notes.md', stale: true },
  { surface: 'text', shown: 'caf\u00e9', changed: 'cafe\u0301', stale: true },
  { surface: 'directory', shown: '', changed: 'src/a.ts', stale: true },
  { surface: 'directory', shown: 'src', changed: 'src/x/a.ts', stale: true },
  { surface: 'directory', shown: 'src/x', changed: 'src', stale: true },
  { surface: 'directory', shown: 'docs', changed: 'src/a.ts', stale: false },
])(
  'a change to $changed makes the $surface of "$shown" stale: $stale',
  ({ surface, shown, changed, stale }) => {
    expect(changesRead({ surface, paths: [shown] }, ['x', changed])).toBe(
      stale,
    );
  },
);
