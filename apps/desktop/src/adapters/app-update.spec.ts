import { expect, it } from '@effect/vitest';
import type { DesktopAppUpdateState } from '@porcelain/contracts/desktop';
import { Deferred, Effect, Fiber } from 'effect';
import { openAppUpdate, type Updater } from './app-update.ts';

const version = '0.66.0';
const newer = { isUpdateAvailable: true, updateInfo: { version } };

function release() {
  const errors: ((error: Error) => void)[] = [];
  const calls = { checks: 0, downloads: 0 };
  const answers = {
    check: (): ReturnType<Updater['checkForUpdates']> => Promise.resolve(newer),
    download: Promise.withResolvers<unknown>(),
  };
  const fail = (error: Error) => {
    for (const listener of errors) listener(error);
  };
  const updater: Updater = {
    checkForUpdates: () => {
      calls.checks += 1;
      return answers.check().catch((error: unknown) => {
        if (error instanceof Error) fail(error);
        throw error;
      });
    },
    downloadUpdate: () => {
      calls.downloads += 1;
      return answers.download.promise;
    },
    on: (_event, listener) => errors.push(listener),
  };
  const states: DesktopAppUpdateState[] = [];
  const settled = Deferred.makeUnsafe<void>();
  const update = openAppUpdate(updater, (state) => {
    states.push(state);
    if (state.status === 'ready') Deferred.doneUnsafe(settled, Effect.void);
  });
  return {
    answers,
    calls,
    fail,
    states,
    update,
    ready: Deferred.await(settled),
  };
}

const offline = () => Promise.reject(new Error('Feed offline'));

it.effect(
  'downloads the release a check finds, once, and waits for a restart',
  () =>
    Effect.gen(function* () {
      const { answers, calls, states, update, ready } = release();
      yield* update.check();
      yield* update.check();
      yield* update.refresh();
      expect(update.read()).toEqual({ status: 'downloading', version });
      answers.download.resolve([]);
      yield* ready;
      yield* update.check();
      yield* update.refresh();
      expect(states).toEqual([
        { status: 'checking' },
        { status: 'downloading', version },
        { status: 'ready', version },
      ]);
      expect(calls).toEqual({ checks: 1, downloads: 1 });
    }),
);

it.effect(
  'keeps a finished download ready when the restart is called off',
  () =>
    Effect.gen(function* () {
      const { answers, states, update, ready } = release();
      expect(
        (yield* Effect.flip(update.install(Effect.succeed(true)))).message,
      ).toBe('No app update is ready to install');
      yield* update.check();
      answers.download.resolve([]);
      yield* ready;
      const kept = yield* Effect.flip(update.install(Effect.succeed(false)));
      expect(kept.message).toBe(
        'Porcelain did not restart. The update is still ready.',
      );
      yield* update.install(Effect.succeed(true));
      expect(states.slice(2)).toEqual([
        { status: 'ready', version },
        { status: 'installing', version },
        { status: 'ready', version },
        { status: 'installing', version },
      ]);
    }),
);

it.effect(
  'says why a check or a download failed, and a later check recovers',
  () =>
    Effect.gen(function* () {
      const { answers, calls, fail, update, ready } = release();
      answers.check = offline;
      yield* update.check();
      expect(update.read()).toEqual({
        status: 'error',
        message: 'Feed offline',
      });
      answers.check = () => Promise.resolve(newer);
      yield* update.check();
      const broken = yield* Effect.forkChild(
        Effect.tryPromise(() => answers.download.promise).pipe(Effect.ignore),
      );
      answers.download.reject(new Error('Download offline'));
      yield* Fiber.join(broken);
      yield* Effect.yieldNow;
      expect(update.read()).toEqual({
        status: 'error',
        message: 'Download offline',
      });
      answers.download = Promise.withResolvers<unknown>();
      yield* update.check();
      answers.download.resolve([]);
      yield* ready;
      expect(calls).toEqual({ checks: 3, downloads: 2 });
      fail(new Error('Code signature did not match'));
      expect(update.read()).toEqual({
        status: 'error',
        message: 'Code signature did not match',
      });
    }),
);

it.effect('a background check that fails says nothing', () =>
  Effect.gen(function* () {
    const { answers, states, update } = release();
    answers.check = offline;
    yield* update.refresh();
    expect(states).toEqual([]);
    answers.check = () => Promise.resolve(newer);
    yield* update.refresh();
    expect(states).toEqual([{ status: 'downloading', version }]);
  }),
);

it.effect('a local build has no updates to check or install', () =>
  Effect.gen(function* () {
    const update = openAppUpdate(undefined, () => undefined);
    yield* update.check();
    yield* update.refresh();
    expect(update.read()).toEqual({ status: 'unavailable' });
    yield* Effect.flip(update.install(Effect.succeed(true)));
  }),
);
