import { expect, it } from 'vite-plus/test';
import { codeFirst, supportingSection } from './supporting-files.ts';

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
  expect(supportingSection(path)).toBe(section);
});

it('places code first, then supporting files by section', () => {
  const files = [
    { path: 'README.md' },
    { path: 'src/search.spec.ts' },
    { path: 'src/search.ts' },
    { path: 'logo.png' },
    { path: 'src/view.ts' },
  ];
  const pathOf = (file: { path: string }) => file.path;
  expect(codeFirst(files, true, pathOf).map(pathOf)).toEqual([
    'src/search.ts',
    'src/view.ts',
    'src/search.spec.ts',
    'README.md',
    'logo.png',
  ]);
  expect(codeFirst(files, false, pathOf)).toEqual(files);
});
