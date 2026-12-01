import { Option, Schema } from 'effect';

export type PullRequest = {
  repository: string;
  headSha: string;
  body: string;
  files: readonly {
    filename: string;
    previous_filename?: string | undefined;
    patch?: string | undefined;
  }[];
};

export type Assessment = {
  protectedPaths: readonly string[];
  declaredDoor: 'two-way' | 'one-way' | undefined;
  markedDecision: boolean;
  approved: boolean;
  owner: boolean;
};

export const labels = {
  decision: 'decision',
  approved: 'approved',
  hold: 'hold',
} as const;

export const ReviewState = Schema.Struct({
  approvedHead: Schema.optional(Schema.String),
});
export type ReviewState = typeof ReviewState.Type;

export type Step = {
  verdict: Verdict;
  status: 'success' | 'failure';
  description: string;
  add: readonly string[];
  remove: readonly string[];
  merge: boolean;
};

type Verdict = 'ready' | 'needs-owner';

function isProtectedPath(path: string, patch: string | undefined): boolean {
  if (path === 'package.json')
    return patch === undefined || /^[+-]  "version":/m.test(patch);
  if (
    path.startsWith('.github/workflows/') &&
    (patch === undefined ||
      /^[+-].*(?:\bpermissions\s*:|\bsecrets\b|:\s*(?:read|write|none)(?:\s|$)|pull_request_target|workflow_run)/m.test(
        patch,
      ))
  )
    return true;
  return (
    path.startsWith('packages/storage/drizzle/') ||
    path.startsWith('.agents/skills/release/') ||
    path.startsWith('.github/workflows/release') ||
    path === '.github/workflows/agent-review.yml' ||
    path === '.github/CODEOWNERS' ||
    path === 'ci/github.ts' ||
    path === 'ci/review.ts' ||
    path === 'ci/review-verdict.ts'
  );
}

function declaredDoor(body: string): Assessment['declaredDoor'] {
  const door = /^Door:\s*(two-way|one-way)\b/im.exec(body)?.[1]?.toLowerCase();
  return door === 'two-way' || door === 'one-way' ? door : undefined;
}

export function approvalHolds(
  current: ReadonlySet<string>,
  head: string,
  approvedHead: string | undefined,
): boolean {
  return current.has(labels.approved) && approvedHead === head;
}

export function assess(
  pullRequest: PullRequest,
  current: ReadonlySet<string>,
  access: { approved: boolean; owner: boolean },
): Assessment {
  return {
    protectedPaths: pullRequest.files.flatMap((file) =>
      [file.filename, file.previous_filename].filter(
        (path): path is string =>
          path !== undefined && isProtectedPath(path, file.patch),
      ),
    ),
    declaredDoor: declaredDoor(pullRequest.body),
    markedDecision: current.has(labels.decision),
    approved: access.approved,
    owner: access.owner,
  };
}

function verdict(assessment: Assessment): Verdict {
  const ownerDecides =
    assessment.protectedPaths.length > 0 ||
    assessment.declaredDoor === 'one-way' ||
    assessment.markedDecision ||
    !assessment.owner;
  return ownerDecides && !assessment.approved ? 'needs-owner' : 'ready';
}

export function nextStep(
  assessment: Assessment,
  current: ReadonlySet<string>,
): Step {
  const result = verdict(assessment);
  const held = current.has(labels.hold);
  const descriptions: Record<Verdict, string> = {
    ready: held
      ? 'Ready, but the hold label keeps it from merging'
      : 'Ready: merging once CI is green',
    'needs-owner': 'Needs the owner: add the approved label to merge',
  };
  return {
    verdict: result,
    status: result === 'ready' ? 'success' : 'failure',
    description: descriptions[result],
    add:
      result === 'needs-owner' && !current.has(labels.decision)
        ? [labels.decision]
        : [],
    remove:
      current.has(labels.approved) && !assessment.approved
        ? [labels.approved]
        : [],
    merge: result === 'ready' && !held,
  };
}

const stateLine = /^<!-- porcelain-agent-state ([A-Za-z0-9+/=]+) -->$/m;

export function savedState(
  comment: string | undefined,
): ReviewState | undefined {
  const encoded =
    comment === undefined ? undefined : stateLine.exec(comment)?.[1];
  if (encoded === undefined) return undefined;
  return Option.getOrUndefined(
    Schema.decodeUnknownOption(Schema.fromJsonString(ReviewState))(
      Buffer.from(encoded, 'base64').toString('utf8'),
    ),
  );
}

function stateComment(state: ReviewState | undefined): string[] {
  return state
    ? [
        `<!-- porcelain-agent-state ${Buffer.from(JSON.stringify(state)).toString('base64')} -->`,
      ]
    : [];
}

export function withState(
  comment: string | undefined,
  state: ReviewState,
): string {
  const line = stateComment(state).join('');
  if (comment === undefined)
    return [
      reviewCommentMarker,
      line,
      '### Waiting for CI',
      state.approvedHead
        ? 'The owner’s approval is saved for this commit; the verdict comes when CI passes.'
        : 'The verdict comes when CI passes.',
    ].join('\n\n');
  return stateLine.test(comment)
    ? comment.replace(stateLine, line)
    : comment.replace(reviewCommentMarker, `${reviewCommentMarker}\n\n${line}`);
}

export const reviewCommentMarker = '<!-- porcelain-agent-review -->';

const headlines: Record<Verdict, string> = {
  ready: 'Ready to merge',
  'needs-owner': 'Needs the owner’s decision',
};

function ownerReasons(assessment: Assessment): string[] {
  return [
    ...(assessment.protectedPaths.length > 0
      ? [
          `Changes protected paths: ${assessment.protectedPaths.map((path) => `\`${path}\``).join(', ')}`,
        ]
      : []),
    ...(assessment.declaredDoor === 'one-way'
      ? ['The description declares a one-way door']
      : []),
    ...(assessment.markedDecision ? ['It carries the `decision` label'] : []),
    ...(assessment.owner ? [] : ['This is an outside contribution']),
  ];
}

export function reviewComment(
  pullRequest: PullRequest,
  assessment: Assessment,
  state: ReviewState | undefined,
): string {
  const reasons = ownerReasons(assessment);
  return [
    reviewCommentMarker,
    ...stateComment(state),
    `### ${headlines[verdict(assessment)]}`,
    `Judged commit \`${pullRequest.headSha.slice(0, 12)}\`.`,
    ...(reasons.length > 0
      ? [
          assessment.approved
            ? '#### The owner approved it despite'
            : '#### Why the owner decides',
          reasons.map((reason) => `- ${reason}`).join('\n'),
        ]
      : []),
  ].join('\n\n');
}
