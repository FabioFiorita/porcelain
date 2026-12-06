import { describe, expect, it } from 'vite-plus/test';
import {
  firstAvailableWorktree,
  projectPath,
  selectedWorktreeInProject,
} from './inventory.ts';
import type { Inventory, Project } from './inventory.ts';

const project: Project = {
  id: 'project',
  name: 'Example',
  available: true,
  worktrees: [
    {
      id: 'main',
      path: '/repo',
      main: true,
      branch: 'main',
      available: true,
    },
    {
      id: 'linked-ready',
      path: '/repo-linked-ready',
      main: false,
      branch: undefined,
      available: true,
    },
    {
      id: 'linked',
      path: '/repo-linked',
      main: false,
      branch: undefined,
      available: true,
    },
  ],
};

const inventory: Inventory = {
  environmentId: 'environment',
  environment: { name: 'host', custom: false },
  projects: [project],
};

describe('project inventory decisions', () => {
  it('selects a worktree with its owning project', () => {
    expect(selectedWorktreeInProject(inventory, 'linked')).toEqual({
      projectId: 'project',
      worktree: project.worktrees[2],
    });
    expect(selectedWorktreeInProject(inventory, 'missing')).toBeUndefined();
  });

  it('prefers an available linked worktree and shows the main repository path', () => {
    expect(firstAvailableWorktree(inventory)?.id).toBe('linked-ready');
    expect(projectPath(project)).toBe('/repo');
  });
  it('falls back to an available linked worktree when none needs attention', () => {
    const result = firstAvailableWorktree({
      ...inventory,
      projects: [
        {
          ...project,
          worktrees: project.worktrees.map((tree) => ({
            ...tree,
          })),
        },
      ],
    });
    expect(result?.id).toBe('linked-ready');
  });
});
