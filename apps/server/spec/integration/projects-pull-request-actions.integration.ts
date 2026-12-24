import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from 'vite-plus/test';
import { apiError } from '../kit/answers.ts';
import { read } from '../kit/requests.ts';
import { handlerCoverage } from '../kit/route-coverage.ts';
import { test } from '../kit/server-test.ts';
import { record, text } from '../kit/session.ts';

const HEAD = 'a'.repeat(40);
const OTHER = 'c'.repeat(40);
const JOB_LOG = [
  '2026-11-25T10:00:30Z ##[group]Set up job',
  '2026-11-25T10:00:31Z Preparing',
  '2026-11-25T10:01:10Z ##[group]Run tests',
  '2026-11-25T10:02:00Z  FAIL  src/cart.spec.ts > adds up',
  '2026-11-25T10:02:00Z AssertionError: expected 3 to be 4',
  '2026-11-25T10:02:00Z ⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯',
  '2026-11-25T10:02:01Z ##[error]Process completed with exit code 1.',
  '',
].join('\n');

test('checks the discussion destination and delivery, and rejects a stale head for re-run and merge', async ({
  session,
  server,
}) => {
  const manifest = record(
    JSON.parse(await readFile(server.manifestPath, 'utf8')),
  );
  const ghPath = join(text(manifest.bin), 'gh');
  const statePath = join(session.projectHome, 'actions-gh-state.json');
  const writesPath = join(session.projectHome, 'actions-gh-writes');
  const state = { blocked: false, credentialOffline: false };
  const save = () => writeFile(statePath, JSON.stringify(state));
  await save();
  await writeFile(writesPath, '');
  await writeFile(
    ghPath,
    `#!${process.execPath}
import fs from 'node:fs';
const args = process.argv.slice(2);
const fixture = JSON.parse(fs.readFileSync(${JSON.stringify(statePath)}, 'utf8'));
const endpoint = args.find(arg => arg.startsWith('repos/')) ?? '';
const repository = args.find(arg => arg.startsWith('repo='))?.slice(5);
const stdin = () => { try { return fs.readFileSync(0, 'utf8'); } catch { return ''; } };
const write = (input) => fs.appendFileSync(${JSON.stringify(writesPath)}, JSON.stringify({ endpoint, input }) + '\\n');
const refuse = (line) => { console.error(line); process.exit(1); };
const job = { __typename: 'CheckRun', databaseId: 61004, name: 'Browser tests', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://github.com/fixture/project/actions/runs/9001/job/61004', startedAt: '2026-11-25T10:00:00Z', completedAt: '2026-11-25T10:03:00Z', isRequired: true, title: null, summary: null, checkSuite: { app: { name: 'GitHub Actions', slug: 'github-actions' }, workflowRun: { databaseId: 9001, workflow: { name: 'CI' } } }, steps: { nodes: [{ number: 1, name: 'Run tests', status: 'COMPLETED', conclusion: 'FAILURE', startedAt: '2026-11-25T10:01:00Z', completedAt: '2026-11-25T10:03:00Z' }] }, annotations: { nodes: [] } };
const status = { number: 7, state: 'OPEN', isDraft: false, headRefOid: ${JSON.stringify(HEAD)}, mergeable: 'MERGEABLE', mergeStateStatus: 'BLOCKED', reviewDecision: 'APPROVED', reviewRequests: { nodes: [{ requestedReviewer: { login: 'octo' } }] }, commits: { nodes: [{ commit: { statusCheckRollup: { state: 'FAILURE', contexts: { nodes: [job], pageInfo: { hasNextPage: false } } } } }] } };
if (args[0] === 'auth' && args[1] === 'status') console.log(JSON.stringify(['fixture']));
else if (args[0] === 'auth' && args[1] === 'token') {
  if (fixture.credentialOffline) refuse('gh: credential lookup interrupted');
  console.log('fixture-token');
}
else if (args.includes('graphql') && args.some(arg => arg.includes('PullRequestRead'))) {
  if (repository !== 'project' && repository !== 'replacement' && repository !== 'legacy-name') refuse('gh: Not Found (HTTP 404)');
  const empty = { nodes: [], pageInfo: { hasNextPage: false, hasPreviousPage: false } };
  const canonical = repository === 'legacy-name' ? 'new_owner/new-name' : 'fixture/' + repository;
  const pullRequest = { ...status, title: repository, url: 'https://github.com/' + canonical + '/pull/7', author: null, headRefName: 'feature', baseRefName: 'main', updatedAt: '2026-11-25T10:00:00Z', commits: { nodes: [] }, body: '', labels: empty, comments: empty, reviews: empty, reviewThreads: empty };
  console.log(JSON.stringify({ data: { repository: { pullRequest } } }));
}
else if (args.includes('graphql') && args.some(arg => arg.includes('PullRequestStatus'))) console.log(JSON.stringify({ data: { repository: { viewerPermission: 'WRITE', pullRequest: status } } }));
else if (endpoint.endsWith('/actions/jobs/61004/logs')) process.stdout.write(${JSON.stringify(JOB_LOG)});
else if (endpoint.includes('/actions/jobs/') && endpoint.endsWith('/logs')) refuse('gh: Not Found (HTTP 404)');
else if (endpoint.endsWith('/actions/jobs/61004/rerun') || endpoint.endsWith('/actions/runs/9001/rerun-failed-jobs')) write(stdin());
else if (['repos/fixture/project/issues/7/comments', 'repos/fixture/replacement/issues/7/comments', 'repos/old_owner/legacy-name/issues/7/comments'].includes(endpoint)) {
  const input = JSON.parse(stdin());
  if (input.body === 'GitHub offline') refuse('Post "https://api.github.com/": dial tcp: lookup api.github.com: no such host');
  if (input.body === 'Refused draft') refuse('gh: Comment refused by GitHub. (HTTP 422)');
  write(input);
  if (input.body === 'Accepted without a reply') {
    console.log('unreadable reply');
    process.exit(0);
  }
  const canonical = endpoint.includes('/legacy-name/') ? 'new_owner/new-name' : 'fixture/' + endpoint.split('/')[2];
  console.log(JSON.stringify({ html_url: 'https://github.com/' + canonical + '/pull/7#issuecomment-1' }));
}
else if (endpoint.endsWith('/pulls/7/merge')) {
  const input = JSON.parse(stdin());
  if (input.sha !== ${JSON.stringify(HEAD)}) refuse('gh: Head branch was modified. Review and try the merge again. (HTTP 409)');
  if (fixture.blocked) refuse('gh: Required status check "Browser tests" is failing. (HTTP 405)');
  write(input);
  console.log(JSON.stringify({ merged: true, sha: 'b'.repeat(40) }));
} else console.log('{}');
`,
    { mode: 0o755 },
  );
  try {
    await session.git(
      'remote',
      'add',
      'origin',
      'https://github.com/fixture/project.git',
    );
    const pull = `/api/projects/${session.projectId}/pull-requests/7`;
    const writes = async () =>
      (await readFile(writesPath, 'utf8'))
        .split('\n')
        .filter(Boolean)
        .map((line): unknown => JSON.parse(line));
    const refusal = async (path: string, body: object, message: string) => {
      const answer = await session.send({ method: 'POST', path, body });
      expect(answer.status, message).toBe(409);
      expect(answer.body).toEqual(apiError(409, 'Conflict', message));
    };

    expect(
      await read(session, { method: 'GET', path: `${pull}/status` }),
    ).toMatchObject({
      kind: 'available',
      status: {
        repository: { owner: 'fixture', repo: 'project' },
        number: 7,
        state: 'open',
        headSha: HEAD,
        requestedReviewers: ['octo'],
        checks: [{ name: 'Browser tests', jobId: 61004, runId: 9001 }],
      },
    });

    const log = record(
      await read(session, {
        method: 'GET',
        path: `${pull}/jobs/61004/log?from=2026-11-25T10:01:00Z&to=2026-11-25T10:03:00Z`,
      }),
    );
    expect(log).toEqual({
      kind: 'available',
      excerpt: {
        source: 'step',
        lines: [
          { text: 'Run tests', level: 'group' },
          { text: ' FAIL  src/cart.spec.ts > adds up', level: 'plain' },
          { text: 'AssertionError: expected 3 to be 4', level: 'plain' },
          { text: '⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯', level: 'plain' },
          { text: 'Process completed with exit code 1.', level: 'error' },
        ],
        omitted: 0,
      },
      failures: {
        found: [
          {
            title: 'adds up',
            summary: 'AssertionError: expected 3 to be 4',
            path: 'src/cart.spec.ts',
            lines: ['AssertionError: expected 3 to be 4'],
            omitted: 0,
          },
        ],
        unlisted: 0,
      },
    });
    expect(
      await read(session, { method: 'GET', path: `${pull}/jobs/999/log` }),
    ).toEqual({ kind: 'unavailable', reason: 'log-missing' });

    const displayed = record(
      (await read(session, { method: 'GET', path: pull })).pullRequest,
    );
    expect(displayed).toMatchObject({
      number: 7,
      url: 'https://github.com/fixture/project/pull/7',
      repository: { owner: 'fixture', repo: 'project' },
    });
    await session.git(
      'remote',
      'set-url',
      'origin',
      'https://github.com/fixture/replacement.git',
    );
    const job = { kind: 'job', jobId: 61004 };
    const failedJobs = { kind: 'failed-jobs', runId: 9001 };
    const confirmed = { repository: displayed.repository, headSha: HEAD };
    for (const [action, body] of [
      ['merge', { method: 'squash', headSha: HEAD }],
      ['rerun', { target: job, headSha: HEAD }],
      ['rerun', { target: failedJobs, headSha: HEAD }],
    ] as const) {
      const path = `${pull}/${action}`;
      expect((await session.send({ method: 'POST', path, body })).status).toBe(
        400,
      );
      const { headSha: _head, ...selection } = body;
      await refusal(
        path,
        { ...selection, confirmed },
        `This checkout now points to a different GitHub repository. Reopen the pull request before ${action === 'merge' ? 'merging' : 're-running checks'}.`,
      );
    }
    expect(await writes()).toEqual([]);
    const draft = 'Looks good once the browser tests pass.';
    await refusal(
      `${pull}/comments`,
      { repository: displayed.repository, comment: draft },
      'This checkout now points to a different GitHub repository. Reopen the pull request before commenting.',
    );
    const invalid = await session.send({
      method: 'POST',
      path: `${pull}/comments`,
      body: { repository: displayed.repository, comment: ' ' },
    });
    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual(
      apiError(400, 'Bad Request', 'Invalid request'),
    );
    expect(await writes()).toEqual([]);

    const reopened = record(
      (await read(session, { method: 'GET', path: pull })).pullRequest,
    );
    expect(reopened).toMatchObject({
      number: 7,
      url: 'https://github.com/fixture/replacement/pull/7',
      repository: { owner: 'fixture', repo: 'replacement' },
    });
    const current = { repository: reopened.repository, headSha: HEAD };
    await refusal(
      `${pull}/rerun`,
      { confirmed: { ...current, headSha: OTHER }, target: job },
      'The pull request has a newer head. Read it again before re-running.',
    );
    await refusal(
      `${pull}/rerun`,
      { confirmed: current, target: { kind: 'job', jobId: 5 } },
      'This check is no longer on the pull request’s head.',
    );
    expect(await writes()).toEqual([]);
    for (const target of [job, failedJobs])
      expect(
        await read(session, {
          method: 'POST',
          path: `${pull}/rerun`,
          body: { confirmed: current, target },
        }),
      ).toEqual({ requested: true });

    expect(
      await read(session, {
        method: 'POST',
        path: `${pull}/comments`,
        body: {
          repository: { owner: 'FIXTURE', repo: 'REPLACEMENT' },
          comment: draft,
        },
      }),
    ).toEqual({
      url: 'https://github.com/fixture/replacement/pull/7#issuecomment-1',
    });

    await refusal(
      `${pull}/merge`,
      { method: 'squash', confirmed: { ...current, headSha: OTHER } },
      'The pull request changed since it was read. Read it again before merging.',
    );
    state.blocked = true;
    await save();
    await refusal(
      `${pull}/merge`,
      { method: 'squash', confirmed: current },
      'GitHub refused the merge: Required status check "Browser tests" is failing.',
    );
    state.blocked = false;
    await save();
    expect(
      await read(session, {
        method: 'POST',
        path: `${pull}/merge`,
        body: { method: 'squash', confirmed: current },
      }),
    ).toEqual({ merged: true });

    expect(await writes()).toEqual([
      {
        endpoint: 'repos/fixture/replacement/actions/jobs/61004/rerun',
        input: '',
      },
      {
        endpoint:
          'repos/fixture/replacement/actions/runs/9001/rerun-failed-jobs',
        input: '',
      },
      {
        endpoint: 'repos/fixture/replacement/issues/7/comments',
        input: { body: 'Looks good once the browser tests pass.' },
      },
      {
        endpoint: 'repos/fixture/replacement/pulls/7/merge',
        input: { merge_method: 'squash', sha: HEAD },
      },
    ]);

    await session.git(
      'remote',
      'set-url',
      'origin',
      'https://github.com/old_owner/legacy-name.git',
    );
    const renamed = record(
      (await read(session, { method: 'GET', path: pull })).pullRequest,
    );
    expect(renamed.url).toBe('https://github.com/new_owner/new-name/pull/7');
    expect(renamed.repository).toEqual({
      owner: 'old_owner',
      repo: 'legacy-name',
    });
    expect(
      await read(session, {
        method: 'POST',
        path: `${pull}/comments`,
        body: { repository: renamed.repository, comment: draft },
      }),
    ).toEqual({
      url: 'https://github.com/new_owner/new-name/pull/7#issuecomment-1',
    });
    expect((await writes()).at(-1)).toEqual({
      endpoint: 'repos/old_owner/legacy-name/issues/7/comments',
      input: { body: draft },
    });

    const beforeDelivery = await writes();
    await refusal(
      `${pull}/comments`,
      { repository: renamed.repository, comment: 'GitHub offline' },
      'GitHub could not be reached. Try again.',
    );
    state.credentialOffline = true;
    await save();
    await refusal(
      `${pull}/comments`,
      { repository: renamed.repository, comment: 'Credential lookup failed' },
      'GitHub could not be reached. Try again.',
    );
    state.credentialOffline = false;
    await save();
    await refusal(
      `${pull}/comments`,
      { repository: renamed.repository, comment: 'Refused draft' },
      'GitHub refused: Comment refused by GitHub.',
    );
    expect(await writes()).toEqual(beforeDelivery);
    await refusal(
      `${pull}/comments`,
      { repository: renamed.repository, comment: 'Accepted without a reply' },
      'GitHub may have received this comment. Check the conversation before posting again.',
    );
    expect(await writes()).toEqual([
      ...beforeDelivery,
      {
        endpoint: 'repos/old_owner/legacy-name/issues/7/comments',
        input: { body: 'Accepted without a reply' },
      },
    ]);

    const registered = server.routes.filter((route) =>
      /\/pull-requests\/:number\/(?:status|jobs|rerun|comments|merge)/.test(
        route,
      ),
    );
    expect(registered).toHaveLength(5);
    const requested = await server.requestedRoutes();
    expect(() => handlerCoverage([{ registered, requested }])).not.toThrow();
  } finally {
    await rm(ghPath, { force: true });
  }
});
