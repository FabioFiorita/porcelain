import { Deferred, Effect } from 'effect';
import { expect, it } from 'vite-plus/test';
import {
  clientFixtures,
  readClientAtom,
} from '../../../../spec/kit/client-fixture.ts';
import type { PullStatus } from '../rules/pull-request-checks.ts';
import { requestedReruns } from '../store/pull-request-reruns.ts';
import {
  checkLog,
  pullRequestBaseOf,
  readCheckLogAgain,
} from '../queries/pull-requests.ts';
import {
  pullRequestMerge,
  pullRequestRerun,
  pullRequestArchive,
  rerunPullRequestJobs,
  submitPullRequestComment,
  submitPullRequestMerge,
} from './pull-request-actions.ts';
import {
  archivePullRequest,
  mergePullRequest,
  openPullRequestWorktree,
} from './pull-requests.ts';

const create = clientFixtures();
const path = '/api/projects/project/pull-requests/7';
const headSha = 'a'.repeat(40);
const repository = { owner: 'fixture', repo: 'project' };
const confirmed = { repository, headSha };

const refused = (message: string) =>
  Response.json(
    { statusCode: 409, error: 'Conflict', message },
    { status: 409 },
  );

const status = {
  repository,
  number: 7,
  state: 'open',
  draft: false,
  headSha,
  mergeable: 'MERGEABLE',
  mergeState: 'CLEAN',
  reviewDecision: undefined,
  requestedReviewers: [],
  canRerun: true,
  checks: [
    {
      key: 'actions:CI:unit',
      kind: 'actions',
      name: 'unit',
      status: 'COMPLETED',
      conclusion: 'FAILURE',
      group: 'CI',
      runId: 1,
      jobId: 31,
      required: false,
      steps: [],
      annotations: [],
    },
  ],
  checksTruncated: false,
  checksSummary: undefined,
} satisfies PullStatus;

const plan = {
  worktreePath: '/work/feature',
  localBranch: 'feature',
  mainCheckout: false,
  dirty: true,
  unpushed: false,
  fingerprint: 'plan',
};

it('reports a merge as pending, then names the merged pull request', async () => {
  const answer = Effect.runSync(Deferred.make<Response>());
  const { connection, registry } = create((target, init) => {
    if (target === `${path}/merge` && init?.method === 'POST')
      return Effect.runPromise(Deferred.await(answer));
    return Promise.resolve(Response.json({ pullRequests: [] }));
  });
  const target = { connection, projectId: 'project', number: 7 };
  const stop = registry.mount(pullRequestMerge(target));
  try {
    registry.set(submitPullRequestMerge(target), {
      method: 'squash',
      confirmed,
    });
    await expect
      .poll(() => registry.get(pullRequestMerge(target)))
      .toEqual({ pending: true, failure: undefined });
    Effect.runSync(Deferred.succeed(answer, Response.json({ merged: true })));
    await expect(
      readClientAtom(registry, submitPullRequestMerge(target)),
    ).resolves.toEqual({ title: 'Merged #7', type: 'success' });
    expect(registry.get(pullRequestMerge(target))).toEqual({
      pending: false,
      failure: undefined,
    });
  } finally {
    stop();
  }
});

it('shows people why GitHub refused a merge, until the merge sheet closes', async () => {
  const { connection, registry } = create((target) =>
    Promise.resolve(
      target === `${path}/merge`
        ? refused('The pull request has conflicts with main.')
        : Response.json({ pullRequests: [] }),
    ),
  );
  const target = { connection, projectId: 'project', number: 7 };
  const page = registry.mount(mergePullRequest(target));
  const stop = registry.mount(pullRequestMerge(target));
  try {
    registry.set(submitPullRequestMerge(target), {
      method: 'merge',
      confirmed,
    });
    await expect
      .poll(() => registry.get(pullRequestMerge(target)))
      .toEqual({
        pending: false,
        failure: 'The pull request has conflicts with main.',
      });
  } finally {
    stop();
  }
  await expect
    .poll(() => registry.getNodes().has(pullRequestMerge(target)))
    .toBe(false);
  const reopened = registry.mount(pullRequestMerge(target));
  try {
    expect(registry.get(pullRequestMerge(target))).toEqual({
      pending: false,
      failure: undefined,
    });
  } finally {
    reopened();
    page();
  }
});

it('finishes a merge when the merge sheet closes before GitHub answers', async () => {
  const answer = Effect.runSync(Deferred.make<Response>());
  let merges = 0;
  const { connection, registry } = create((target, init) => {
    if (target === `${path}/merge` && init?.method === 'POST') {
      merges += 1;
      return Effect.runPromise(Deferred.await(answer));
    }
    return Promise.resolve(Response.json({ pullRequests: [] }));
  });
  const target = { connection, projectId: 'project', number: 7 };
  const sheet = registry.mount(pullRequestMerge(target));
  registry.set(mergePullRequest(target), { method: 'squash', confirmed });
  await expect.poll(() => merges).toBe(1);
  sheet();
  await expect
    .poll(() => registry.getNodes().has(pullRequestMerge(target)))
    .toBe(false);
  expect(registry.get(mergePullRequest(target)).waiting).toBe(true);
  Effect.runSync(Deferred.succeed(answer, Response.json({ merged: true })));
  await expect
    .poll(() => registry.getNodes().has(mergePullRequest(target)))
    .toBe(false);
  expect(merges).toBe(1);
});

it('names the pull request a posted comment went to', async () => {
  const { connection, registry } = create((target) =>
    Promise.resolve(
      target === `${path}/comments`
        ? Response.json({ url: 'https://github.com/o/r/pull/7#c1' })
        : Response.json({ pullRequests: [] }),
    ),
  );
  const target = { connection, projectId: 'project', number: 7 };
  const comment = submitPullRequestComment(target);
  registry.set(comment, {
    repository: { owner: 'o', repo: 'r' },
    comment: 'Looks good.',
  });
  await expect(readClientAtom(registry, comment)).resolves.toEqual({
    title: 'Commented on #7',
    type: 'success',
  });
});

it('re-runs the job behind each check, and explains a refused re-run', async () => {
  let sent: unknown;
  let refuse = false;
  const { connection, registry } = create(async (target, init) => {
    if (target === `${path}/rerun`) {
      sent = await new Response(init?.body).json();
      return refuse
        ? refused('The head commit changed. Read the checks again.')
        : Response.json({ requested: true });
    }
    return Response.json({ pullRequests: [] });
  });
  const target = { connection, projectId: 'project', number: 7 };
  const rerun = rerunPullRequestJobs(target);
  const stop = registry.mount(pullRequestRerun(target));
  try {
    const request = {
      status,
      target: { kind: 'job', jobId: 31 },
      keys: ['actions:CI:unit'],
    } as const;
    registry.set(rerun, request);
    await expect(readClientAtom(registry, rerun)).resolves.toBeUndefined();
    expect(sent).toEqual({ confirmed, target: { kind: 'job', jobId: 31 } });
    expect(
      registry.get(
        requestedReruns({
          environmentId: 'environment',
          projectId: 'project',
          number: 7,
        }),
      ),
    ).toMatchObject([{ key: 'actions:CI:unit', jobId: 31 }]);
    refuse = true;
    registry.set(rerun, request);
    await expect(readClientAtom(registry, rerun)).resolves.toEqual({
      title: 'Re-run refused',
      description: 'The head commit changed. Read the checks again.',
      type: 'error',
    });
    expect(registry.get(pullRequestRerun(target))).toEqual({
      pending: false,
      failure: 'The head commit changed. Read the checks again.',
    });
  } finally {
    stop();
  }
});

it('asks to confirm a risky archive plan and hides it once archived', async () => {
  let archived = false;
  const { connection, registry } = create(() =>
    Promise.resolve(Response.json({ archived, plan })),
  );
  const target = { connection, projectId: 'project', number: 7 };
  const stop = registry.mount(pullRequestArchive(target));
  try {
    const options = {
      deleteWorktree: true,
      deleteLocalBranch: true,
      deleteRemoteBranch: false,
    };
    registry.set(archivePullRequest(target), { cleanup: options, repository });
    await expect
      .poll(() => registry.get(pullRequestArchive(target)))
      .toMatchObject({ pending: false, plan, risky: true, failure: undefined });
    expect(registry.get(pullRequestArchive(target)).description).toContain(
      '/work/feature',
    );
    archived = true;
    registry.set(archivePullRequest(target), { cleanup: options, repository });
    await expect
      .poll(() => registry.get(pullRequestArchive(target)).plan)
      .toBeUndefined();
  } finally {
    stop();
  }
});

it('opens an existing checkout without asking the server for a worktree', async () => {
  const sent: string[] = [];
  const { connection, registry } = create((target) => {
    sent.push(target);
    return Promise.resolve(Response.json({ worktreeId: 'new', created: true }));
  });
  const open = openPullRequestWorktree({ connection, projectId: 'project' });
  registry.set(open, {
    number: 7,
    baseBranch: 'main',
    worktreeId: 'existing',
    automatic: true,
  });
  await expect(readClientAtom(registry, open)).resolves.toEqual({
    worktreeId: 'existing',
    created: false,
  });
  expect(sent).toEqual([]);
});

it('offers to read a check log again only when the read failed', async () => {
  let fail = true;
  const { connection, registry } = create(() =>
    Promise.resolve(
      fail
        ? new Response('', { status: 500 })
        : Response.json({
            kind: 'available',
            excerpt: {
              source: 'step',
              omitted: 0,
              lines: [
                { text: 'npm test', level: 'command' },
                { text: '1 failed', level: 'error' },
              ],
            },
          }),
    ),
  );
  const input = {
    connection,
    projectId: 'project',
    number: 7,
    jobId: 31,
    from: undefined,
    to: undefined,
  };
  const stop = registry.mount(checkLog(input));
  try {
    await expect
      .poll(() => registry.get(checkLog(input)))
      .toEqual({
        kind: 'unavailable',
        reason: 'The log could not be read.',
        retry: true,
      });
    fail = false;
    registry.set(readCheckLogAgain(input), undefined);
    await expect
      .poll(() => registry.get(checkLog(input)))
      .toMatchObject({ kind: 'available', text: 'npm test\n1 failed' });
  } finally {
    stop();
  }
});

const summary = (number: number, baseBranch: string, state: string) => ({
  number,
  title: 'Release notes',
  url: `https://github.com/o/r/pull/${number}`,
  state,
  draft: false,
  headBranch: 'feature',
  baseBranch,
  updatedAt: '2026-11-25T10:00:00Z',
  checksTruncated: false,
});

it('bases a branch on the open pull request that it heads', async () => {
  const { connection, registry } = create(() =>
    Promise.resolve(
      Response.json({
        kind: 'available',
        account: 'fixture',
        truncated: false,
        recentlyClosedSince: '2026-11-01T00:00:00Z',
        pullRequests: [
          summary(6, 'develop', 'closed'),
          summary(7, 'main', 'open'),
        ],
      }),
    ),
  );
  const input = { connection, projectId: 'project', branch: 'feature' };
  const stop = registry.mount(pullRequestBaseOf(input));
  try {
    await expect
      .poll(() => registry.get(pullRequestBaseOf(input)))
      .toBe('refs/remotes/origin/main');
  } finally {
    stop();
  }
});
