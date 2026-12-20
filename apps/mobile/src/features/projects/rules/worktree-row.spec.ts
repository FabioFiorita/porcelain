import { expect, it } from 'vite-plus/test';
import type { NavigatorEntry } from '@porcelain/client/projects/rules';
import { worktreeRow } from './worktree-row';

const entry: NavigatorEntry = {
  key: 'computer/project/worktree',
  kind: 'worktree',
  environmentId: 'computer',
  environmentName: 'Private workstation',
  projectId: 'project',
  projectName: 'Porcelain',
  worktreeId: 'worktree',
  path: '/code/porcelain',
  name: 'feat/pinned-files',
  branch: 'feat/pinned-files',
  main: false,
  detached: false,
  available: true,
  pullRequest: { state: 'none' },
  changes: { state: 'available', count: 0 },
};

it('keeps full branch names without clean-state filler', () => {
  const branch = 'a-long-branch-name-'.repeat(12);
  expect(worktreeRow({ ...entry, branch })).toMatchObject({
    title: branch,
    changes: '',
  });
});

it('says nothing while changes are read and marks a failed read apart from a clean checkout', () => {
  const pending = worktreeRow({
    ...entry,
    changes: { state: 'loading' },
    pullRequest: { state: 'loading' },
  });
  expect(pending.changes).toBe('');
  expect(pending.accessibilityLabel).not.toMatch(/Reading|…/);
  expect(
    worktreeRow({
      ...entry,
      changes: { state: 'unavailable' },
      pullRequest: { state: 'unavailable' },
    }),
  ).toMatchObject({
    changes: '—',
  });
});

it('leads with the walkthrough or pull request title and keeps the branch as small text', () => {
  expect(
    worktreeRow({
      ...entry,
      displayTitle: 'Teach the sample to explain itself',
    }),
  ).toMatchObject({
    title: 'Teach the sample to explain itself',
    branch: 'feat/pinned-files',
  });
  expect(worktreeRow(entry)).toMatchObject({
    title: 'feat/pinned-files',
    branch: '',
  });
});

it('announces each detached checkout by its path and preserves main-checkout identity', () => {
  const detached = {
    ...entry,
    detached: true,
    name: 'qa',
    branch: 'Detached HEAD',
  };
  expect(
    worktreeRow({ ...detached, path: '/code/one/qa' }).accessibilityLabel,
  ).toBe('qa, Detached HEAD, /code/one/qa, Porcelain, Private workstation');
  expect(
    worktreeRow({ ...detached, path: '/code/two/qa' }).accessibilityLabel,
  ).toBe('qa, Detached HEAD, /code/two/qa, Porcelain, Private workstation');
  expect(worktreeRow({ ...entry, main: true }).accessibilityLabel).toBe(
    'feat/pinned-files, Main worktree, Porcelain, Private workstation',
  );
});

it('announces saved rows distinctly from unavailable live rows', () => {
  const unavailable = { ...entry, available: false };
  expect(worktreeRow(unavailable, true).accessibilityLabel).toBe(
    'feat/pinned-files, Porcelain, Private workstation, Saved',
  );
  expect(worktreeRow(unavailable).accessibilityLabel).toBe(
    'feat/pinned-files, Porcelain, Private workstation',
  );
});
