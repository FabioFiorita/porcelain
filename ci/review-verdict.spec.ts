import { describe, expect, it } from 'vite-plus/test';
import {
  approvalHolds,
  assess,
  nextStep,
  reviewComment,
  savedState,
  withState,
  type PullRequest,
} from './review-verdict.ts';

const headSha = '0123456789abcdef0123456789abcdef01234567';

function pullRequest(
  paths: readonly string[],
  body = 'Door: two-way',
): PullRequest {
  return {
    repository: 'owner/repo',
    headSha,
    body,
    files: paths.map((filename) => ({ filename })),
  };
}

const product = ['apps/web/src/features/walkthroughs/view.tsx'];
function step(
  files: PullRequest['files'],
  options: {
    body?: string;
    labels?: string[];
    owner?: boolean;
    approved?: boolean;
  } = {},
) {
  const labels = new Set(options.labels);
  return nextStep(
    assess({ ...pullRequest(product, options.body), files }, labels, {
      approved: options.approved ?? false,
      owner: options.owner ?? true,
    }),
    labels,
  );
}

it('lands the optional API addition, dependency update and ordinary CI command on green checks', () => {
  expect(
    step([
      { filename: 'packages/contracts/src/walkthroughs/api.ts' },
      { filename: 'pnpm-lock.yaml' },
      { filename: 'package.json', patch: '+    "vite": "8.4.0"' },
      { filename: '.github/workflows/ci.yml', patch: '+      - run: vp test' },
    ]),
  ).toMatchObject({ verdict: 'ready', merge: true, add: [] });
});
it.each([
  { filename: 'packages/storage/drizzle/001-drop.sql' },
  { filename: '.github/workflows/ci.yml', patch: '+  contents: write' },
  {
    filename: '.github/workflows/ci.yml',
    patch: '+        env: ${{ secrets.API_KEY }}',
  },
  { filename: '.github/workflows/ci.yml' },
  { filename: 'new.yml', previous_filename: '.github/workflows/release.yml' },
  { filename: 'package.json', patch: '+  "version": "2.0.0"' },
  { filename: 'ci/review-verdict.ts' },
])('asks for approval on a sensitive change %j', (file) => {
  expect(step([file])).toMatchObject({
    verdict: 'needs-owner',
    merge: false,
    add: ['decision'],
  });
});
it.each([
  { owner: false },
  { body: 'Door: one-way' },
  { labels: ['decision'] },
])('asks the owner for an outside or consequential change %j', (options) => {
  expect(step([], options).merge).toBe(false);
  expect(
    step([], {
      ...options,
      approved: true,
      labels: [...(options.labels ?? []), 'approved'],
    }).merge,
  ).toBe(true);
});
it('keeps a hold and an approval of an older head from merging', () => {
  expect(step([], { labels: ['hold'] })).toMatchObject({
    merge: false,
    status: 'success',
  });
  expect(step([], { labels: ['approved', 'decision'] })).toMatchObject({
    merge: false,
    remove: ['approved'],
  });
});

describe('approvalHolds', () => {
  it('counts the approved label only for the commit it was given on', () => {
    const labels = new Set(['approved']);
    expect([
      approvalHolds(labels, headSha, headSha),
      approvalHolds(labels, headSha, 'an-earlier-commit'),
      approvalHolds(new Set<string>(), headSha, headSha),
    ]).toEqual([true, false, false]);
  });
});

describe('withState', () => {
  it('keeps an approval given while CI was still running', () => {
    const pull = pullRequest(product);
    const earlier = reviewComment(
      pull,
      assess(pull, new Set(), { approved: false, owner: true }),
      {},
    );
    const updated = withState(earlier, { approvedHead: headSha });
    const initial = withState(undefined, { approvedHead: headSha });
    expect([savedState(updated), savedState(initial)]).toEqual([
      { approvedHead: headSha },
      { approvedHead: headSha },
    ]);
    expect(updated).toContain('### Ready to merge');
    expect(initial).toContain('### Waiting for CI');
  });

  it('reads the approval from a comment saved by the earlier hosted loop', () => {
    const earlier = `<!-- porcelain-agent-review -->\n\n<!-- porcelain-agent-state ${Buffer.from(
      JSON.stringify({
        releaseBase: 'base',
        releaseRound: 2,
        reviewed: { sha: headSha, review: { summary: 'Done.', findings: [] } },
        decision: { sha: headSha, needsOwner: false },
        approvedHead: headSha,
      }),
    ).toString('base64')} -->`;
    expect(savedState(earlier)).toEqual({ approvedHead: headSha });
  });
});

it('explains why the owner decides and that their approval covers it', () => {
  const pull = pullRequest(['ci/review.ts'], 'Door: one-way');
  const waiting = reviewComment(
    pull,
    assess(pull, new Set(), { approved: false, owner: true }),
    undefined,
  );
  expect(waiting).toContain('### Needs the owner’s decision');
  expect(waiting).toContain(
    '#### Why the owner decides\n\n- Changes protected paths: `ci/review.ts`\n- The description declares a one-way door',
  );
  const approved = reviewComment(
    pull,
    assess(pull, new Set(['approved']), { approved: true, owner: true }),
    { approvedHead: headSha },
  );
  expect(approved).toContain('### Ready to merge');
  expect(approved).toContain('#### The owner approved it despite');
  expect(savedState(approved)).toEqual({ approvedHead: headSha });
});
