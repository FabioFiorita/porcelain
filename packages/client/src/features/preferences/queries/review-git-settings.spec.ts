import { Effect, Option, Stream } from 'effect';
import { AtomRegistry, Reactivity } from 'effect/reactivity';
import { expect, it } from 'vite-plus/test';
import {
  clientFixtures,
  idleClientAtoms,
} from '../../../../spec/kit/client-fixture.ts';
import { queryKeys } from '../../../shared/api/query-keys.ts';
import type { ReviewGitSettingsView } from '../rules/review-git-settings.ts';
import { saveReviewGitSettings } from '../commands/review-git-settings.ts';
import {
  confirmedReviewGitSettings,
  shownReviewGitSettings,
} from '../rules/review-git-settings.ts';
import { readReviewGitSettingsView } from './review-git-settings.ts';

const create = clientFixtures();
const saved = {
  revision: 1,
  settings: {
    pullStrategy: 'rebase',
    collapseSpecs: true,
    archiveDeleteWorktree: false,
    archiveDeleteLocalBranch: true,
    archiveDeleteRemoteBranch: false,
  },
} as const;

function nextView(
  registry: AtomRegistry.AtomRegistry,
  view: ReturnType<typeof readReviewGitSettingsView>,
  accepts: (value: ReviewGitSettingsView) => boolean,
) {
  return Effect.runPromise(
    AtomRegistry.toStream(registry, view).pipe(
      Stream.filter(accepts),
      Stream.take(1),
      Stream.runHead,
      Effect.map(Option.getOrThrow),
    ),
  );
}

it('keeps each computer’s confirmed settings visible while switching back refreshes them', async () => {
  const held = Promise.withResolvers<Response>();
  const started = Promise.withResolvers<void>();
  let reads = 0;
  const first = create(() => {
    if (++reads === 1) return Promise.resolve(Response.json(saved));
    started.resolve();
    return held.promise;
  });
  const otherSaved = {
    ...saved,
    settings: { ...saved.settings, pullStrategy: 'merge' },
  };
  const other = create(() => Promise.resolve(Response.json(otherSaved)));
  const registry = first.registry;
  const firstView = readReviewGitSettingsView(first.connection);
  const otherView = readReviewGitSettingsView(other.connection);
  const stopFirst = registry.mount(firstView);
  expect(
    await nextView(registry, firstView, (view) => view.kind === 'ready'),
  ).toEqual({ kind: 'ready', ...saved, unreadable: undefined });
  stopFirst();
  await idleClientAtoms(registry);
  first.connection.runtime.runSync(
    Reactivity.invalidate([
      queryKeys.environment(first.connection.environmentId),
    ]),
  );
  await idleClientAtoms(registry);
  expect(reads).toBe(1);
  const stopOther = registry.mount(otherView);
  expect(
    await nextView(registry, otherView, (view) => view.kind === 'ready'),
  ).toEqual({ kind: 'ready', ...otherSaved, unreadable: undefined });
  stopOther();
  await idleClientAtoms(registry);
  const stop = registry.mount(firstView);
  try {
    await started.promise;
    expect(registry.get(firstView)).toEqual({
      kind: 'ready',
      ...saved,
      unreadable: undefined,
    });
    const refreshed = nextView(
      registry,
      firstView,
      (view) => view.kind === 'ready' && view.revision === 2,
    );
    held.resolve(Response.json({ ...saved, revision: 2 }));
    expect(await refreshed).toEqual({
      kind: 'ready',
      ...saved,
      revision: 2,
      unreadable: undefined,
    });
    expect(reads).toBe(2);
  } finally {
    held.resolve(Response.json(saved));
    stop();
  }
});

it('a permission failure disables confirmed settings and a recovery read restores them', async () => {
  let denied = false;
  const subject = create(() =>
    Promise.resolve(
      denied ? new Response(null, { status: 403 }) : Response.json(saved),
    ),
  );
  const registry = subject.registry;
  const view = readReviewGitSettingsView(subject.connection);
  const stop = registry.mount(view);
  try {
    await nextView(registry, view, (value) => value.kind === 'ready');
    denied = true;
    const failed = nextView(
      registry,
      view,
      (value) => value.kind === 'ready' && value.unreadable !== undefined,
    );
    subject.connection.runtime.runSync(
      Reactivity.invalidate([
        queryKeys.environment(subject.connection.environmentId),
      ]),
    );
    const blocked = await failed;
    expect(confirmedReviewGitSettings(blocked)).toBeUndefined();
    expect(blocked).toMatchObject({
      kind: 'ready',
      settings: saved.settings,
    });
    denied = false;
    const recovered = nextView(
      registry,
      view,
      (value) => value.kind === 'ready' && value.unreadable === undefined,
    );
    subject.connection.runtime.runSync(
      Reactivity.invalidate([
        queryKeys.environment(subject.connection.environmentId),
      ]),
    );
    expect(confirmedReviewGitSettings(await recovered)).toEqual(saved.settings);
  } finally {
    stop();
  }
});

it('previews an archive preference without applying it to actions before confirmation', async () => {
  const held = Promise.withResolvers<Response>();
  const { connection, registry } = create((_, init) =>
    init?.method === 'PATCH'
      ? held.promise
      : Promise.resolve(Response.json(saved)),
  );
  const view = readReviewGitSettingsView(connection);
  const save = saveReviewGitSettings(connection);
  const stop = registry.mount(view);
  const release = registry.mount(save);
  try {
    await nextView(registry, view, (value) => value.kind === 'ready');
    registry.set(save, { archiveDeleteRemoteBranch: true });
    await expect
      .poll(
        () =>
          shownReviewGitSettings(registry.get(view))?.archiveDeleteRemoteBranch,
      )
      .toBe(true);
    expect(confirmedReviewGitSettings(registry.get(view))).toEqual(
      saved.settings,
    );
    held.resolve(new Response(null, { status: 403 }));
    await expect
      .poll(() => registry.get(save))
      .toMatchObject({ _tag: 'Failure', waiting: false });
    await expect
      .poll(() => shownReviewGitSettings(registry.get(view)))
      .toEqual(saved.settings);
  } finally {
    held.resolve(Response.json(saved));
    release();
    stop();
  }
});
