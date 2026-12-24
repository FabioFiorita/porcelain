import { expect, it } from 'vite-plus/test';
import {
  fileSearchMatches,
  quickOpenMatches,
  quickOpenPath,
} from './quick-open.ts';

it('ranks exact basenames before prefixes, contained names and directory matches', () => {
  expect(
    quickOpenMatches(
      ['app/x.ts', 'xapp.ts', 'apps.ts', 'deep/App', 'app', 'no-match.ts'],
      ' APP ',
    ),
  ).toEqual(['app', 'deep/App', 'apps.ts', 'xapp.ts', 'app/x.ts']);
});

it('breaks equal ranks by shorter paths then deterministic path order', () => {
  expect(
    quickOpenMatches(
      ['z/foo.ts', 'a/foo.ts', 'foo.ts', 'long/foo.ts'],
      'foo.ts',
    ),
  ).toEqual(['foo.ts', 'a/foo.ts', 'z/foo.ts', 'long/foo.ts']);
});

it('ranks the entire candidate set before limiting it to 50 files', () => {
  const paths = Array.from({ length: 60 }, (_, index) => `target/f${index}.ts`);
  const matches = quickOpenMatches(
    [...paths, 'deep/target', 'target.ts'],
    'target',
  );
  expect(matches).toHaveLength(50);
  expect(matches.slice(0, 4)).toEqual([
    'deep/target',
    'target.ts',
    'target/f0.ts',
    'target/f1.ts',
  ]);
  expect(matches).not.toContain('target/f59.ts');
});

it.each(['folder/.env', ' .env '])(
  'accepts the explicit relative path %s',
  (query) => {
    expect(quickOpenPath(query)).toBe(query.trim());
  },
);

it.each(['', 'readme', '../.env'])(
  'rejects the non-explicit or invalid path %s',
  (query) => {
    expect(quickOpenPath(query)).toBeNull();
  },
);

it.each(['edit file service', 'service EDIT', 'edit-file-service.ts:42:7'])(
  'finds a file from %s',
  (query) => {
    expect(
      fileSearchMatches(
        ['files/src/edit-notes.ts', 'files/src/edit-file-service.ts'],
        query,
      ),
    ).toEqual(['files/src/edit-file-service.ts']);
  },
);

it('opens the explicit path of a pasted location', () => {
  expect(quickOpenPath('src/.env:12')).toBe('src/.env');
});

it('tree search retains every match beyond the Quick Open result limit', () => {
  const paths = Array.from({ length: 60 }, (_, index) => `target/f${index}.ts`);
  const matches = fileSearchMatches([...paths, 'unrelated.ts'], 'TARGET/');
  expect(matches).toHaveLength(60);
  expect(matches).toContain('target/f59.ts');
  expect(matches).not.toContain('unrelated.ts');
});
