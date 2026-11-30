import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { existsSync } from 'node:fs';
import { request } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { NodeServices } from '@effect/platform-node';
import {
  Cause,
  Clock,
  Deferred,
  Effect,
  Exit,
  Fiber,
  FileSystem,
  Layer,
  Scope,
} from 'effect';
import { HttpRouter, HttpServerResponse } from 'effect/http';
import {
  mkdir,
  copyFile,
  mkdtemp,
  realpath,
  rm,
  stat,
  symlink,
  writeFile,
  readFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import { readServerSettings } from '../../src/config/server-settings.ts';
import { createHttpListener } from '../../src/http/server-factory.ts';
import {
  ServerComponents,
  openServerResources,
} from '../../src/runtime/server-resources.ts';
import { startApplication } from '../../src/runtime/start-application.ts';
import { quietLanDisclosure } from '../fakes/quiet-lan-disclosure.ts';
import { occupyPort } from './http.ts';

async function prepareTrial(root: string, data: string, port: number) {
  const packageRoot = join(
    root,
    'runtime/node_modules/@fabiofiorita/porcelain',
  );
  const journal = join(root, 'update.json');
  await Promise.all([
    mkdir(data, { mode: 0o700 }),
    mkdir(packageRoot, { recursive: true }),
    mkdir(join(root, 'runtime.previous')),
    writeFile(join(root, 'installed.json'), '{"version":"2.0.0"}'),
    writeFile(
      join(root, 'config.json'),
      JSON.stringify({ dataDirectory: data, port }),
    ),
    writeFile(
      journal,
      JSON.stringify({
        installed: { version: '1.0.0' },
        backup: join(root, 'backup'),
        target: '2.0.0',
      }),
    ),
  ]);
  const databaseFile = join(data, 'inventory.sqlite');
  const backup = join(root, 'backup');
  await mkdir(backup);
  const database = new DatabaseSync(databaseFile);
  try {
    database.exec(
      "CREATE TABLE porcelain_migrations (migration_id INTEGER PRIMARY KEY, name TEXT NOT NULL); INSERT INTO porcelain_migrations VALUES (20, 'draft_comments')",
    );
  } finally {
    database.close();
  }
  await copyFile(databaseFile, join(backup, 'inventory.sqlite'));
  await symlink(journal, join(data, 'service-update.json'));
  const entered = Deferred.makeUnsafe<void>();
  const resume = Deferred.makeUnsafe<void>();
  return {
    journal,
    entered,
    resume,
    databaseFile,
    identity: { packageRoot, version: '2.0.0' },
    files: (fs: FileSystem.FileSystem): FileSystem.FileSystem => ({
      ...fs,
      rename: (from, to) =>
        to === journal
          ? Deferred.succeed(entered, undefined).pipe(
              Effect.andThen(Deferred.await(resume)),
              Effect.andThen(fs.rename(from, to)),
            )
          : fs.rename(from, to),
    }),
  };
}

export async function applicationStartFixture({
  ownerFails = false,
  pauseAtJob = false,
  holdTrial = false,
  port = 0,
} = {}) {
  const root = await realpath(
    await mkdtemp(join(temporaryRoot, 'porcelain-start-')),
  );
  const settings = readServerSettings({
    dataDirectory: join(root, 'data'),
    projectHome: root,
    port,
  });
  const trial = holdTrial
    ? await prepareTrial(root, settings.dataDirectory, port)
    : undefined;
  const events: string[] = [];
  const started = Deferred.makeUnsafe<void>();
  const release = Deferred.makeUnsafe<void>();
  const startupEntered = Deferred.makeUnsafe<void>();
  const options = {
    logger: { failure: () => undefined },
    websocketMaxBytes: settings.limits.liveUpdates.messageBytes,
    closeGrace: settings.limits.listeners.closeGrace,
  };
  const network = createHttpListener({
    ...options,
    principal: undefined,
    application: Layer.mergeAll(
      HttpRouter.add('GET', '/', HttpServerResponse.text('network')),
      HttpRouter.add('POST', '/write', HttpServerResponse.text('accepted')),
    ),
  });
  const owner = createHttpListener({
    ...options,
    principal: { kind: 'owner' },
    application: Layer.mergeAll(
      HttpRouter.add('GET', '/', HttpServerResponse.text('owner')),
      ownerFails
        ? Layer.effectDiscard(Effect.die(new Error('Owner routes failed')))
        : Layer.empty,
    ),
  });
  const scope = Effect.runSync(Scope.make());
  const startup = startApplication(settings, {
    clock: Effect.runSync(Clock.Clock),
    serviceRuntime: trial?.identity,
    ownerProbe: { probe: () => Effect.succeed({ kind: 'absent' as const }) },
    openServer: () =>
      openServerResources(
        Layer.effect(
          ServerComponents,
          Effect.gen(function* () {
            if (trial !== undefined) {
              const database = new DatabaseSync(trial.databaseFile);
              yield* Effect.addFinalizer(() =>
                Effect.sync(() => database.close()),
              );
              database.exec(
                "INSERT INTO porcelain_migrations VALUES (21, 'walkthrough_decisions')",
              );
              events.push('trial migrated');
            }
            yield* Effect.addFinalizer(() =>
              Effect.sync(() => {
                events.push('persistence');
              }),
            );
            yield* Effect.addFinalizer(() =>
              Effect.sync(() => {
                events.push('components');
              }),
            );
            return {
              network,
              owner,
              lanDisclosure: quietLanDisclosure,
              jobs: [
                {
                  start: () =>
                    Effect.gen(function* () {
                      events.push('job-started');
                      if (pauseAtJob) {
                        yield* Deferred.succeed(startupEntered, undefined);
                        return yield* Effect.never;
                      }
                    }),
                  stop: () =>
                    Effect.gen(function* () {
                      events.push('job-stopping');
                      yield* Deferred.succeed(started, undefined);
                      yield* Deferred.await(release);
                      events.push('job-stopped');
                    }),
                },
              ],
              close: () => Effect.void,
            };
          }),
        ),
      ),
  });
  const start = Effect.gen(function* () {
    if (trial === undefined) return yield* startup;
    const fs = yield* FileSystem.FileSystem;
    return yield* startup.pipe(
      Effect.provideService(FileSystem.FileSystem, trial.files(fs)),
    );
  }).pipe(Scope.provide(scope), Effect.provide(NodeServices.layer));
  return {
    start,
    root,
    network,
    owner,
    events,
    started,
    release,
    startupEntered,
    trial,
    cleanup: async () => {
      if (trial !== undefined) Deferred.doneUnsafe(trial.resume, Effect.void);
      Deferred.doneUnsafe(release, Effect.void);
      await Effect.runPromiseExit(Scope.close(scope, Exit.void));
      await rm(root, { recursive: true, force: true });
    },
  };
}

async function readOwnerSocket(socketPath: string) {
  return await new Promise<{ status: number | undefined; body: string }>(
    (resolve, reject) => {
      const sending = request(
        { socketPath: socketPath, path: '/' },
        (response) => {
          let body = '';
          response.on('data', (chunk: Buffer) => {
            body += chunk.toString();
          });
          response.once('end', () =>
            resolve({ status: response.statusCode, body }),
          );
        },
      );
      sending.once('error', reject);
      sending.end();
    },
  );
}

export async function closeStartedApplication() {
  const running = await applicationStartFixture();
  try {
    const application = await Effect.runPromise(running.start);
    const networkBody = await (await fetch(application.address)).text();
    const { body: ownerBody } = await readOwnerSocket(application.socketPath);
    const ownerMode = (await stat(application.socketPath)).mode & 0o777;
    const first = Effect.runFork(application.close());
    await Effect.runPromise(Deferred.await(running.started));
    const second = Effect.runFork(application.close());
    const duringDrain = {
      firstPending: first.pollUnsafe() === undefined,
      secondPending: second.pollUnsafe() === undefined,
      networkListening: running.network.server.listening,
      ownerListening: running.owner.server.listening,
      events: [...running.events],
    };
    Deferred.doneUnsafe(running.release, Effect.void);
    await Effect.runPromise(
      Effect.all([Fiber.join(first), Fiber.join(second)]),
    );
    await Effect.runPromise(application.close());
    return {
      networkBody,
      ownerBody,
      ownerMode,
      duringDrain,
      events: [...running.events],
      locked: existsSync(join(running.root, 'data', 'server.lock')),
    };
  } finally {
    await running.cleanup();
  }
}

export async function failOwnerStartup() {
  const running = await applicationStartFixture({ ownerFails: true });
  Deferred.doneUnsafe(running.release, Effect.void);
  try {
    const exit = await Effect.runPromiseExit(running.start);
    const error = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined;
    return {
      failure: error instanceof Error ? error.message : undefined,
      networkListening: running.network.server.listening,
      ownerListening: running.owner.server.listening,
      events: [...running.events],
      locked: existsSync(join(running.root, 'data', 'server.lock')),
    };
  } finally {
    await running.cleanup();
  }
}

export async function interruptApplicationStartup() {
  const running = await applicationStartFixture({ pauseAtJob: true });
  Deferred.doneUnsafe(running.release, Effect.void);
  try {
    const fiber = Effect.runFork(running.start);
    await Effect.runPromise(Deferred.await(running.startupEntered));
    await Effect.runPromise(Fiber.interrupt(fiber));
    const exit = await Effect.runPromise(Fiber.await(fiber));
    return {
      interrupted: Exit.hasInterrupts(exit),
      networkListening: running.network.server.listening,
      ownerListening: running.owner.server.listening,
      events: [...running.events],
      locked: existsSync(join(running.root, 'data', 'server.lock')),
    };
  } finally {
    await running.cleanup();
  }
}

export async function checkTrialAdmission() {
  const running = await applicationStartFixture({ holdTrial: true });
  const trial = running.trial;
  if (trial === undefined) throw new Error('Missing trial fixture');
  const startup = Effect.runFork(running.start);
  try {
    const phase = await Effect.runPromise(
      Effect.raceFirst(
        Deferred.await(trial.entered).pipe(Effect.as('committing')),
        Fiber.join(startup).pipe(Effect.as('already serving')),
      ),
    );
    if (phase === 'already serving') return { phase };
    const network = running.network.server.address();
    const owner = running.owner.server.address();
    if (
      network === null ||
      typeof network === 'string' ||
      typeof owner !== 'string'
    )
      throw new Error('Missing trial listeners');
    const write = () =>
      fetch(`http://127.0.0.1:${network.port}/write`, { method: 'POST' });
    const before = {
      write: (await write()).status,
      owner: (await readOwnerSocket(owner)).status,
      jobs: [...running.events],
      journal: JSON.parse(await readFile(trial.journal, 'utf8')) as unknown,
    };
    Deferred.doneUnsafe(trial.resume, Effect.void);
    await Effect.runPromise(Fiber.join(startup));
    const response = await write();
    return {
      phase,
      before,
      after: {
        write: response.status,
        body: await response.text(),
        owner: (await readOwnerSocket(owner)).status,
        jobs: [...running.events],
        journal: JSON.parse(await readFile(trial.journal, 'utf8')) as unknown,
      },
    };
  } finally {
    await Effect.runPromise(Fiber.interrupt(startup));
    await running.cleanup();
  }
}

export async function failTrialBind() {
  const occupied = await occupyPort();
  try {
    const address = occupied.server.address();
    if (address === null || typeof address === 'string')
      throw new Error('Missing occupied port');
    const running = await applicationStartFixture({
      holdTrial: true,
      port: address.port,
    });
    try {
      const exit = await Effect.runPromiseExit(running.start);
      const database = new DatabaseSync(
        join(running.root, 'data', 'inventory.sqlite'),
        { readOnly: true },
      );
      try {
        return {
          failed: Exit.isFailure(exit),
          migrated: running.events.includes('trial migrated'),
          previous: database
            .prepare(
              'SELECT migration_id FROM porcelain_migrations ORDER BY migration_id',
            )
            .all(),
          occupied: occupied.server.listening,
          locked: existsSync(join(running.root, 'data', 'server.lock')),
        };
      } finally {
        database.close();
      }
    } finally {
      await running.cleanup();
    }
  } finally {
    await occupied.close();
  }
}
