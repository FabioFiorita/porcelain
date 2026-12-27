import { expect, it } from 'vite-plus/test';
import { symlinkDestination } from './symlink-destination.ts';

it.each([
  ['CLAUDE.md', 'AGENTS.md', 'AGENTS.md'],
  ['docs/guide.md', '../notes/guide #1 50%.md', 'notes/guide #1 50%.md'],
])('points %s at the project file %s', (link, target, destination) => {
  expect(symlinkDestination(link, target)).toBe(destination);
});

it.each([
  ['CLAUDE.md', '/etc/passwd'],
  ['docs/guide.md', '../../outside.md'],
  ['config', '.git/config'],
  ['docs/up', '..'],
  ['loop.md', 'loop.md'],
])('offers nothing for %s pointing at %s', (link, target) => {
  expect(symlinkDestination(link, target)).toBeUndefined();
});
