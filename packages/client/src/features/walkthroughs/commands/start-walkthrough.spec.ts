import { expect, it } from 'vite-plus/test';
import {
  clientFixtures,
  readClientAtom,
} from '../../../../spec/kit/client-fixture.ts';
import { readProjectPullRequests } from '../../projects/queries/pull-requests.ts';
import { requestWalkthrough, walkthroughStart } from './start-walkthrough.ts';

const create = clientFixtures();
const scope = { projectId: 'project', worktreeId: 'f'.repeat(32) };
const startRoute = `/api/worktrees/${scope.worktreeId}/walkthrough`;

const pull = (number: number, state: string, baseBranch = 'main') => ({
  number,
  headBranch: 'feature',
  state,
  title: 'Change',
  url: `https://github.com/fixture/project/pull/${number}`,
  draft: false,
  baseBranch,
  updatedAt: '2026-11-10T00:00:00Z',
  checksTruncated: false,
});

const listed = (pullRequests: readonly ReturnType<typeof pull>[]) =>
  Response.json({
    kind: 'available',
    account: 'fixture',
    pullRequests,
    truncated: false,
    recentlyClosedSince: '2026-11-01T00:00:00Z',
  });

const queued = {
  id: 'run',
  projectId: 'project',
  worktreeId: scope.worktreeId,
  branch: 'feature',
  pullRequestNumber: null,
  sessionId: null,
  baseOid: 'a'.repeat(40),
  baseRef: 'refs/remotes/origin/main',
  contentTreeOid: 'a'.repeat(40),
  includesUncommitted: false,
  headOid: 'b'.repeat(40),
  writer: { provider: 'claude', model: 'claude-opus-5-5', effort: 'high' },
  createdAt: '2026-11-09T00:00:00.000Z',
  state: { status: 'queued' },
};

function subject(
  pulls: () => Promise<Response>,
  start: () => Response = () => Response.json(queued),
) {
  const sent: unknown[] = [];
  const { connection, registry } = create(async (target, init) => {
    if (target.startsWith(startRoute) && init?.method === 'POST') {
      sent.push(await new Response(init.body).json());
      return start();
    }
    return pulls();
  });
  const target = { connection, scope, branch: 'feature' };
  const stop = registry.mount(walkthroughStart(target));
  const listRead = () =>
    readClientAtom(
      registry,
      readProjectPullRequests({ connection, projectId: scope.projectId }),
    ).catch(() => undefined);
  return { registry, target, sent, stop, listRead };
}

it.each([
  {
    label:
      'the pull request list failed, the displayed run keeps its pull request',
    pulls: () => Promise.resolve(new Response('', { status: 500 })),
    displayedRun: { pullRequestNumber: 7 },
    expected: { pullRequestNumber: 7 },
    settles: true,
  },
  {
    label: 'an open pull request replaced the displayed one',
    pulls: () => Promise.resolve(listed([pull(8, 'open')])),
    displayedRun: { pullRequestNumber: 7 },
    expected: { base: 'refs/remotes/origin/main', pullRequestNumber: 8 },
    settles: true,
  },
  {
    label: 'the branch has no open pull request',
    pulls: () => Promise.resolve(listed([pull(7, 'closed')])),
    displayedRun: { pullRequestNumber: 7 },
    expected: { pullRequestNumber: 7 },
    settles: true,
  },
  {
    label: 'the pull request list never answered',
    pulls: () => new Promise<Response>(() => {}),
    displayedRun: undefined,
    expected: {},
    settles: false,
  },
])(
  'asks for a walkthrough when $label',
  async ({ pulls, displayedRun, expected, settles }) => {
    const { registry, target, sent, stop, listRead } = subject(pulls);
    try {
      if (settles) await listRead();
      registry.set(requestWalkthrough(target), { displayedRun });
      await readClientAtom(registry, requestWalkthrough(target));
      expect(sent).toEqual([expected]);
    } finally {
      stop();
    }
  },
);

it("compares against the open pull request's target branch unless a base was chosen", async () => {
  const { registry, target, sent, stop, listRead } = subject(() =>
    Promise.resolve(listed([pull(8, 'open', 'feat/spanish')])),
  );
  try {
    await listRead();
    const start = requestWalkthrough(target);
    registry.set(start, { displayedRun: undefined });
    await readClientAtom(registry, start);
    expect(sent.at(-1)).toEqual({
      base: 'refs/remotes/origin/feat/spanish',
      pullRequestNumber: 8,
    });
    registry.set(start, {
      displayedRun: undefined,
      base: 'refs/remotes/origin/development',
    });
    await readClientAtom(registry, start);
    expect(sent.at(-1)).toEqual({
      base: 'refs/remotes/origin/development',
      pullRequestNumber: 8,
    });
  } finally {
    stop();
  }
});

it('shows the accepted run for its branch and explains a refused start', async () => {
  let refuse = false;
  const { registry, target, stop } = subject(
    () => Promise.resolve(listed([])),
    () =>
      refuse
        ? Response.json(
            {
              statusCode: 422,
              error: 'Unprocessable Entity',
              message: 'Sign in to claude on the connected computer.',
            },
            { status: 422 },
          )
        : Response.json(queued),
  );
  try {
    registry.set(requestWalkthrough(target), { displayedRun: undefined });
    await expect
      .poll(() => registry.get(walkthroughStart(target)).accepted?.id)
      .toBe('run');
    expect(
      registry.get(walkthroughStart({ ...target, branch: 'other' })).accepted,
    ).toBeUndefined();
    refuse = true;
    registry.set(requestWalkthrough(target), { displayedRun: undefined });
    await expect
      .poll(() => registry.get(walkthroughStart(target)))
      .toMatchObject({
        pending: false,
        failure: {
          kind: 'other',
          message: 'Sign in to claude on the connected computer.',
        },
      });
  } finally {
    stop();
  }
});
