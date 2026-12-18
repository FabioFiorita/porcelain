import { expect, it } from 'vite-plus/test';
import {
  branchChangedFile,
  groupChangedFiles,
  supportingSection,
  worktreeChangedFile,
} from './supporting-files.ts';

it.each([
  ['src/search.ts', undefined],
  ['src/contest.ts', undefined],
  ['src/Testimony.java', undefined],
  ['src/latest.ts', undefined],
  ['src/spec.ts', undefined],
  ['src/license.ts', undefined],
  ['migrations/0007_calls.sql', undefined],
  ['.github/workflows/ci.yml', undefined],
  ['requirements.txt', undefined],
  ['package.json', undefined],
  ['src/unknown.xyz', undefined],
  ['src/search.spec.ts', 'Tests'],
  ['src/search.test.tsx', 'Tests'],
  ['src/search.browser.ts', 'Tests'],
  ['src/__tests__/search.ts', 'Tests'],
  ['src/tests/search.ts', 'Tests'],
  ['test/helpers.ts', 'Tests'],
  ['src/fixtures/visit.json', 'Tests'],
  ['docs/specs/guide.md', 'Tests'],
  ['pkg/search_test.go', 'Tests'],
  ['app/search_spec.rb', 'Tests'],
  ['tests_suite/test_search.py', 'Tests'],
  ['src/main/SearchTest.java', 'Tests'],
  ['Sources/SearchTests.swift', 'Tests'],
  ['AGENTS.md', 'Docs'],
  ['LICENSE', 'Docs'],
  ['src/pluralize.LICENSE', 'Docs'],
  ['biome/imports.grit', 'Data and config'],
  ['replay/pool.jsonl', 'Data and config'],
  ['replay/calls/001.json.br', 'Data and config'],
  ['tsconfig.json', 'Data and config'],
  ['yarn.lock', 'Data and config'],
  ['pnpm-lock.yaml', 'Data and config'],
  ['docs/panel.png', 'Assets'],
  ['public/geist.woff2', 'Assets'],
])('places %s in %s', (path, section) => {
  expect(supportingSection({ path, deleted: false })).toBe(section);
});

const changed = (path: string, status = 'modified') => ({ path, status });

it('places code first, then supporting files by section, with deleted files last', () => {
  const files = [
    changed('README.md'),
    changed('src/old.ts', 'deleted'),
    changed('src/old.spec.ts', 'deleted'),
    changed('src/search.spec.ts'),
    changed('src/search.ts'),
    changed('logo.png'),
  ];
  const { code, sections, ordered } = groupChangedFiles(
    files,
    true,
    branchChangedFile,
  );
  expect(code.map((file) => file.path)).toEqual(['src/search.ts']);
  expect(
    sections.map(({ name, files: own }) => [name, ...own.map((f) => f.path)]),
  ).toEqual([
    ['Tests', 'src/search.spec.ts'],
    ['Docs', 'README.md'],
    ['Assets', 'logo.png'],
    ['Deleted', 'src/old.ts', 'src/old.spec.ts'],
  ]);
  expect(ordered).toHaveLength(files.length);
  expect(groupChangedFiles(files, false, branchChangedFile).ordered).toEqual(
    files,
  );
});

it('keeps an ordinary list when no code changed, so docs and tests are not folded away', () => {
  const files = [changed('README.md'), changed('src/search.spec.ts')];
  const { code, sections, sectionOf } = groupChangedFiles(
    files,
    true,
    branchChangedFile,
  );
  expect(code).toEqual(files);
  expect(sections).toEqual([]);
  expect(sectionOf('README.md')).toBeUndefined();
});

it('counts an uncommitted file as deleted only when nothing was written in its place', () => {
  const removed = { scope: 'staged', kind: 'deleted' };
  const section = (comparisons: readonly object[]) =>
    supportingSection(worktreeChangedFile({ path: 'src/a.ts', comparisons }));
  expect(section([removed])).toBe('Deleted');
  expect(section([removed, { scope: 'untracked' }])).toBeUndefined();
});
