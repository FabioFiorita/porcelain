import { expect, it } from 'vite-plus/test';
import { openLink } from './open-link.ts';

const projectId = '00000000-0000-4000-8000-000000000001';
const worktreeId = 'a'.repeat(32);

it('reads the three kinds of porcelain://open link', () => {
  expect(openLink('porcelain://open?path=%2Fsrc%2Fwidgets')).toEqual({
    kind: 'path',
    path: '/src/widgets',
  });
  expect(
    openLink(
      `porcelain://open/?prUrl=${encodeURIComponent('https://github.com/example/widgets/pull/42/files')}`,
    ),
  ).toEqual({
    kind: 'pull-request',
    link: 'https://github.com/example/widgets/pull/42/files',
  });
  expect(
    openLink(
      `porcelain://open?project=${projectId}&worktree=${worktreeId}&pr=42`,
    ),
  ).toEqual({
    kind: 'worktree',
    target: { projectId, worktreeId, pullRequest: 42 },
  });
});

it.each([
  'https://open?path=/src',
  'porcelain://app/?path=/src',
  'porcelain://open.evil?path=/src',
  'porcelain://user@open?path=/src',
  'porcelain://open:1?path=/src',
  'porcelain://open/elsewhere?path=/src',
  'porcelain://open?path=/src#review',
  'porcelain://open?path=relative',
  'porcelain://open?path=/src/../etc',
  'porcelain://open?path=/src%00/x',
  'porcelain://open?path=/src\n',
  'porcelain://open?path=/src&path=/other',
  'porcelain://open?path=/src&prUrl=https://github.com/a/b/pull/1',
  'porcelain://open?path=/src&next=https://evil.test',
  'porcelain://open?prUrl=https://evil.test/a/b/pull/1',
  `porcelain://open?project=../..&worktree=${worktreeId}`,
  `porcelain://open?project=${projectId}&worktree=${worktreeId}&pr=0`,
  `porcelain://open?project=${projectId}`,
  'porcelain://open',
  'not a link',
])('refuses %s', (link) => {
  expect(openLink(link)).toBeUndefined();
});
