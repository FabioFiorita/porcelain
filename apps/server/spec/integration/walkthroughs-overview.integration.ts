import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NodeServices } from '@effect/platform-node';
import { Effect, Option } from 'effect';
import * as Schema from 'effect/Schema';
import {
  walkthroughOverviewSchema,
  walkthroughPageSchema,
} from '@porcelain/contracts/walkthroughs';
import { expect } from 'vite-plus/test';
import { runWalkthroughCommand } from '../../src/cli/walkthrough-command.ts';
import type { WalkthroughAction } from '../../src/cli/settings.ts';
import { LIMITS } from '../../src/config/limits.ts';
import { read, worktreePath } from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import type { Session } from '../kit/session.ts';

const OVERVIEW = '/walkthrough-overview';
const decodeOverview = Schema.decodeUnknownSync(walkthroughOverviewSchema);
const decodePage = Schema.decodeUnknownSync(walkthroughPageSchema);

async function command(session: Session, action: WalkthroughAction) {
  const printed: string[] = [];
  await Effect.runPromise(
    runWalkthroughCommand(
      {
        dataDirectory: session.dataDirectory,
        directory: session.repository,
        action,
      },
      (text) => printed.push(text),
      LIMITS,
    ).pipe(Effect.provide(NodeServices.layer)),
  );
  return printed.join('');
}

const overviewOf = async (session: Session) =>
  decodeOverview(
    await read(session, {
      method: 'GET',
      path: worktreePath(session, OVERVIEW),
    }),
  );

test('an agent hands over a page and claims, whose code and counts come from Git, and the developer can check them again or remove them', async ({
  session,
}) => {
  const commit = async (message: string) => {
    await session.git('add', '-A');
    await session.git('commit', '-m', message);
  };
  const calls = join(session.repository, 'call');
  await mkdir(calls);
  await session.writeFile('call/room.ts', 'export const hangUp = "room";\n');
  await session.writeFile('call/lobby.ts', 'export const hangUp = "lobby";\n');
  await commit('Before');
  await session.git('switch', '-c', 'feature');
  await rm(calls, { recursive: true });
  await session.writeFile('end.ts', 'export const hangUp = "one place";\n');
  await session.writeFile('late.ts', 'export const late = true;\n');
  await commit('End calls in one place');
  const folder = join(session.projectHome, 'handed-over');
  await mkdir(folder);
  await writeFile(join(folder, 'shot.png'), 'picture');
  const page = join(folder, 'page.html');
  await writeFile(
    page,
    '<p>Calls end once.</p><img src="shot.png" alt="Call">',
  );
  const claims = join(folder, 'claims.json');
  await writeFile(
    claims,
    JSON.stringify([
      {
        id: 'one-place',
        title: 'A call is ended in one place',
        parts: [
          {
            title: 'The two old paths are gone',
            files: ['call/**', 'nowhere/**'],
          },
          {
            title: 'The new one',
            files: ['end.ts'],
            lines: [{ path: 'end.ts', start: 1 }],
          },
        ],
        compare: [
          {
            title: 'Who hangs up',
            before: [
              { path: 'call/room.ts', start: 1 },
              { path: 'call/lobby.ts', start: 1 },
            ],
            now: [{ path: 'end.ts', start: 40 }],
          },
        ],
      },
    ]),
  );
  const add = {
    kind: 'add',
    page: Option.some(page),
    claims: Option.some(claims),
    base: Option.none(),
  } as const;

  const report = await command(session, add);

  expect(report).toContain('1 claims explain 3 of 4 changed files');
  expect(report).toContain('- late.ts');
  expect(report).toContain('no changed file matches nowhere/**');
  expect(report).toContain('end.ts line 40 (new) does not exist');
  const overview = await overviewOf(session);
  const [claim] = overview.claims?.items ?? [];
  expect(claim?.facts).toMatchObject({ added: 1, deleted: 2, linesAdded: 1 });
  expect(claim?.parts[0]?.files).toEqual(['call/lobby.ts', 'call/room.ts']);
  expect(claim?.parts[1]?.lines[0]?.patch).toContain('+export const hangUp');
  expect(claim?.compare[0]?.before[0]?.patch).toContain('-export const hangUp');
  expect(claim?.compare[0]?.now[0]?.patch).toBeUndefined();
  const shown = decodePage(
    await read(session, {
      method: 'GET',
      path: worktreePath(session, `${OVERVIEW}/pages/${overview.page?.id}`),
    }),
  );
  expect(shown.html).toContain('src="data:image/png;base64,');

  const checked = async () => {
    await expect
      .poll(async () => (await overviewOf(session)).claims?.check.status)
      .toBe('failed');
  };
  await checked();
  await read(session, {
    method: 'POST',
    path: worktreePath(session, `${OVERVIEW}/check`),
  });
  await checked();

  await read(session, {
    method: 'DELETE',
    path: worktreePath(session, `${OVERVIEW}?part=page`),
  });
  expect(Object.keys(await overviewOf(session))).toEqual(['claims']);
  await read(session, {
    method: 'DELETE',
    path: worktreePath(session, `${OVERVIEW}?part=claims`),
  });
  expect(await overviewOf(session)).toEqual({});

  await session.git('switch', '-c', 'stacked');
  await session.writeFile('end.ts', 'export const hangUp = "the server";\n');
  await commit('Let the server end calls');
  expect(
    await command(session, { ...add, base: Option.some('feature') }),
  ).toContain('explain 1 of 1 changed files, compared with feature');
  await command(session, { kind: 'remove' });
  expect(await overviewOf(session)).toEqual({});
});
