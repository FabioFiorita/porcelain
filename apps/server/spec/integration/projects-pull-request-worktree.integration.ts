import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { expect } from 'vite-plus/test';
import { read } from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import { list, record, text } from '../kit/session.ts';

test('opens an open pull request as a worktree beside the repository, once, and refuses a fork', async ({
  session,
  server,
}) => {
  const manifest = record(
    JSON.parse(await readFile(server.manifestPath, 'utf8')),
  );
  const bin = text(manifest.bin);
  const remote = join(session.projectHome, 'pull-request-remote.git');
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', session.repository, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  execFileSync('git', ['init', '-q', '--bare', remote]);
  const start = git('branch', '--show-current');
  git('add', '--all');
  git('commit', '--allow-empty', '-qm', 'Start the shop');
  git('switch', '-qc', 'feat/spanish');
  await writeFile(join(session.repository, 'spanish.md'), 'hola\n');
  git('add', '--all');
  git('commit', '-qm', 'Spanish');
  git('switch', '-qc', 'feat/catalog');
  await writeFile(join(session.repository, 'catalog.md'), 'catalog\n');
  git('add', '--all');
  git('commit', '-qm', 'Catalog');
  const head = git('rev-parse', 'HEAD');
  git('push', '-q', remote, 'feat/spanish', 'feat/catalog');
  git('switch', '-q', start);
  git('branch', '-qD', 'feat/catalog', 'feat/spanish');
  git('remote', 'add', 'origin', 'git@github.com:FabioFiorita/porcelain.git');
  await writeFile(
    join(bin, 'ssh'),
    `#!${process.execPath}
import { spawnSync } from 'node:child_process';
const result = spawnSync('git', ['upload-pack', ${JSON.stringify(remote)}], { stdio: 'inherit' });
process.exit(result.status ?? 1);
`,
    { mode: 0o755 },
  );
  const pull = (number: number, crossRepository: boolean) => ({
    number,
    title: 'Catalog',
    url: `https://github.com/FabioFiorita/porcelain/pull/${number}`,
    state: 'OPEN',
    isDraft: false,
    author: { login: 'fixture' },
    headRefName: 'feat/catalog',
    baseRefName: 'feat/spanish',
    isCrossRepository: crossRepository,
    headRefOid: head,
    headRepository: { url: 'https://github.com/FabioFiorita/porcelain' },
    updatedAt: '2026-12-03T10:00:00Z',
    mergeable: 'MERGEABLE',
    body: '',
    commits: { nodes: [] },
    labels: { nodes: [], pageInfo: { hasNextPage: false } },
    comments: { nodes: [], pageInfo: { hasPreviousPage: false } },
    reviews: { nodes: [], pageInfo: { hasPreviousPage: false } },
    reviewThreads: { nodes: [] },
  });
  await writeFile(
    join(bin, 'gh'),
    `#!${process.execPath}
const args = process.argv.slice(2);
const pulls = { 501: ${JSON.stringify(pull(501, false))}, 502: ${JSON.stringify(pull(502, true))} };
const number = args.find(arg => arg.startsWith('number='))?.slice(7);
if (args[0] === 'auth' && args[1] === 'status') console.log('["fixture"]');
else if (args[0] === 'auth') console.log('fixture-credential');
else if (args.includes('repos/FabioFiorita/porcelain')) console.log('{}');
else console.log(JSON.stringify({ data: { repository: { pullRequest: pulls[number] ?? null } } }));
`,
    { mode: 0o755 },
  );
  const open = (number: number, status = 200) =>
    read(
      session,
      {
        method: 'POST',
        path: `/api/projects/${session.projectId}/pull-requests/${number}/worktree`,
      },
      status,
    );
  const folder = join(
    dirname(session.repository),
    `${session.repository.split('/').at(-1)}-worktrees`,
    'feat-catalog',
  );

  const opened = await open(501);
  expect(opened.created).toBe(true);
  expect(
    execFileSync('git', ['-C', folder, 'symbolic-ref', 'HEAD'], {
      encoding: 'utf8',
    }).trim(),
  ).toBe('refs/heads/feat/catalog');
  expect(git('rev-parse', 'refs/remotes/origin/feat/spanish')).toBe(
    execFileSync('git', ['-C', remote, 'rev-parse', 'feat/spanish'], {
      encoding: 'utf8',
    }).trim(),
  );
  const inventory = await read(session, {
    method: 'GET',
    path: '/api/inventory',
  });
  const project = list(inventory.projects)
    .map(record)
    .find((entry) => entry.id === session.projectId);
  expect(
    list(project?.worktrees)
      .map(record)
      .find((tree) => tree.id === opened.worktreeId)?.branch,
  ).toBe('feat/catalog');

  expect(await open(501)).toEqual({
    worktreeId: opened.worktreeId,
    created: false,
  });

  const fork = await session.read(
    {
      method: 'POST',
      path: `/api/projects/${session.projectId}/pull-requests/502/worktree`,
    },
    409,
  );
  expect(record(fork.body).message).toBe(
    'Pull requests from forks cannot be opened as a worktree yet.',
  );
  expect(existsSync(folder)).toBe(true);
});
