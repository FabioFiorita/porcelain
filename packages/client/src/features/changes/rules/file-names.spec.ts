import { expect, it } from 'vite-plus/test';
import { earlierName, sameNameFolders } from './file-names.ts';

it('names the shortest folder that tells files with the same name apart', () => {
  expect([
    ...sameNameFolders([
      'packages/web/src/index.ts',
      'packages/server/src/index.ts',
      'index.ts',
      'src/app.ts',
      'lib/src/app.ts',
      'src/app.ts',
      'README.md',
    ]),
  ]).toEqual([
    ['packages/web/src/index.ts', 'web/src'],
    ['packages/server/src/index.ts', 'server/src'],
    ['src/app.ts', 'src'],
    ['lib/src/app.ts', 'lib/src'],
  ]);
});

it('says only the part of the earlier path that changed', () => {
  expect(earlierName('src/old.ts', 'src/new.ts')).toBe('was old.ts');
  expect(earlierName('src/app.ts', 'lib/app.ts')).toBe('was in src');
  expect(earlierName('app.ts', 'lib/app.ts')).toBe('was in the project folder');
  expect(earlierName('src/old.ts', 'lib/new.ts')).toBe('was src/old.ts');
});
