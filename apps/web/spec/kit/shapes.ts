import { Schema } from 'effect';
import {
  readServiceUpdateResponseSchema,
  type ReadServiceUpdateResponse,
} from '@porcelain/contracts/access';

import type { WalkthroughSettings } from '@porcelain/contracts/projects';
import type { EditFileRequest } from '@porcelain/contracts/files';
import type { AddOverviewRequest } from '@porcelain/contracts/walkthroughs';
import type {
  AgentAction,
  ProjectHomeStep,
  RepoFixture,
  RepoStep,
} from './protocol.ts';

type Step = (step: RepoStep) => Promise<string>;

export function sampleRepository(step: Step, fixture: RepoFixture) {
  const { branch: initialBranch, ...rest } = fixture;
  return {
    ...rest,
    initialBranch,
    walkthroughSettings: (projectId: string, settings: WalkthroughSettings) =>
      step({ kind: 'walkthrough-settings-fixture', projectId, settings }),
    serviceUpdate: (state: ReadServiceUpdateResponse | 'error' | null) =>
      step({
        kind: 'service-update-fixture',
        state:
          state === null || state === 'error'
            ? state
            : Schema.encodeSync(readServiceUpdateResponseSchema)(state),
      }),
    write: (path: string, text: string) => step({ kind: 'write', path, text }),
    remove: (path: string) => step({ kind: 'remove', path }),
    rename: (from: string, to: string) => step({ kind: 'rename', from, to }),
    symlink: (target: string, path: string) =>
      step({ kind: 'symlink', target, path }),
    read: (path: string) => step({ kind: 'read', path }),
    stage: (path: string) => step({ kind: 'stage', path }),
    commit: (message: string) => step({ kind: 'commit', message }),
    branch: (name: string, from = 'HEAD') =>
      step({ kind: 'branch', name, from }),
    tag: (name: string) => step({ kind: 'tag', name }),
    switch: (name: string) => step({ kind: 'switch', name }),
    orphan: (name: string) => step({ kind: 'orphan', name }),
    merge: (name: string) => step({ kind: 'merge', name }),
    worktree: (name: string) => step({ kind: 'worktree', name }),
    detachWorktree: (name: string) => step({ kind: 'detach-worktree', name }),
    commitAfterMain: (name: string, message: string) =>
      step({ kind: 'worktree-commit', name, message }),
    fifo: (path: string) => step({ kind: 'fifo', path }),
    remote: (name: string, url: string) => step({ kind: 'remote', name, url }),
  };
}

export type SampleRepository = ReturnType<typeof sampleRepository>;

export function agentOn(step: Step) {
  const act = async (action: AgentAction) => {
    await step({ kind: 'agent', action });
  };
  return {
    editFile: (edit: EditFileRequest) => act({ kind: 'edit-file', edit }),
    addOverview: (overview: AddOverviewRequest) =>
      act({ kind: 'add-overview', overview }),
  };
}

export type Agent = ReturnType<typeof agentOn>;

export function projectHomeOn(
  step: (step: ProjectHomeStep) => Promise<string>,
) {
  return {
    repository: (name: string) => step({ kind: 'repository', name }),
    folder: (name: string) => step({ kind: 'folder', name }),
  };
}

export type ProjectHome = ReturnType<typeof projectHomeOn>;
