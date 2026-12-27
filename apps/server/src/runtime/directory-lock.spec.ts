import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import { Data, Effect, Exit, Scope } from 'effect';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vite-plus/test';
import { acquireDirectoryLock, directoryLockIsHeld } from './directory-lock.ts';

class HeldError extends Data.TaggedError('HeldError') {}

const roots: string[] = [];
const scopes: Scope.Closeable[] = [];

function lockPath(): string {
  const root = mkdtempSync(join(temporaryRoot, 'porcelain-lock-'));
  roots.push(root);
  return join(root, 'server.lock');
}

function takeLock(path: string, waitMs = 0) {
  const scope = Effect.runSync(Scope.make());
  scopes.push(scope);
  return Effect.runPromise(
    acquireDirectoryLock({
      path,
      waitMs,
      pollMs: 5,
      held: () => new HeldError(),
    }).pipe(Scope.provide(scope), Effect.provide(NodeServices.layer)),
  ).then((lock) => ({
    ...lock,
    end: (exit: Exit.Exit<void, string>) =>
      Effect.runPromise(Scope.close(scope, exit)),
  }));
}

const held = (path: string) =>
  Effect.runPromise(
    directoryLockIsHeld(path).pipe(Effect.provide(NodeServices.layer)),
  );

async function lockInAnotherProcess(path: string) {
  const child = spawn(
    process.execPath,
    [
      '--eval',
      `const { DatabaseSync } = require('node:sqlite');
      const database = new DatabaseSync(process.argv[1]);
      database.exec('BEGIN EXCLUSIVE');
      process.stdout.write('locked');
      setInterval(() => database.isOpen, 1000);`,
      `${path}.sqlite`,
    ],
    { stdio: ['ignore', 'pipe', 'inherit'] },
  );
  await once(child.stdout, 'data');
  return async () => {
    const closed = once(child, 'close');
    child.kill('SIGKILL');
    await closed;
  };
}

afterEach(async () => {
  for (const scope of scopes.splice(0))
    await Effect.runPromise(Scope.close(scope, Exit.void));
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

describe('acquireDirectoryLock', () => {
  it('refuses while another process holds the lock, and takes it once that process is killed', async () => {
    const path = lockPath();
    const kill = await lockInAnotherProcess(path);
    try {
      expect(await held(path)).toBe(true);
      await expect(takeLock(path)).rejects.toThrow(HeldError);
    } finally {
      await kill();
    }
    expect(await held(path)).toBe(false);
    await takeLock(path);
    expect(await held(path)).toBe(true);
  });

  it('lets exactly one of several simultaneous owners in', async () => {
    const path = lockPath();
    const outcomes = await Promise.allSettled(
      Array.from({ length: 8 }, () => takeLock(path)),
    );
    expect(
      outcomes.filter((outcome) => outcome.status === 'fulfilled'),
    ).toHaveLength(1);
  });

  it('stays held after someone else checks it', async () => {
    const path = lockPath();
    const lock = await takeLock(path);
    expect(await Promise.all([held(path), held(path)])).toEqual([true, true]);
    await expect(takeLock(path)).rejects.toThrow(HeldError);
    await Effect.runPromise(lock.release);
    expect(await held(path)).toBe(false);
  });

  it('waits for a holder that releases within the wait', async () => {
    const path = lockPath();
    const first = await takeLock(path);
    const second = takeLock(path, 2000);
    await Effect.runPromise(first.release);
    await expect(second).resolves.toBeDefined();
  });

  it('fails instead of starting when the lock file cannot be opened', async () => {
    const path = lockPath();
    mkdirSync(`${path}.sqlite`);
    await expect(takeLock(path)).rejects.toThrow('DirectoryLock.tryLock');
  });

  it('checks an absent lock without creating it', async () => {
    const path = lockPath();
    expect(await held(path)).toBe(false);
    expect(readdirSync(dirname(path))).toEqual([]);
    const lock = await takeLock(path);
    await Effect.runPromise(lock.release);
    expect(readdirSync(dirname(path))).toEqual(['server.lock.sqlite']);
  });
});

describe('witness', () => {
  it('passes to the next owner after a failure, and goes away after a normal release', async () => {
    const path = lockPath();
    const trial = await takeLock(path);
    expect(trial.witness).toBeUndefined();
    await Effect.runPromise(trial.recordWitness('/backup'));
    await trial.end(Exit.fail('trial failed'));
    const recovery = await takeLock(path);
    expect(recovery.witness).toBe('/backup');
    await recovery.end(Exit.void);
    expect((await takeLock(path)).witness).toBeUndefined();
  });
});
