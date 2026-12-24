import { describe, expect, it } from 'vite-plus/test';
import { networkInput, primaryTooltip } from './network.ts';
import { networkActionText } from './push-target.ts';
import {
  gitActionBlocker,
  primaryGitAction,
  primaryText,
  type GitActionStatus,
} from './status.ts';

const fromMain = {
  name: 'topic',
  upstream: 'origin/main',
  ahead: 1,
  behind: 0,
  remoteName: 'origin',
  sourceRef: 'refs/heads/main',
  upstreamOid: 'a'.repeat(40),
  stashes: [],
  discarded: [],
};
const topic = {
  remoteName: 'origin',
  destinationRef: 'refs/heads/topic',
  ahead: undefined,
};
const statusOf = (branch: GitActionStatus['branch']): GitActionStatus => ({
  statusToken: 'token',
  changes: [],
  branch,
});
const shown = (branch: GitActionStatus['branch']) => {
  const status = statusOf(branch);
  const primary = primaryGitAction(status);
  return {
    button: primaryText(primary, status),
    tooltip: primaryTooltip(primary, status),
  };
};

describe('a branch that follows a branch of another name', () => {
  it('pushes to its own name and pulls from the one it follows, and says so', () => {
    const branch = { ...fromMain, pushTarget: topic };
    expect(networkInput('push', branch, 'merge')).toEqual({
      action: 'push',
      remoteName: 'origin',
      destinationRef: 'refs/heads/topic',
      allowCreate: true,
    });
    expect(shown(branch)).toEqual({
      button: 'Push 1 to origin/topic',
      tooltip: 'Push 1 commit to origin/topic',
    });
    expect(networkActionText('pull', branch)).toBe('Pull from origin/main');
    expect(networkActionText('fetch', branch)).toBe('Fetch from origin/main');
  });

  it('keeps its own name with a server that does not send where it pushes', () => {
    expect(networkInput('push', fromMain, 'merge')).toMatchObject({
      destinationRef: 'refs/heads/topic',
      allowCreate: true,
    });
    expect(shown(fromMain).button).toBe('Push 1 to origin/topic');
  });

  it('names no place before the details arrive', () => {
    const { name, upstream, ahead, behind } = fromMain;
    expect(shown({ name, upstream, ahead, behind })).toEqual({
      button: 'Push 1',
      tooltip: 'Push 1 commit to the configured remote',
    });
  });

  it('pushes to the followed branch only when Git was asked to, and names it', () => {
    const branch = {
      ...fromMain,
      pushTarget: { ...topic, destinationRef: 'refs/heads/main' },
    };
    expect(networkInput('push', branch, 'merge')).toMatchObject({
      destinationRef: 'refs/heads/main',
      allowCreate: false,
    });
    expect(shown(branch).button).toBe('Push 1 to origin/main');
  });

  it('can push while it is behind the branch it follows', () => {
    const branch = { ...fromMain, behind: 3, pushTarget: topic };
    expect(gitActionBlocker('push', statusOf(branch))).toBeNull();
    expect(shown(branch).button).toBe('Push 1 to origin/topic');
  });

  it('has nothing to push once its own copy has every commit', () => {
    const branch = { ...fromMain, pushTarget: { ...topic, ahead: 0 } };
    expect(gitActionBlocker('push', statusOf(branch))).toBe(
      'No local commits to push.',
    );
    expect(primaryGitAction(statusOf(branch)).kind).toBe('hint');
  });
});

it('names no place when a branch pushes and pulls its own copy', () => {
  const branch = {
    ...fromMain,
    upstream: 'origin/topic',
    sourceRef: 'refs/heads/topic',
    pushTarget: topic,
  };
  expect(shown(branch).button).toBe('Push 1');
  expect(networkInput('push', branch, 'merge')).toMatchObject({
    allowCreate: false,
  });
});

it('never shows the address of a remote that has no name', () => {
  const branch = {
    ...fromMain,
    pushTarget: { ...topic, remoteName: 'https://token@example.com/fork.git' },
  };
  expect(shown(branch).button).toBe('Push 1 to topic on another remote');
  expect(gitActionBlocker('push', statusOf(branch))).toBe(
    'This branch pushes to a remote that has an address and no name. Push from a terminal.',
  );
});

it('sends a push for review to a terminal', () => {
  const branch = {
    ...fromMain,
    pushTarget: { ...topic, destinationRef: 'refs/for/main' },
  };
  expect(gitActionBlocker('push', statusOf(branch))).toBe(
    'This branch pushes to refs/for/main, which is not a branch. Push from a terminal and say where.',
  );
});
