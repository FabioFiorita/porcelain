import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vite-plus/test';
import { LIMITS } from '../config/limits.ts';
import { ownerSocketPath } from '../config/owner-socket-settings.ts';
import { openInPorcelain } from './open-command.ts';

const projectId = '00000000-0000-4000-8000-000000000001';
const worktreeId = 'a'.repeat(LIMITS.projects.worktreeIds.length);
const owned: { directory: string; server: Server | undefined }[] = [];
afterEach(async () => {
  for (const { directory, server } of owned.splice(0)) {
    if (server !== undefined) {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
    await rm(directory, { recursive: true, force: true });
  }
});

async function porcelain(running: boolean) {
  const directory = await mkdtemp(join(temporaryRoot, 'pc-open-'));
  const worktree = join(directory, 'widgets');
  await mkdir(join(worktree, 'src'), { recursive: true });
  const asked: URLSearchParams[] = [];
  const server = running
    ? createServer((request, response) => {
        const url = new URL(request.url ?? '/', 'http://owner.invalid');
        response.setHeader('content-type', 'application/json');
        if (url.pathname === '/status') {
          response.end(
            JSON.stringify({
              address: 'http://0.0.0.0:4173',
              dataDirectory: directory,
              pid: 1,
            }),
          );
          return;
        }
        asked.push(url.searchParams);
        const pull = url.searchParams.get('pullRequest');
        if (pull?.includes('/example/widgets/') === true)
          response.end(
            JSON.stringify({ projectId, worktreeId, pullRequest: 42 }),
          );
        else if (pull === null)
          response.end(JSON.stringify({ projectId, worktreeId }));
        else {
          response.statusCode = 404;
          response.end(
            JSON.stringify({
              _tag: 'OpenTargetNotFoundError',
              message:
                'No Porcelain project is a clone of github.com/example/other.',
            }),
          );
        }
      })
    : undefined;
  if (server !== undefined)
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(ownerSocketPath(directory), resolve);
    });
  owned.push({ directory, server });
  return { directory, worktree: await realpath(worktree), asked };
}

function open(
  fixture: { directory: string; worktree: string },
  target: string,
  flags: { printUrl?: boolean; desktop?: boolean } = {},
) {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const launched: string[] = [];
  return Effect.runPromise(
    openInPorcelain(
      {
        dataDirectory: fixture.directory,
        directory: join(fixture.worktree, 'src'),
        target,
        printUrl: flags.printUrl ?? false,
        desktop: flags.desktop ?? false,
      },
      {
        stdout: (message) => stdout.push(message),
        stderr: (message) => stderr.push(message),
      },
      LIMITS,
      (link) =>
        Effect.sync(() => {
          launched.push(link);
          return true;
        }),
    ).pipe(
      Effect.map((code) => ({ code, stdout, stderr, launched })),
      Effect.provide(NodeServices.layer),
    ),
  );
}

it('prints the local Review address of the worktree that holds a folder', async () => {
  const fixture = await porcelain(true);
  const result = await open(fixture, '.', { printUrl: true });
  expect(result).toEqual({
    code: 0,
    stdout: [`http://127.0.0.1:4173/${projectId}/${worktreeId}\n`],
    stderr: [],
    launched: [],
  });
  expect(fixture.asked.map((query) => query.get('path'))).toEqual([
    join(fixture.worktree, 'src'),
  ]);
});

it('opens a GitHub pull request beside a clone of its repository', async () => {
  const fixture = await porcelain(true);
  const link = 'https://github.com/example/widgets/pull/42/files';
  const result = await open(fixture, link);
  const expected = `http://127.0.0.1:4173/${projectId}/${worktreeId}?entry=pull-request%3A${projectId}%3A42`;
  expect(result).toEqual({
    code: 0,
    stdout: [`Opened ${expected}\n`],
    stderr: [],
    launched: [expected],
  });
  expect(fixture.asked.map((query) => query.get('pullRequest'))).toEqual([
    link,
  ]);
});

it('explains an unknown repository and a stopped server', async () => {
  const running = await porcelain(true);
  await expect(
    open(running, 'https://github.com/example/other/pull/7'),
  ).rejects.toMatchObject({
    name: 'OwnerRequestError',
    message: 'No Porcelain project is a clone of github.com/example/other.',
  });
  const stopped = await porcelain(false);
  const absent = await open(stopped, '.');
  expect([absent.code, absent.launched]).toEqual([1, []]);
  expect(absent.stderr.join('')).toContain(
    `Porcelain is not running for ${stopped.directory}.`,
  );
});

it.each([
  'https://gitlab.com/example/mr/1',
  'https://github.com/example/widgets/issues/1',
])(
  'refuses %s before building a desktop link, because it is not a GitHub pull request',
  async (link) => {
    const foreign = await open(await porcelain(false), link, {
      desktop: true,
    });
    expect([foreign.code, foreign.stdout, foreign.launched]).toEqual([
      1,
      [],
      [],
    ]);
    expect(foreign.stderr.join('')).toContain(`It cannot open ${link}.`);
  },
);

it('builds a desktop link from the folder itself, without the local server', async () => {
  const fixture = await porcelain(false);
  const result = await open(fixture, '..', { desktop: true, printUrl: true });
  expect(result.code).toBe(0);
  const link = new URL(result.stdout.join('').trim());
  expect([link.protocol, link.host, link.searchParams.get('path')]).toEqual([
    'porcelain:',
    'open',
    fixture.worktree,
  ]);
});
