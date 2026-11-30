import {
  createMemoryHistory,
  createRouter,
  RouterContextProvider,
  RouterProvider,
} from '@tanstack/react-router';
import { routeTree } from '@/routeTree.gen';
import { pairingLink } from '@porcelain/contracts/access';
import { useElement } from '../../src/shared/hooks/use-element';
import { getHotkeyManager } from '@tanstack/react-hotkeys';
import { SHORTCUTS } from '@/shared/workspace/shortcuts';
import { AtomRegistry } from 'effect/reactivity';
import { Suspense, useState, type ComponentProps, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test as base } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import '@/app.css';
import { AppProviders } from '@/app/app-providers';
import { PairedShell } from '@/app/paired-shell';
import { ConnectedWorkspace } from '@/app/connected-workspace';
import {
  pairBrowser,
  restoreSession,
  accessSession,
  applicationRuntime,
} from '@/features/access/index';
import {
  ReviewsGitSettings,
  ThemeProvider,
} from '@/features/preferences/index';
import {
  MergePullRequest,
  MergePullRequestDialog,
  ProjectNavigator,
  useInventory,
} from '@/features/projects/index';
import { WorkspaceReview as ReviewWorkspace } from '@/app/workspace-review';
import { setFilePreference } from '@porcelain/client/projects';
import type { RemoteConnection } from '@porcelain/client/access';
import type { Connection } from '@/shared/workspace/connection';
import type { WorkspaceSearch } from '@/shared/workspace/search';
import {
  createFailures,
  failureMessage,
  type Failures,
} from '../kit/failures.ts';
import type { BrowserFailure, ServerName } from '../kit/protocol.ts';
import { serverReaders } from '../kit/readers.ts';
import {
  agentOn,
  projectHomeOn,
  sampleRepository,
  type SampleRepository,
} from '../kit/shapes.ts';
import { createPierreCodeView } from './pierre-code-view.ts';
import { createPierreEditor } from './pierre-editor.ts';
import {
  createMixedPierrePanes,
  observePierreWorkers,
} from './pierre-workers.tsx';
import { refChips } from './ref-chips.ts';
import { reviewLayout } from './review-layout.ts';
import { host } from './commands.ts';
import { createFetchGate, live } from './network.ts';

export { expect };
export { expectInputFocus } from './focus.ts';
export { withoutRandomUUID } from './insecure-origin.ts';
export {
  profileMarkdownAutosave,
  readClipboard,
  replaceEditorContent,
} from './commands.ts';

export type Repo = SampleRepository;
export type { Agent } from '../kit/shapes.ts';
export type Render = {
  whenLiveConnected: () => Promise<void>;
  pinFile: (projectId: string, path: string) => Promise<void>;
  preferences: () => Promise<typeof page>;
  workspace: () => Promise<typeof page>;
  selection: () => Promise<typeof page>;
  route: (
    path: string,
    options?: { unpaired?: boolean },
  ) => Promise<{
    page: typeof page;
    navigate: (path: string) => Promise<void>;
    back: () => Promise<void>;
    forward: () => Promise<void>;
    holdNavigationTo: (path: string) => () => void;
    whenRendered: (path: string) => Promise<void>;
    pair: () => Promise<void>;
    location: () => string;
    title: () => string;
    pendingDestination: () => string | null;
  }>;
  navigator: (options?: {
    remotes: readonly RemoteConnection[];
  }) => Promise<typeof page>;
  mergePullRequest: (
    pull: ComponentProps<typeof MergePullRequest>['pull'],
  ) => Promise<typeof page>;
};

type WatchedFailures = Failures & { reported: () => Promise<string[]> };

const observed: BrowserFailure[] = [];
let running: WatchedFailures | undefined;
let watching = false;

function describeValue(value: unknown): string {
  if (value instanceof Error) return value.message;
  return typeof value === 'string' ? value : JSON.stringify(value);
}

const resizeObserverNotice =
  'ResizeObserver loop completed with undelivered notifications.';

function observe(failure: BrowserFailure) {
  if (watching && failure.message !== resizeObserverNotice)
    observed.push(failure);
}

const reportError = console.error.bind(console);
console.error = (...values: unknown[]) => {
  observe({
    kind: 'console error',
    message: values.map(describeValue).join(' '),
  });
  reportError(...values);
};
window.addEventListener('error', (event) =>
  observe({
    kind: 'uncaught error',
    message: event.error === null ? event.message : describeValue(event.error),
  }),
);
window.addEventListener('unhandledrejection', (event) =>
  observe({
    kind: 'unhandled rejection',
    message: describeValue(event.reason),
  }),
);

export function runningFailures(): WatchedFailures {
  if (running === undefined)
    throw new Error(
      'The automatic failures fixture watches every test; none is running.',
    );
  return running;
}

function readersOf(server: ServerName) {
  return serverReaders({
    read: (request) => host.porcelainRead({ ...request, server }),
    hits: () => host.porcelainHits(server),
  });
}

function Providers({
  registry,
  children,
}: {
  registry: AtomRegistry.AtomRegistry;
  children: ReactNode;
}) {
  return (
    <AppProviders registry={registry}>
      <ThemeProvider>
        <PairedShell>
          <Suspense>{children}</Suspense>
        </PairedShell>
      </ThemeProvider>
    </AppProviders>
  );
}

function Workspace({ connection }: { connection: Connection }) {
  const inventory = useInventory(connection);
  const [search, setSearch] = useState<WorkspaceSearch>({});
  const trigger = useElement<HTMLButtonElement>();
  const project = inventory.projects[0];
  const worktree = project?.worktrees.find((entry) => entry.main);
  if (project === undefined || worktree === undefined) return null;
  return (
    <div className="flex h-svh min-h-0 w-full flex-col">
      <ReviewWorkspace
        worktree={worktree}
        projectId={project.id}
        context={{ connection }}
        search={search}
        onSearch={(update) =>
          setSearch((previous) => ({ ...previous, ...update }))
        }
        navigationTrigger={trigger}
      />
    </div>
  );
}

function Preferences() {
  const [visible, setVisible] = useState(true);
  return (
    <div className="flex w-full min-w-0 flex-col">
      <button type="button" onClick={() => setVisible(!visible)}>
        {visible ? 'Hide preferences' : 'Show preferences'}
      </button>
      {visible && <ReviewsGitSettings />}
    </div>
  );
}

function Navigator({
  remotes,
}: {
  remotes: readonly RemoteConnection[] | undefined;
}) {
  return (
    <ProjectNavigator
      remotes={remotes}
      selected={undefined}
      onSelect={() => {}}
      onOpenPullRequest={() => {}}
      onOpenProject={() => {}}
      onOpenSettings={() => {}}
      onManageComputers={() => {}}
      onOpenShortcuts={() => {}}
    />
  );
}

async function pairedConnection(
  registry: AtomRegistry.AtomRegistry,
): Promise<Connection> {
  const issued = await host.porcelainPairingLink('Journey browser', 'this');
  await pairBrowser(
    registry,
    { code: issued.code, environmentId: issued.environmentId },
    new AbortController().signal,
  );
  const { connection } = accessSession.state.value;
  if (!(await restoreSession(registry)) || connection === null)
    throw new Error('Pairing left no session the paired routes restore.');
  return connection;
}

async function mount(
  view: (connection: Connection) => ReactNode,
  route?: { path: string; unpaired: boolean },
) {
  const registry = AtomRegistry.make();
  const connection = route?.unpaired
    ? undefined
    : await pairedConnection(registry);
  const router = createRouter({
    routeTree,
    context: { registry },
    history: createMemoryHistory({ initialEntries: [route?.path ?? '/'] }),
    defaultPreload: false,
  });
  const element = document.createElement('div');
  document.body.append(element);
  const root = createRoot(element);
  root.render(
    route ? (
      <AppProviders registry={registry}>
        <RouterProvider router={router} />
      </AppProviders>
    ) : (
      <RouterContextProvider router={router}>
        <Providers registry={registry}>
          {connection && view(connection)}
        </Providers>
      </RouterContextProvider>
    ),
  );
  return {
    router,
    pinFile: (projectId: string, path: string) => {
      if (!connection)
        throw new Error('File preferences need a paired session.');
      const atom = setFilePreference({ connection, projectId });
      const dispose = registry.mount(atom);
      registry.set(atom, {
        path,
        flag: 'pinned',
        value: true,
      });
      return connection.runtime
        .runPromise(
          AtomRegistry.getResult(registry, atom, { suspendOnWaiting: true }),
        )
        .then(() => undefined)
        .finally(dispose);
    },
    unmount: async () => {
      watching = false;
      root.unmount();
      element.remove();
      await applicationRuntime.runPromise(accessSession.clear());
      registry.dispose();
      localStorage.clear();
      sessionStorage.clear();
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search,
      );
    },
  };
}

export const test = base
  .extend('sample', (): 'git-interruption' | undefined => undefined)
  .extend('world', async ({ task, sample }, { onCleanup }) => {
    await host.porcelainStart(sample);
    onCleanup(async () => {
      const stopped = await host.porcelainStop(task.name);
      if (stopped.length > 0)
        throw new Error(
          `The disposable servers did not stop: ${stopped.join('; ')}`,
        );
    });
    return host;
  })
  .extend(
    'failures',
    { auto: true },
    ({ task, world: _world }, { onCleanup }) => {
      observed.length = 0;
      watching = true;
      const failures = createFailures();
      const reported = async () =>
        failures.unexpected([...observed], await host.porcelainHits('this'));
      const watched: WatchedFailures = { ...failures, reported };
      running = watched;
      onCleanup(async () => {
        running = undefined;
        const unexpected = await reported();
        if (unexpected.length > 0)
          throw new Error(failureMessage(task.name, unexpected));
      });
      return watched;
    },
  )
  .extend('tabShortcuts', () => {
    const manager = getHotkeyManager();
    const keys = [
      SHORTCUTS.nextTab,
      SHORTCUTS.previousTab,
      SHORTCUTS.closeTab,
      SHORTCUTS.openToSide,
    ];
    return {
      registered: (selected: readonly string[] = keys) =>
        [...manager.registrations.state.values()]
          .filter((entry) => selected.some((key) => key === entry.hotkey))
          .map((entry) => [entry.hotkey, entry.options.conflictBehavior])
          .toSorted((left, right) =>
            String(left[0]) < String(right[0])
              ? -1
              : String(left[0]) > String(right[0])
                ? 1
                : 0,
          ),
      async registerDuplicate() {
        const close = [...manager.registrations.state.values()].find(
          (entry) => entry.hotkey === SHORTCUTS.closeTab,
        );
        if (!close)
          throw new Error('The workspace did not register its close shortcut');
        manager
          .register(SHORTCUTS.closeTab, () => {}, close.options)
          .unregister();
      },
    };
  })
  .extend('server', ({ world: _world }) => ({
    ...readersOf('this'),
    gitStatusReadWorktrees: async () => {
      const [inventory, hits] = await Promise.all([
        readersOf('this').inventory(),
        host.porcelainHits('this'),
      ]);
      return inventory.projects.flatMap((project) =>
        project.worktrees
          .filter((worktree) =>
            hits.some(
              (hit) =>
                !hit.kit &&
                hit.method === 'GET' &&
                hit.path === `/api/worktrees/${worktree.id}/git/status`,
            ),
          )
          .map(({ path, branch }) => ({ path, branch })),
      );
    },
  }))
  .extend('repo', async ({ world: _world, failures }) =>
    sampleRepository(
      (step) => {
        if (step.kind === 'service-update-fixture' && step.state === 'error')
          failures.response('GET /api/service/update', 500);
        return host.porcelainRepo(step, 'this');
      },
      await host.porcelainFixture('this'),
    ),
  )
  .extend('remote', ({ world: _world }) => ({
    rename: (name: string) =>
      host.porcelainRepo({ kind: 'environment-name-fixture', name }, 'remote'),
    pairingLink: async () => {
      const grant = await host.porcelainPairingLink('Review device', 'remote');
      return pairingLink({
        addresses: [grant.address],
        code: grant.code,
        environmentId: grant.environmentId,
      });
    },
  }))
  .extend('agent', ({ world: _world }) =>
    agentOn((step) => host.porcelainRepo(step, 'this')),
  )
  .extend('projectHome', ({ world: _world }) =>
    projectHomeOn((step) => host.porcelainProjectHome(step, 'this')),
  )
  .extend('codingTool', ({ world: _world }) => ({
    install: () => host.porcelainCodingTool(),
    codexEffort: (supportsHigh: boolean) =>
      host.porcelainCodexEffort(supportsHigh),
  }))
  .extend('render', async ({ world: _world }, { onCleanup }) => {
    let unmount: (() => Promise<void>) | undefined;
    const subscriptions = new Set<() => void>();
    let pinFile: Render['pinFile'] | undefined;
    onCleanup(async () => {
      for (const unsubscribe of subscriptions) unsubscribe();
      await unmount?.();
    });
    const show = async (view: (connection: Connection) => ReactNode) => {
      if (unmount !== undefined)
        throw new Error('A test renders one feature once.');
      const mounted = await mount(view);
      unmount = mounted.unmount;
      pinFile = mounted.pinFile;
    };
    const render: Render = {
      async whenLiveConnected() {
        await expect
          .poll(
            () => accessSession.state.value.connection?.liveUpdates.state.value,
          )
          .toBe('connected');
      },
      pinFile(projectId, path) {
        if (!pinFile) throw new Error('Render a paired surface first.');
        return pinFile(projectId, path);
      },
      async preferences() {
        await show(() => <Preferences />);
        return page;
      },
      async selection() {
        await show(() => <ConnectedWorkspace />);
        return page;
      },
      async route(path, options) {
        if (unmount !== undefined)
          throw new Error('A test renders one feature once.');
        const mounted = await mount(() => null, {
          path,
          unpaired: options?.unpaired === true,
        });
        unmount = mounted.unmount;
        pinFile = mounted.pinFile;
        await mounted.router.load();
        return {
          page,
          navigate: async (path) => {
            mounted.router.history.push(path);
            await mounted.router.load();
          },
          back: async () => {
            mounted.router.history.back();
            await mounted.router.load();
          },
          forward: async () => {
            mounted.router.history.forward();
            await mounted.router.load();
          },
          holdNavigationTo: (path) => {
            const held = Promise.withResolvers<boolean>();
            const unblock = mounted.router.history.block({
              enableBeforeUnload: false,
              blockerFn: ({ nextLocation }) =>
                nextLocation.pathname === path ? held.promise : false,
            });
            const stop = () => {
              unblock();
              held.resolve(true);
            };
            subscriptions.add(stop);
            return () => {
              unblock();
              held.resolve(false);
              subscriptions.delete(stop);
            };
          },
          whenRendered: (path) =>
            new Promise<void>((resolve) => {
              const unsubscribe = mounted.router.subscribe(
                'onRendered',
                ({ toLocation }) => {
                  if (toLocation.href !== path) return;
                  unsubscribe();
                  subscriptions.delete(unsubscribe);
                  resolve();
                },
              );
              subscriptions.add(unsubscribe);
            }),
          pair: async () => {
            const grant = await host.porcelainPairingLink(
              'Durable review reader',
              'this',
            );
            const fragment = new URL(
              pairingLink({
                addresses: [''],
                code: grant.code,
                environmentId: grant.environmentId,
              }),
              window.location.origin,
            ).hash;
            window.history.replaceState(
              window.history.state,
              '',
              window.location.pathname + window.location.search + fragment,
            );
            await mounted.router.invalidate({ sync: true });
          },
          location: () => mounted.router.state.resolvedLocation?.href ?? '',
          title: () => document.title,
          pendingDestination: () =>
            sessionStorage.getItem('porcelain.pairing.destination'),
        };
      },
      async workspace() {
        await show((connection) => <Workspace connection={connection} />);
        await expect
          .element(
            page.getByRole('region', { name: 'Review content', exact: true }),
          )
          .toBeVisible();
        return page;
      },
      async navigator(options) {
        await show(() => <Navigator remotes={options?.remotes} />);
        await expect
          .element(
            page.getByRole('navigation', {
              name: 'Projects and worktrees',
              exact: true,
            }),
          )
          .toBeVisible();
        return page;
      },
      async mergePullRequest(pull) {
        await show((connection) => (
          <>
            <MergePullRequest
              context={{ connection }}
              projectId="merge-fixture"
              pull={pull}
            />
            <MergePullRequestDialog />
          </>
        ));
        return page;
      },
    };
    return render;
  })
  .extend('workspace', async ({ render, repo }) => {
    const workspace = await render.workspace();
    await expect
      .element(
        workspace.getByRole('button', {
          name: `Mark ${repo.readme.path} as reviewed`,
          exact: true,
        }),
      )
      .toBeVisible();
    return workspace;
  })
  .extend('navigator', ({ render }) => render.navigator())
  .extend('pierreCodeView', ({ world: _world }, { onCleanup }) => {
    const viewer = createPierreCodeView();
    onCleanup(() => viewer.dispose());
    return viewer;
  })
  .extend('pierreEditor', ({ world: _world }, { onCleanup }) => {
    const editor = createPierreEditor();
    onCleanup(() => editor.dispose());
    return editor;
  })
  .extend('pierreWorkers', ({ world: _world }, { onCleanup }) => {
    const workers = observePierreWorkers();
    onCleanup(() => workers.dispose());
    return workers;
  })
  .extend('pierrePanes', ({ pierreWorkers: _workers }, { onCleanup }) => {
    const panes = createMixedPierrePanes();
    onCleanup(() => panes.dispose());
    return panes;
  })
  .extend('refChips', () => refChips)
  .extend('reviewLayout', () => reviewLayout)
  .extend('collectGarbage', () => () => host.porcelainCollectGarbage())
  .extend('fetchGate', ({ repo }, { onCleanup }) => {
    const gate = createFetchGate(repo.readme.path);
    onCleanup(() => gate.restore());
    return gate;
  })
  .extend('live', ({ world: _world }, { onCleanup }) => {
    onCleanup(() => live.restore());
    return live;
  });

export const gitInterruptionTest = test.extend('sample', () =>
  'git-interruption' as const);

export const conversationFixture = host.porcelainWalkthroughConversations;
export const blocksFixture = host.porcelainWalkthroughBlocks;
