import type { Transport } from '../../../shared/api/transport.ts';
import { expect, it } from 'vite-plus/test';
import { AsyncResult, Atom, type AtomRegistry } from 'effect/reactivity';
import {
  clientFixtures,
  idleClientAtoms,
  readClientAtom,
} from '../../../../spec/kit/client-fixture.ts';
import { refreshWorktreeNavigator } from '../commands/worktree-navigator.ts';
import { emptyNavigatorFilter } from '../rules/worktree-navigator.ts';
import { worktreeNavigatorState } from '../store/worktree-navigator.ts';
import { readGitStatus } from '../../changes/queries/changes.ts';
import { projectWorktreeSnapshot } from '../rules/worktree-snapshot.ts';
import {
  readWorktreeNavigator,
  readWorktreeNavigatorWithSnapshots,
} from './worktree-navigator.ts';
import { readProjectPullRequests } from './pull-requests.ts';

const create = clientFixtures();
const environmentId = '10000000-0000-4000-8000-000000000001';
const secondEnvironmentId = '20000000-0000-4000-8000-000000000001';
const projectId = '30000000-0000-4000-8000-000000000001';
const mainId = 'a'.repeat(32);
const topicId = 'b'.repeat(32);
const projectKey = `${environmentId}/${projectId}`;

function inventory(identity = environmentId, name = 'Desk') {
  return {
    environmentId: identity,
    environment: { name, custom: true },
    projects: [
      {
        id: projectId,
        name: 'Porcelain',
        available: true,
        worktrees: [
          {
            id: topicId,
            path: '/code/topic',
            branch: 'topic',
            main: false,
            available: true,
          },
          {
            id: mainId,
            path: '/code/main',
            branch: 'main',
            main: true,
            available: true,
          },
        ],
      },
    ],
  };
}
function status(path: string) {
  return {
    environmentId,
    worktreeId: path.includes(mainId) ? mainId : topicId,
    statusToken: 'f'.repeat(64),
    consistency: 'best-effort',
    headOid: null,
    inProgress: null,
    mergeHeadOid: null,
    headCommit: null,
    changes: [],
  };
}

function pullList() {
  return {
    kind: 'available',
    account: 'fixture',
    pullRequests: [
      {
        number: 42,
        title: 'Topic change',
        url: 'https://github.com/example/project/pull/42',
        state: 'open',
        draft: false,
        headBranch: 'topic',
        baseBranch: 'main',
        checksTruncated: false,
        updatedAt: '2026-11-10T00:00:00Z',
      },
    ],
    truncated: false,
    recentlyClosedSince: '2026-11-01T00:00:00Z',
  };
}
function navigatorResponse(path: string, snapshot = inventory()) {
  return Promise.resolve(
    Response.json(
      path.startsWith('/api/inventory')
        ? snapshot
        : path.endsWith('/pull-requests')
          ? pullList()
          : path.endsWith('/checks')
            ? { kind: 'available', number: 42, checks: 'passed' }
            : status(path),
    ),
  );
}
function recordedNavigator(snapshot = inventory()) {
  const paths: string[] = [];
  const subject = create(
    (path) => {
      paths.push(path);
      return navigatorResponse(path, snapshot);
    },
    undefined,
    1000,
    environmentId,
  );
  return { ...subject, paths };
}
function identityResponse(
  path: string,
  identity: string,
  snapshot = inventory(
    identity,
    identity === environmentId ? 'Desk' : 'Laptop',
  ),
) {
  return Promise.resolve(
    Response.json(
      path.startsWith('/api/inventory')
        ? snapshot
        : path.endsWith('/pull-requests')
          ? { ...pullList(), pullRequests: [] }
          : { ...status(path), environmentId: identity },
    ),
  );
}
function observeNavigator(transport: Transport) {
  const subject = create(transport, undefined, 1000, environmentId);
  const connections = [subject.connection];
  const list = readWorktreeNavigator(connections);
  return {
    ...subject,
    stop: subject.registry.mount(list),
    view: () => subject.registry.get(list),
    refresh: async () => {
      subject.registry.set(refreshWorktreeNavigator(connections), undefined);
      await readClientAtom(
        subject.registry,
        refreshWorktreeNavigator(connections),
      );
    },
  };
}

function topicEntry(navigator: ReturnType<typeof observeNavigator>) {
  return navigator
    .view()
    .projects[0]?.entries.find((row) => row.worktreeId === topicId);
}

function expectNavigatorNames(
  registry: AtomRegistry.AtomRegistry,
  list: ReturnType<typeof readWorktreeNavigator>,
  names: readonly string[],
) {
  return expect
    .poll(() =>
      registry.get(list).projects[0]?.entries.map((entry) => entry.name),
    )
    .toEqual(names);
}

it('keeps project groups and scope choices when saved rows give way to live rows', async () => {
  const opened = Promise.withResolvers<Response>();
  const subject = create(
    (path) =>
      path.startsWith('/api/inventory')
        ? opened.promise.then((response) => response.clone())
        : navigatorResponse(path),
    undefined,
    1000,
    environmentId,
  );
  const snapshot = projectWorktreeSnapshot(inventory(), '["phone"]', 5);
  const list = readWorktreeNavigatorWithSnapshots({
    connections: [subject.connection],
    snapshots: Atom.make([{ environmentId, snapshot }]),
  });
  const stop = subject.registry.mount(list);
  try {
    await expectNavigatorNames(subject.registry, list, ['main', 'topic']);
    const saved = subject.registry.get(list);
    expect(saved.projects[0]).toMatchObject({ key: projectKey, saved: true });
    expect(saved.projects[0]?.entries.map((row) => row.available)).toEqual([
      false,
      false,
    ]);
    const before = saved.projects[0]?.entries.map((row) => row.key);
    expect(saved.filters.map(({ items }) => items.map(({ id }) => id))).toEqual(
      [[environmentId], [projectKey]],
    );
    opened.resolve(Response.json(inventory()));
    await expect
      .poll(() =>
        subject.registry
          .get(list)
          .projects[0]?.entries.map((row) => row.available),
      )
      .toEqual([true, true]);
    const live = subject.registry.get(list);
    expect(live.filters).toEqual(saved.filters);
    expect(live.projects[0]?.entries.map((row) => row.key)).toEqual(before);
    expect(live.projects[0]?.saved).toBeUndefined();
  } finally {
    stop();
  }
});

it('keeps a computer on saved rows in a shared project while a search hides that computer’s rows', async () => {
  const shared = (identity: string, name: string) => {
    const value = inventory(identity, name);
    value.projects = value.projects.map((project) => ({
      ...project,
      repositoryKey: 'github.com/example/porcelain',
    }));
    return value;
  };
  const deskInventory = shared(environmentId, 'Desk');
  const studioInventory = shared(secondEnvironmentId, 'Studio');
  const desk = create(
    (path) => identityResponse(path, environmentId, deskInventory),
    undefined,
    1000,
    environmentId,
  );
  const studio = create(
    (path) =>
      path.startsWith('/api/inventory')
        ? new Promise<Response>(() => {})
        : identityResponse(path, secondEnvironmentId, studioInventory),
    undefined,
    1000,
    secondEnvironmentId,
  );
  const snapshot = projectWorktreeSnapshot(studioInventory, '["phone"]', 5);
  const { registry } = desk;
  registry.set(worktreeNavigatorState, {
    ...registry.get(worktreeNavigatorState),
    query: 'Desk main',
  });
  const list = readWorktreeNavigatorWithSnapshots({
    connections: [desk.connection, studio.connection],
    snapshots: Atom.make([{ environmentId: secondEnvironmentId, snapshot }]),
    groupRepositories: true,
  });
  const stop = registry.mount(list);
  try {
    await expect
      .poll(() =>
        registry.get(list).groups[0]?.rows.map((row) => row.environmentName),
      )
      .toEqual(['Desk']);
    expect(registry.get(list).groups[0]?.computers).toEqual([
      environmentId,
      secondEnvironmentId,
    ]);
  } finally {
    stop();
  }
});

it('keeps loading visible for a computer without saved rows beside another computer’s projects', async () => {
  const opened = Promise.withResolvers<Response>();
  const desk = create(
    (path) => identityResponse(path, environmentId),
    undefined,
    1000,
    environmentId,
  );
  const studioInventory = inventory(secondEnvironmentId, 'Studio');
  const studio = create(
    (path) =>
      path.startsWith('/api/inventory')
        ? opened.promise.then((answer) => answer.clone())
        : identityResponse(path, secondEnvironmentId, studioInventory),
    undefined,
    1000,
    secondEnvironmentId,
  );
  const snapshot = projectWorktreeSnapshot(studioInventory, '["phone"]', 5);
  const snapshots = Atom.make<
    readonly { environmentId: string; snapshot: typeof snapshot }[]
  >([]);
  const { registry } = desk;
  const list = readWorktreeNavigatorWithSnapshots({
    connections: [desk.connection, studio.connection],
    snapshots,
  });
  const stop = registry.mount(list);
  try {
    await expectNavigatorNames(registry, list, ['main', 'topic']);
    expect(registry.get(list).loadingWithoutSavedRows).toBe(true);
    registry.set(snapshots, [{ environmentId: secondEnvironmentId, snapshot }]);
    expect(registry.get(list).loadingWithoutSavedRows).toBe(false);
    registry.set(snapshots, [
      {
        environmentId: secondEnvironmentId,
        snapshot: { ...snapshot, rows: [] },
      },
    ]);
    expect(registry.get(list).loadingWithoutSavedRows).toBe(true);
    opened.resolve(Response.json(studioInventory));
    await expect
      .poll(() => registry.get(list).loadingWithoutSavedRows)
      .toBe(false);
  } finally {
    stop();
  }
});

it('reads status only for worktrees matching a pull request search', async () => {
  const { registry, connection, paths } = recordedNavigator();
  const list = readWorktreeNavigator([connection]);
  registry.set(worktreeNavigatorState, {
    ...registry.get(worktreeNavigatorState),
    query: '42',
  });
  const stop = registry.mount(list);
  try {
    await expect
      .poll(() => registry.get(list).projects[0]?.entries[0]?.changes.state)
      .toBe('available');
    expect(
      registry.get(list).projects[0]?.entries.map((entry) => entry.name),
    ).toEqual(['topic']);
    expect(paths.filter((path) => path.endsWith('/git/status'))).toEqual([
      `/api/worktrees/${topicId}/git/status`,
    ]);
    registry.set(worktreeNavigatorState, {
      ...registry.get(worktreeNavigatorState),
      query: '',
    });
    await expectNavigatorNames(registry, list, ['main', 'topic']);
    await expect
      .poll(() => registry.get(list).projects[0]?.entries[0]?.changes.state)
      .toBe('available');
    expect(paths.filter((path) => path.endsWith('/git/status'))).toEqual([
      `/api/worktrees/${topicId}/git/status`,
      `/api/worktrees/${mainId}/git/status`,
    ]);
  } finally {
    stop();
  }
});

it('keeps colliding projects distinct and mounts no hidden-project details or GitHub payloads, including refresh', async () => {
  const reads: { environmentId: string; path: string }[] = [];
  const subjects = [environmentId, secondEnvironmentId].map((identity) =>
    create(
      (path) => {
        reads.push({ environmentId: identity, path });
        return identityResponse(path, identity);
      },
      undefined,
      1000,
      identity,
    ),
  );
  const registry = subjects[0]!.registry;
  registry.set(worktreeNavigatorState, {
    query: '',
    filter: emptyNavigatorFilter,
    expanded: {
      [projectKey]: false,
      [`${secondEnvironmentId}/${projectId}`]: false,
    },
    showingAll: {},
  });
  const connections = subjects.map((subject) => subject.connection);
  const list = readWorktreeNavigator(connections);
  const stop = registry.mount(list);
  try {
    await expect.poll(() => registry.get(list).allProjects.length).toBe(2);
    expect(registry.get(list).projects.map((project) => project.key)).toEqual([
      projectKey,
      `${secondEnvironmentId}/${projectId}`,
    ]);
    expect(reads.every(({ path }) => path.startsWith('/api/inventory'))).toBe(
      true,
    );
    registry.set(worktreeNavigatorState, {
      query: '',
      filter: { ...emptyNavigatorFilter, environments: [environmentId] },
      expanded: { [projectKey]: true },
      showingAll: {},
    });
    await expect
      .poll(() => registry.get(list).projects[0]?.entries[0]?.pullRequest.state)
      .toBe('none');
    expect(
      reads
        .filter((read) => read.environmentId === secondEnvironmentId)
        .every(({ path }) => path.startsWith('/api/inventory')),
    ).toBe(true);
    expect(registry.get(list).allProjects).toHaveLength(2);
    const secondProjectKey = `${secondEnvironmentId}/${projectId}`;
    registry.set(worktreeNavigatorState, {
      query: '',
      filter: { ...emptyNavigatorFilter, projects: [secondProjectKey] },
      expanded: {},
      showingAll: {},
    });
    await expect
      .poll(() => registry.get(list).projects[0]?.key)
      .toBe(secondProjectKey);
    await expect
      .poll(() => registry.get(list).projects[0]?.entries[0]?.pullRequest.state)
      .toBe('none');
    registry.set(refreshWorktreeNavigator(connections), undefined);
    await readClientAtom(registry, refreshWorktreeNavigator(connections));
    await expect
      .poll(
        () =>
          reads.filter(
            (read) =>
              read.environmentId === secondEnvironmentId &&
              read.path.endsWith('/pull-requests'),
          ).length,
      )
      .toBe(2);
    expect(
      reads.filter(
        (read) =>
          read.environmentId === environmentId &&
          read.path.endsWith('/pull-requests'),
      ),
    ).toHaveLength(1);
    registry.set(worktreeNavigatorState, {
      query: '',
      filter: { ...emptyNavigatorFilter, projects: [] },
      expanded: {},
      showingAll: {},
    });
    expect(registry.get(list).projects).toEqual([]);
    expect(registry.get(list).allProjects).toHaveLength(2);
    expect(reads.some(({ path }) => path.endsWith('/pull-request'))).toBe(
      false,
    );
  } finally {
    stop();
  }
});

it('loads checks after useful cards without computing diff summaries or reading hidden cards', async () => {
  let releaseStatus = () => {};
  let releaseReviews = () => {};
  let releaseChecks = (_: Response) => {};
  const statusReady = new Promise<void>((resolve) => {
    releaseStatus = resolve;
  });
  const reviewsReady = new Promise<void>((resolve) => {
    releaseReviews = resolve;
  });
  const checks = new Promise<Response>((resolve) => {
    releaseChecks = resolve;
  });
  const reads: string[] = [];
  const subject = create(
    (path) => {
      reads.push(path);
      if (path.startsWith('/api/inventory'))
        return Promise.resolve(Response.json(inventory()));
      if (path.endsWith('/pull-requests'))
        return reviewsReady.then(() => Response.json(pullList()));
      if (path.endsWith('/checks'))
        return checks.then((response) => response.clone());
      if (path.endsWith('/git/status'))
        return statusReady.then(() =>
          Response.json({
            ...status(path),
            changes: [{ scope: 'untracked', path: 'pending.txt' }],
          }),
        );
      if (path.endsWith('/marks'))
        return Promise.resolve(Response.json({ files: [], decisions: [] }));
      return Promise.resolve(Response.json(status(path)));
    },
    undefined,
    1000,
    environmentId,
  );
  subject.registry.set(worktreeNavigatorState, {
    query: 'topic',
    filter: emptyNavigatorFilter,
    expanded: {},
    showingAll: {},
  });
  const list = readWorktreeNavigator([subject.connection]);
  const stop = subject.registry.mount(list);
  try {
    await expectNavigatorNames(subject.registry, list, ['topic']);
    expect(
      reads.filter(
        (path) => path.endsWith('/summary') || path.endsWith('/checks'),
      ),
    ).toEqual([]);
    releaseStatus();
    releaseReviews();
    await expect
      .poll(() => subject.registry.get(list).projects[0]?.entries[0])
      .toMatchObject({
        changes: {
          state: 'available',
          count: 1,
        },
        pullRequest: { state: 'available', checks: { state: 'loading' } },
      });
    expect(reads.filter((path) => path.endsWith('/summary'))).toEqual([]);
    expect(reads.some((path) => path.endsWith('/pull-request'))).toBe(false);
    releaseChecks(
      Response.json({ kind: 'available', number: 42, checks: 'running' }),
    );
    await expect
      .poll(() => subject.registry.get(list).projects[0]?.entries[0])
      .toMatchObject({
        changes: { state: 'available', count: 1 },
        pullRequest: { checks: { state: 'available', result: 'running' } },
      });
    const refresh = refreshWorktreeNavigator([subject.connection]);
    const refreshStart = reads.length;
    subject.registry.set(refresh, undefined);
    await readClientAtom(subject.registry, refresh);
    await expect
      .poll(() => reads.filter((path) => path.endsWith('/checks')).length)
      .toBe(2);
    expect(
      reads.slice(refreshStart).filter((path) => path.endsWith('/git/status')),
    ).toEqual([`/api/worktrees/${topicId}/git/status`]);
    expect(reads.filter((path) => path.endsWith('/summary'))).toEqual([]);
  } finally {
    stop();
  }
});

it('refuses checks for another pull request without reading a diff summary', async () => {
  const paths: string[] = [];
  const navigator = observeNavigator((path) => {
    paths.push(path);
    if (path.endsWith('/checks'))
      return Promise.resolve(
        Response.json({ kind: 'available', number: 99, checks: 'passed' }),
      );
    if (path.endsWith('/git/status'))
      return Promise.resolve(
        Response.json({
          ...status(path),
          changes: path.includes(topicId)
            ? [{ scope: 'untracked', path: 'pending.txt' }]
            : [],
        }),
      );
    return navigatorResponse(path);
  });
  try {
    await expect
      .poll(() => navigator.view().projects[0]?.entries[1])
      .toMatchObject({
        changes: { state: 'available', count: 1 },
        pullRequest: { checks: { state: 'unavailable' } },
      });
    expect(paths.filter((path) => path.endsWith('/summary'))).toEqual([]);
  } finally {
    navigator.stop();
  }
});

it('retries only the failed status reads of that computer after inventory reconciliation', async () => {
  let fail = true;
  let removed = false;
  const reads: { identity: string; path: string }[] = [];
  const subjects = [environmentId, secondEnvironmentId].map((identity) =>
    create(
      (path) => {
        reads.push({ identity, path });
        const snapshot = inventory(
          identity,
          identity === environmentId ? 'Desk' : 'Laptop',
        );
        if (removed && identity === environmentId)
          snapshot.projects[0]!.worktrees =
            snapshot.projects[0]!.worktrees.filter(
              (worktree) => worktree.id !== topicId,
            );
        if (fail && identity === environmentId && path.endsWith('/git/status'))
          return Promise.resolve(
            Response.json(
              {
                statusCode: 503,
                error: 'Service Unavailable',
                message: 'Inspection failed',
              },
              { status: 503 },
            ),
          );
        return identityResponse(path, identity, snapshot);
      },
      undefined,
      1000,
      identity,
    ),
  );
  const registry = subjects[0]!.registry;
  const connections = subjects.map((subject) => subject.connection);
  const list = readWorktreeNavigator(connections);
  const stop = registry.mount(list);
  const refresh = refreshWorktreeNavigator(connections);
  try {
    const desk = () =>
      registry
        .get(list)
        .projects.find(
          (project) => project.connection.environmentId === environmentId,
        )
        ?.entries.map((entry) => [entry.name, entry.changes.state]);
    await expect.poll(desk).toEqual([
      ['main', 'unavailable'],
      ['topic', 'unavailable'],
    ]);
    await expect
      .poll(() =>
        registry
          .get(list)
          .projects.find(
            (project) =>
              project.connection.environmentId === secondEnvironmentId,
          )
          ?.entries.map((entry) => entry.changes),
      )
      .toEqual([
        {
          state: 'available',
          count: 0,
        },
        {
          state: 'available',
          count: 0,
        },
      ]);
    reads.length = 0;
    removed = true;
    fail = false;
    registry.set(refresh, { environmentId });
    await readClientAtom(registry, refresh);
    await expect.poll(desk).toEqual([['main', 'available']]);
    expect(reads).toEqual([
      { identity: environmentId, path: '/api/inventory/refresh' },
      { identity: environmentId, path: `/api/worktrees/${mainId}/git/status` },
    ]);
  } finally {
    stop();
  }
});

it('keeps scoped retry pending until status reads settle and leaves a read that still fails unavailable', async () => {
  let recovering = false;
  const requested = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const navigator = observeNavigator(async (path) => {
    if (!path.endsWith('/git/status')) return navigatorResponse(path);
    if (recovering && path.includes(mainId)) {
      requested.resolve();
      await release.promise;
      return navigatorResponse(path);
    }
    return Response.json(
      {
        statusCode: recovering ? 403 : 503,
        error: recovering ? 'Forbidden' : 'Service Unavailable',
        message: recovering ? 'Access denied' : 'Inspection failed',
      },
      { status: recovering ? 403 : 503 },
    );
  });
  const refresh = refreshWorktreeNavigator([navigator.connection]);
  try {
    const changes = () =>
      navigator
        .view()
        .projects[0]?.entries.map((entry) => [entry.name, entry.changes.state]);
    await expect.poll(changes).toEqual([
      ['main', 'unavailable'],
      ['topic', 'unavailable'],
    ]);
    recovering = true;
    navigator.registry.set(refresh, { environmentId });
    const completion = readClientAtom(navigator.registry, refresh);
    await requested.promise;
    expect(navigator.registry.get(refresh).waiting).toBe(true);
    release.resolve();
    await completion;
    expect(navigator.registry.get(refresh).waiting).toBe(false);
    expect(changes()).toEqual([
      ['main', 'available'],
      ['topic', 'unavailable'],
    ]);
  } finally {
    release.resolve();
    navigator.stop();
  }
});

it.each([
  ['Walkthrough title', 'PR title', 'Walkthrough title'],
  [undefined, 'PR title', 'PR title'],
  [undefined, undefined, undefined],
  ['topic', 'PR title', undefined],
] as const)(
  'shows the title fallback %s / %s and searches title or branch',
  async (walkthroughTitle, pullRequestTitle, expected) => {
    const snapshot = inventory();
    Object.assign(snapshot.projects[0]?.worktrees[0] ?? {}, {
      walkthroughTitle,
      pullRequestTitle,
    });
    const subject = recordedNavigator(snapshot);
    const list = readWorktreeNavigator([subject.connection]);
    const stop = subject.registry.mount(list);
    try {
      await expectNavigatorNames(subject.registry, list, ['main', 'topic']);
      const entry = subject.registry
        .get(list)
        .projects[0]?.entries.find((entry) => entry.worktreeId === topicId);
      expect(entry?.displayTitle).toBe(expected);
      expect(entry?.name).toBe('topic');
      expect(entry?.branch).toBe('topic');
      subject.registry.set(worktreeNavigatorState, {
        ...subject.registry.get(worktreeNavigatorState),
        query: expected ?? 'topic',
      });
      expect(
        subject.registry
          .get(list)
          .projects[0]?.entries.map((entry) => entry.worktreeId),
      ).toEqual([topicId]);
      subject.registry.set(worktreeNavigatorState, {
        ...subject.registry.get(worktreeNavigatorState),
        query: 'topic',
      });
      expect(
        subject.registry
          .get(list)
          .projects[0]?.entries.map((entry) => entry.worktreeId),
      ).toEqual([topicId]);
    } finally {
      stop();
    }
  },
);

it.each(['rate-limited', 'transport'] as const)(
  'keeps the known PR through pending and %s lists until an authoritative list removes it',
  async (failure) => {
    let next: Promise<Response> | undefined;
    const navigator = observeNavigator((path) =>
      path.endsWith('/pull-requests') && next ? next : navigatorResponse(path),
    );
    const list = readProjectPullRequests({
      connection: navigator.connection,
      projectId,
    });
    const entry = () => topicEntry(navigator);
    try {
      await expect
        .poll(() => entry()?.pullRequest)
        .toMatchObject({ state: 'available', number: 42 });
      const order = navigator.view().projects[0]?.entries.map((row) => row.key);
      const pending = Promise.withResolvers<Response>();
      next = pending.promise;
      navigator.registry.refresh(list);
      await idleClientAtoms(navigator.registry);
      expect(entry()?.pullRequest).toMatchObject({
        state: 'available',
        number: 42,
      });
      pending.resolve(
        failure === 'rate-limited'
          ? Response.json({ kind: 'unavailable', reason: 'rate-limited' })
          : new Response('Unavailable', { status: 503 }),
      );
      await expect.poll(() => navigator.registry.get(list).waiting).toBe(false);
      expect(entry()?.pullRequest).toMatchObject({
        state: 'available',
        number: 42,
      });
      expect(
        navigator.view().projects[0]?.entries.map((row) => row.key),
      ).toEqual(order);
      next = Promise.resolve(
        Response.json({ ...pullList(), pullRequests: [] }),
      );
      navigator.registry.refresh(list);
      await expect.poll(() => entry()?.pullRequest).toEqual({ state: 'none' });
    } finally {
      navigator.stop();
    }
  },
);

it('does not carry a known PR onto a changed branch when GitHub is unavailable', async () => {
  const snapshot = inventory();
  let unavailable = false;
  const navigator = observeNavigator((path) =>
    unavailable && path.endsWith('/pull-requests')
      ? Promise.resolve(
          Response.json({ kind: 'unavailable', reason: 'rate-limited' }),
        )
      : navigatorResponse(path, snapshot),
  );
  const entry = () => topicEntry(navigator);
  try {
    await expect
      .poll(() => entry()?.pullRequest)
      .toMatchObject({ state: 'available', number: 42 });
    unavailable = true;
    snapshot.projects[0]!.worktrees[0]!.branch = 'another-topic';
    await navigator.refresh();
    await expect.poll(() => entry()?.branch).toBe('another-topic');
    await expect
      .poll(() => entry()?.pullRequest)
      .toEqual({ state: 'unavailable' });
  } finally {
    navigator.stop();
  }
});

it('carries a merged pull request through, also while GitHub cannot be read', async () => {
  let unavailable = false;
  const navigator = observeNavigator((path) => {
    if (!path.endsWith('/pull-requests')) return navigatorResponse(path);
    if (unavailable)
      return Promise.resolve(
        Response.json({ kind: 'unavailable', reason: 'rate-limited' }),
      );
    const list = pullList();
    return Promise.resolve(
      Response.json({
        ...list,
        pullRequests: list.pullRequests.map((pull) => ({
          ...pull,
          state: 'merged',
        })),
      }),
    );
  });
  try {
    await expect
      .poll(() => topicEntry(navigator)?.pullRequest)
      .toMatchObject({ state: 'available', number: 42, merged: true });
    unavailable = true;
    await navigator.refresh();
    await idleClientAtoms(navigator.registry);
    expect(topicEntry(navigator)?.pullRequest).toMatchObject({
      state: 'available',
      number: 42,
      merged: true,
    });
  } finally {
    navigator.stop();
  }
});

it('keeps the last uncommitted file count when a later status read fails', async () => {
  let fail = false;
  const navigator = observeNavigator((path) => {
    if (!path.endsWith('/git/status') || !path.includes(topicId))
      return navigatorResponse(path);
    if (fail)
      return Promise.resolve(
        Response.json(
          {
            statusCode: 503,
            error: 'Service Unavailable',
            message: 'Inspection failed',
          },
          { status: 503 },
        ),
      );
    return Promise.resolve(
      Response.json({
        ...status(path),
        changes: [
          { scope: 'untracked', path: 'notes.md' },
          { scope: 'untracked', path: 'draft.md' },
        ],
      }),
    );
  });
  try {
    await expect
      .poll(() => topicEntry(navigator)?.changes)
      .toEqual({ state: 'available', count: 2 });
    fail = true;
    await navigator.refresh();
    await expect
      .poll(() =>
        AsyncResult.isFailure(
          navigator.registry.get(
            readGitStatus({
              connection: navigator.connection,
              scope: { projectId, worktreeId: topicId },
            }),
          ),
        ),
      )
      .toBe(true);
    expect(topicEntry(navigator)?.changes).toEqual({
      state: 'available',
      count: 2,
    });
  } finally {
    navigator.stop();
  }
});

function inventoryOutage(failing: boolean) {
  const outage = { failing };
  const navigator = observeNavigator((path) =>
    outage.failing && path.startsWith('/api/inventory')
      ? Promise.resolve(new Response('Unavailable', { status: 503 }))
      : navigatorResponse(path),
  );
  return { navigator, outage };
}

it('keeps the last inventory when a later inventory read fails', async () => {
  const { navigator, outage } = inventoryOutage(false);
  try {
    await expect
      .poll(() => topicEntry(navigator)?.changes.state)
      .toBe('available');
    outage.failing = true;
    await navigator.refresh();
    await idleClientAtoms(navigator.registry);
    expect(navigator.view().projects[0]?.project.available).toBe(true);
    expect(navigator.view().neverRead).toBe(false);
    expect(topicEntry(navigator)).toMatchObject({
      available: true,
      pullRequest: { state: 'available', number: 42 },
    });
  } finally {
    navigator.stop();
  }
});

it('marks a computer whose first inventory read fails, until a read succeeds', async () => {
  const { navigator, outage } = inventoryOutage(true);
  try {
    await expect.poll(() => navigator.view().neverRead).toBe(true);
    expect(navigator.view().projects).toEqual([]);
    outage.failing = false;
    await navigator.refresh();
    await expect.poll(() => navigator.view().neverRead).toBe(false);
    expect(navigator.view().projects).toHaveLength(1);
  } finally {
    navigator.stop();
  }
});

const recentWorktrees = Array.from({ length: 6 }, (_, index) => ({
  id: String(index + 1).repeat(32),
  path: `/code/recent-${index + 1}`,
  branch: `recent-${index + 1}`,
  main: false,
  available: true,
}));

it('reads status and checks when an older checkout is shown', async () => {
  const snapshot = inventory();
  snapshot.projects[0]?.worktrees.push(...recentWorktrees);
  const paths: string[] = [];
  const subject = create(
    (path) => {
      paths.push(path);
      const worktreeId = path.split('/')[3];
      return path.endsWith('/git/status')
        ? Promise.resolve(Response.json({ ...status(path), worktreeId }))
        : navigatorResponse(path, snapshot);
    },
    undefined,
    1000,
    environmentId,
  );
  const list = readWorktreeNavigatorWithSnapshots({
    connections: [subject.connection],
    snapshots: Atom.make([]),
    compact: { selected: undefined },
  });
  const unmount = subject.registry.mount(list);
  const topicStatus = `/api/worktrees/${topicId}/git/status`;
  const topicChecks = `/api/projects/${projectId}/pull-requests/42/checks`;
  try {
    await expect
      .poll(
        () =>
          subject.registry
            .get(list)
            .projects[0]?.entries.find(
              ({ worktreeId }) => worktreeId === topicId,
            )?.pullRequest.state,
      )
      .toBe('available');
    expect(paths.filter((path) => path.endsWith('/git/status')).sort()).toEqual(
      [mainId, ...recentWorktrees.slice(0, 5).map(({ id }) => id)]
        .map((id) => `/api/worktrees/${id}/git/status`)
        .sort(),
    );
    expect(paths).not.toContain(topicChecks);

    const current = subject.registry.get(worktreeNavigatorState);
    subject.registry.set(worktreeNavigatorState, {
      ...current,
      showingAll: { [projectKey]: true },
    });
    await expect
      .poll(() => paths.includes(topicStatus) && paths.includes(topicChecks))
      .toBe(true);
  } finally {
    unmount();
  }
});

it.each([
  [
    'the selected one of a short list',
    {
      selected: {
        kind: 'worktree' as const,
        environmentId,
        worktreeId: topicId,
      },
    },
  ],
  ['every worktree when the list shows them all', undefined],
])(
  'keeps an older worktree’s changes and failed checks in a collapsed project summary: %s',
  async (_, compact) => {
    const snapshot = inventory();
    snapshot.projects[0]?.worktrees.push(...recentWorktrees);
    const subject = create(
      (path) => {
        if (path.endsWith('/checks'))
          return Promise.resolve(
            Response.json({ kind: 'available', number: 42, checks: 'failed' }),
          );
        if (!path.endsWith('/git/status'))
          return navigatorResponse(path, snapshot);
        const worktreeId = path.split('/')[3];
        return Promise.resolve(
          Response.json({
            ...status(path),
            worktreeId,
            changes:
              worktreeId === topicId
                ? [
                    { scope: 'untracked', path: 'notes.md' },
                    { scope: 'untracked', path: 'draft.md' },
                  ]
                : [],
          }),
        );
      },
      undefined,
      1000,
      environmentId,
    );
    subject.registry.set(worktreeNavigatorState, {
      query: '',
      filter: emptyNavigatorFilter,
      expanded: { [projectKey]: false },
      showingAll: {},
    });
    const list = readWorktreeNavigatorWithSnapshots({
      connections: [subject.connection],
      snapshots: Atom.make([]),
      ...(compact ? { compact } : {}),
      summarizeCollapsed: true,
    });
    const unmount = subject.registry.mount(list);
    try {
      await expect
        .poll(() => subject.registry.get(list).groups[0]?.summary)
        .toEqual({ changes: 2, failing: true });
      expect(subject.registry.get(list).groups[0]?.rows).toEqual([]);
    } finally {
      unmount();
    }
  },
);
