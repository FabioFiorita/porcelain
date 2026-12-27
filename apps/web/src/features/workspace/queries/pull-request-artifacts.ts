import { useAtomRefresh, useAtomValue } from '@effect/atom-react';
import {
  artifactBody,
  listPullRequestArtifacts,
  pullRequestArtifacts,
  readPullRequestArtifact,
} from '@porcelain/client/projects';
import type { PullRequestArtifact } from '@porcelain/client/projects/rules';
import type { Connection } from '@/shared/workspace/connection';

type Target = { connection: Connection; projectId: string; number: number };

export function usePullRequestArtifacts(target: Target) {
  return {
    ...useAtomValue(pullRequestArtifacts(target)),
    refresh: useAtomRefresh(listPullRequestArtifacts(target)),
  };
}

export function useArtifactBody(target: Target, artifact: PullRequestArtifact) {
  const input = {
    ...target,
    artifact: artifact.number,
    updatedAt: artifact.updatedAt,
  };
  return {
    content: useAtomValue(artifactBody(input)),
    retry: useAtomRefresh(readPullRequestArtifact(input)),
  };
}
