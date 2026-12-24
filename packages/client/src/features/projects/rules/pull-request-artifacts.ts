import type {
  ListPullArtifactsResponse,
  PullRequestArtifact,
  ReadPullArtifactResponse,
} from '@porcelain/contracts/projects';

export type { PullRequestArtifact } from '@porcelain/contracts/projects';

export type PullRequestArtifacts = {
  readonly items: readonly PullRequestArtifact[];
  readonly failed: boolean;
  readonly reading: boolean;
};

export function pullRequestArtifactsView(input: {
  readonly read: ListPullArtifactsResponse | undefined;
  readonly failed: boolean;
  readonly waiting: boolean;
  readonly previous: readonly PullRequestArtifact[] | undefined;
}): PullRequestArtifacts {
  const read = input.read;
  return {
    items: read?.kind === 'available' ? read.artifacts : (input.previous ?? []),
    failed: input.failed || read?.kind === 'unavailable',
    reading: input.waiting,
  };
}

const kindLabels: Record<PullRequestArtifact['kind'], string | undefined> = {
  markdown: 'Markdown',
  html: 'HTML',
  other: undefined,
};

export function artifactDetail(
  artifact: PullRequestArtifact,
  age: string | undefined,
) {
  return [
    kindLabels[artifact.kind],
    artifact.author && `by ${artifact.author}`,
    age,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function olderArtifactNote(
  artifact: PullRequestArtifact,
  headSha: string,
) {
  return artifact.headSha === undefined || artifact.headSha === headSha
    ? undefined
    : `Made for an older commit, ${artifact.headSha.slice(0, 7)}`;
}

export function artifactUrl(pullUrl: string, artifact: number) {
  return `${pullUrl}/artifacts/${artifact}`;
}

const unavailableText: Partial<
  Record<
    Extract<ReadPullArtifactResponse, { kind: 'unavailable' }>['reason'],
    string
  >
> = {
  'artifact-missing': 'This artifact is no longer on GitHub.',
  'artifact-too-large': 'This artifact is larger than 8 MB.',
  'rate-limited': 'GitHub rate limit reached.',
  offline: 'GitHub can’t be reached.',
};

export function artifactUnavailable(
  reason: Extract<ReadPullArtifactResponse, { kind: 'unavailable' }>['reason'],
) {
  return unavailableText[reason] ?? 'GitHub did not return the artifact.';
}

export function limitedHtmlNote(html: string) {
  return /<script\b/i.test(html) || /\ssrc\s*=\s*["']?https?:/i.test(html)
    ? 'Scripts and outside images do not load here. Open it on GitHub to see everything.'
    : undefined;
}
