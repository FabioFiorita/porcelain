import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from 'vite-plus/test';
import { read } from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import { record, text } from '../kit/session.ts';

test('sends an approval once, for the commit read here, and says why GitHub refused', async ({
  session,
  server,
}) => {
  const manifest = record(
    JSON.parse(await readFile(server.manifestPath, 'utf8')),
  );
  const ghPath = join(text(manifest.bin), 'gh');
  const refusalPath = join(session.projectHome, 'approval-refusal');
  const reviewsPath = join(session.projectHome, 'approval-reviews');
  const branch = (await session.git('branch', '--show-current')).trim();
  const headOid = (await session.git('rev-parse', 'HEAD')).trim();
  await session.git(
    'remote',
    'add',
    'origin',
    'https://github.com/fixture/project.git',
  );
  await writeFile(refusalPath, 'gh: Review cannot be submitted (HTTP 422)');
  await writeFile(reviewsPath, '');
  await writeFile(
    ghPath,
    `#!${process.execPath}
import fs from 'node:fs';
const args = process.argv.slice(2);
const sent = () => fs.readFileSync(${JSON.stringify(reviewsPath)}, 'utf8').split('\\n').filter(Boolean).map(line => JSON.parse(line));
const endpoint = args.find(arg => arg.startsWith('repos/')) ?? '';
const pr = { number: 7, title: 'Approval fixture', url: 'https://github.com/fixture/project/pull/7', state: 'OPEN', isDraft: false, author: { login: 'colleague' }, headRefName: ${JSON.stringify(branch)}, baseRefName: 'main', updatedAt: '2026-11-10T00:00:00Z', headRefOid: ${JSON.stringify(headOid)}, commits: { nodes: [] } };
const say = value => console.log(JSON.stringify(value));
if (args[1] === 'status') say(['fixture']);
else if (args[1] === 'token') console.log('fixture-token');
else if (endpoint.endsWith('/reviews')) {
  const refusal = fs.readFileSync(${JSON.stringify(refusalPath)}, 'utf8');
  if (refusal) {
    fs.writeSync(2, refusal + '\\n');
    process.exit(1);
  }
  fs.appendFileSync(${JSON.stringify(reviewsPath)}, fs.readFileSync(0, 'utf8') + '\\n');
  say({ html_url: pr.url + '#pullrequestreview-1' });
} else if (endpoint.includes('/compare/')) say({ merge_base_commit: { sha: 'b'.repeat(40) } });
else if (endpoint.includes('/files?')) say([]);
else if (endpoint.endsWith('/pulls/7')) say({ base: { sha: 'b'.repeat(40), ref: 'main' }, head: { sha: pr.headRefOid }, user: pr.author });
else if (args.some(arg => arg.includes('query PullRequestDecision'))) say({ data: { repository: { pullRequest: { reviews: { nodes: sent().map(review => ({ state: 'APPROVED', commit: { oid: review.commit_id } })) } } } } });
else if (args.some(arg => arg.includes('query PullRequestOfBranch')) && args.includes('branch=' + pr.headRefName)) say({ data: { repository: { pullRequests: { nodes: [{ ...pr, number: 8, isCrossRepository: true }, { ...pr, isCrossRepository: false }] } } } });
else say({});
`,
    { mode: 0o755 },
  );
  try {
    const path = `/api/worktrees/${session.worktreeId}/comments/review`;
    const preview = await read(session, { method: 'GET', path });
    expect(preview).toMatchObject({
      kind: 'available',
      deciding: 'allowed',
      readOid: headOid,
      inline: [],
      general: [],
    });
    const approve = () =>
      session.send({
        method: 'POST',
        path,
        body: {
          pullRequest: { owner: 'fixture', repo: 'project', number: 7 },
          comparison: preview.comparison,
          verdict: 'approve',
          summary: '',
          bodies: {},
        },
      });
    const denied = await approve();
    expect(denied.status).toBe(502);
    expect(record(denied.body).message).toBe(
      'GitHub refused: Review cannot be submitted.',
    );

    await writeFile(refusalPath, '');
    const answers = await Promise.all([approve(), approve()]);
    expect(answers.map(({ status }) => status)).toEqual(
      expect.arrayContaining([200, 502]),
    );
    const sent = (await readFile(reviewsPath, 'utf8'))
      .split('\n')
      .filter(Boolean);
    expect(sent.map((line): unknown => JSON.parse(line))).toEqual([
      { commit_id: headOid, event: 'APPROVE', body: '', comments: [] },
    ]);

    await session.git('commit', '--allow-empty', '-m', 'Not pushed');
    expect(await read(session, { method: 'GET', path })).toMatchObject({
      deciding: 'other-commit',
    });
  } finally {
    await rm(ghPath, { force: true });
  }
});
