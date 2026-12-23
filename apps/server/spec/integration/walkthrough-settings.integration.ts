import { setFixtureCodexEffort } from '../kit/walkthrough-fixture.ts';
import { record } from '../kit/session.ts';
import { walkthroughWriterSettingsSchema } from '@porcelain/contracts/walkthroughs';
import { expect } from 'vite-plus/test';
import { test } from '../kit/server-test.ts';
import { read } from '../kit/requests.ts';
import { inventory, eventually } from '../kit/reads.ts';
import { Schema } from 'effect';
import { readInventoryResponseSchema } from '@porcelain/contracts/projects';
import { UNKNOWN_UUID } from '../kit/answers.ts';

test('validates project walkthrough settings and reads them back in inventory', async ({
  session,
}) => {
  const path = `/api/projects/${session.projectId}/walkthrough-settings`;
  expect(
    Schema.decodeUnknownSync(walkthroughWriterSettingsSchema)(
      await read(session, { method: 'GET', path: '/api/walkthrough-settings' }),
    ).writer,
  ).toEqual({ provider: 'claude', model: 'opus', effort: 'medium' });
  const before = Schema.decodeUnknownSync(readInventoryResponseSchema)(
    await inventory(session),
  );
  expect(
    before.projects.find((project) => project.id === session.projectId)
      ?.walkthroughSettings,
  ).toEqual({ mode: 'manual' });
  expect(
    await read(session, {
      method: 'PUT',
      path,
      body: {
        mode: 'automatic',
        writer: { provider: 'codex', model: 'gpt-6.1-sol', effort: 'high' },
      },
    }),
  ).toEqual({
    mode: 'automatic',
    writer: { provider: 'codex', model: 'gpt-6.1-sol', effort: 'high' },
  });
  expect(
    Schema.decodeUnknownSync(readInventoryResponseSchema)(
      await inventory(session),
    ).projects.find((project) => project.id === session.projectId)
      ?.walkthroughSettings,
  ).toEqual({
    mode: 'automatic',
    writer: { provider: 'codex', model: 'gpt-6.1-sol', effort: 'high' },
  });
  expect(
    await read(session, {
      method: 'PUT',
      path,
      body: { mode: 'manual' },
    }),
  ).toEqual({ mode: 'manual' });
  expect(
    (
      await session.send({
        method: 'PUT',
        path,
        body: { mode: 'sometimes', provider: 'claude' },
      })
    ).status,
  ).toBe(400);
  expect(
    (
      await session.send({
        method: 'PUT',
        path: `/api/projects/${UNKNOWN_UUID}/walkthrough-settings`,
        body: {
          mode: 'automatic',
          writer: {
            provider: 'claude',
            model: 'claude-opus-5-5',
            effort: 'high',
          },
        },
      })
    ).status,
  ).toBe(404);
});

test('resolves request, project override, changing server default and built-in writer for manual starts', async ({
  session,
}) => {
  await session.git('branch', 'writer-base');
  const path = `/api/projects/${session.projectId}/walkthrough-settings`;
  const start = async (label: string, writer?: object) => {
    await session.writeFile('writer.txt', label);
    await session.git('add', 'writer.txt');
    await session.git('commit', '-m', label);
    return read(session, {
      method: 'POST',
      path: `/api/worktrees/${session.worktreeId}/walkthrough`,
      body: { base: 'refs/heads/writer-base', ...(writer ? { writer } : {}) },
    });
  };
  expect(
    Schema.decodeUnknownSync(walkthroughWriterSettingsSchema)(
      await read(session, { method: 'GET', path: '/api/walkthrough-settings' }),
    ).writer,
  ).toEqual({ provider: 'claude', model: 'opus', effort: 'medium' });
  expect((await start('Built-in')).writer).toEqual({
    provider: 'claude',
    model: 'opus',
    effort: 'medium',
  });
  await read(session, {
    method: 'PUT',
    path: '/api/walkthrough-settings',
    body: { provider: 'codex', model: 'fixture-model', effort: 'medium' },
  });
  expect((await start('Server default')).writer).toEqual({
    provider: 'codex',
    model: 'fixture-model',
    effort: 'medium',
  });
  await read(session, {
    method: 'PUT',
    path: '/api/walkthrough-settings',
    body: { provider: 'claude', model: 'sonnet', effort: 'low' },
  });
  expect((await start('Changed server default')).writer).toEqual({
    provider: 'claude',
    model: 'sonnet',
    effort: 'low',
  });
  await read(session, {
    method: 'PUT',
    path,
    body: {
      mode: 'manual',
      writer: { provider: 'claude', model: 'claude-opus-5-5', effort: 'xhigh' },
    },
  });
  expect((await start('Project override')).writer).toEqual({
    provider: 'claude',
    model: 'claude-opus-5-5',
    effort: 'xhigh',
  });
  expect(
    (
      await start('Request override', {
        provider: 'codex',
        model: 'request-model',
        effort: 'high',
      })
    ).writer,
  ).toEqual({ provider: 'codex', model: 'request-model', effort: 'high' });
  await read(session, { method: 'PUT', path, body: { mode: 'manual' } });
  expect((await start('Back to default')).writer).toEqual({
    provider: 'claude',
    model: 'sonnet',
    effort: 'low',
  });
});

test('refuses invalid provider effort in project, default and start contracts', async ({
  session,
}) => {
  const bad = { provider: 'claude', model: 'claude-opus-5-5', effort: 'ultra' };
  expect(
    (
      await session.send({
        method: 'PUT',
        path: '/api/walkthrough-settings',
        body: bad,
      })
    ).status,
  ).toBe(400);
  expect(
    (
      await session.send({
        method: 'PUT',
        path: `/api/projects/${session.projectId}/walkthrough-settings`,
        body: { mode: 'manual', writer: bad },
      })
    ).status,
  ).toBe(400);
  expect(
    (
      await session.send({
        method: 'POST',
        path: `/api/worktrees/${session.worktreeId}/walkthrough`,
        body: { writer: bad },
      })
    ).status,
  ).toBe(400);
});

test('records an unavailable selected model as a clear failed run without substituting a writer', async ({
  session,
}) => {
  await session.git('branch', 'missing-writer-base');
  await session.writeFile('missing-writer.txt', 'A change.');
  await session.git('add', 'missing-writer.txt');
  await session.git('commit', '-m', 'Unavailable writer fixture');
  const path = `/api/worktrees/${session.worktreeId}/walkthrough`;
  const started = await read(session, {
    method: 'POST',
    path,
    body: {
      base: 'refs/heads/missing-writer-base',
      writer: { provider: 'codex', model: 'removed-model', effort: 'high' },
    },
  });
  const result = await eventually(
    session,
    { method: 'GET', path },
    (body) => record(record(body.walkthrough).state).status === 'failed',
  );
  expect(record(result.walkthrough)).toMatchObject({
    id: started.id,
    writer: { provider: 'codex', model: 'removed-model', effort: 'high' },
    state: {
      status: 'failed',
      failure: {
        kind: 'other',
        message:
          'The walkthrough model codex/removed-model is unavailable. Install the CLI and sign in, or choose another model in walkthrough settings.',
      },
    },
  });
});

const fixtureWriter = {
  provider: 'codex',
  model: 'fixture-model',
  effort: 'medium',
} as const;

test.for(['default', 'project'] as const)(
  'rejects unsupported effort in the %s writer settings without changing the saved writer',
  async (target, { session, server }) => {
    await setFixtureCodexEffort(session, server.manifestPath, false);
    const path =
      target === 'default'
        ? '/api/walkthrough-settings'
        : `/api/projects/${session.projectId}/walkthrough-settings`;
    const settings = (
      writer: Omit<typeof fixtureWriter, 'effort'> & { effort: string },
    ) => (target === 'default' ? writer : { mode: 'manual', writer });
    await read(session, { method: 'PUT', path, body: settings(fixtureWriter) });
    const rejected = await session.send({
      method: 'PUT',
      path,
      body: settings({ ...fixtureWriter, effort: 'high' }),
    });
    expect(rejected.status).toBe(422);
    expect(rejected.body).toMatchObject({
      message: "Fixture model doesn't support high effort.",
    });
    const selected = target === 'default' ? undefined : session.projectId;
    const search = selected === undefined ? '' : `?projectId=${selected}`;
    expect(
      await read(session, {
        method: 'GET',
        path: `/api/walkthrough-settings${search}`,
      }),
    ).toMatchObject({ writer: fixtureWriter });
  },
);

test('reports a saved project effort as unsupported when the installed catalog drops it', async ({
  session,
  server,
}) => {
  await setFixtureCodexEffort(session, server.manifestPath, true);
  const writer = { ...fixtureWriter, effort: 'high' };
  await read(session, {
    method: 'PUT',
    path: `/api/projects/${session.projectId}/walkthrough-settings`,
    body: { mode: 'manual', writer },
  });
  await setFixtureCodexEffort(session, server.manifestPath, false);
  expect(
    await read(session, {
      method: 'GET',
      path: `/api/walkthrough-settings?projectId=${session.projectId}&refresh=true`,
    }),
  ).toMatchObject({
    writer,
    availability: 'unsupported-effort',
  });
});

test('reuses a recent writer catalog and refreshes it on request', async ({
  session,
  server,
}) => {
  await setFixtureCodexEffort(session, server.manifestPath, true);
  const writer = { ...fixtureWriter, effort: 'high' };
  await read(session, {
    method: 'PUT',
    path: `/api/projects/${session.projectId}/walkthrough-settings`,
    body: { mode: 'manual', writer },
  });
  const path = `/api/walkthrough-settings?projectId=${session.projectId}`;
  const lookup = (requestPath: string) =>
    read(session, {
      method: 'GET',
      path: requestPath,
    });
  expect(await lookup(`${path}&refresh=true`)).toMatchObject({
    availability: 'ready',
  });
  await setFixtureCodexEffort(session, server.manifestPath, false);
  expect(await lookup(path)).toMatchObject({ availability: 'ready' });
  expect(await lookup(`${path}&refresh=true`)).toMatchObject({
    availability: 'unsupported-effort',
  });
  expect(await lookup(path)).toMatchObject({
    availability: 'unsupported-effort',
  });
});

test('a removed work profile never resolves to the personal login or a same-name replacement', async ({
  session,
}) => {
  await session.installCodingTool();
  const profiles = '/api/walkthrough-settings/profiles';
  const path =
    '/api/walkthrough-settings?refresh=true&projectId=' + session.projectId;
  const settings = async () =>
    Schema.decodeUnknownSync(walkthroughWriterSettingsSchema)(
      await read(session, { method: 'GET', path }),
    );
  const add = {
    action: 'add',
    provider: 'claude',
    name: 'Claude Work',
    home: '~/.claude-work',
    executable: '',
  };
  await session.read({ method: 'POST', path: profiles, body: add }, 200);
  const profile = (await settings()).profiles?.[0]?.id;
  expect(profile).toBeDefined();
  const writer = {
    provider: 'claude',
    model: 'claude-opus-5-5',
    latest: 'Opus',
    effort: 'high',
    profile,
  };
  await read(session, {
    method: 'PUT',
    path: `/api/projects/${session.projectId}/walkthrough-settings`,
    body: { mode: 'automatic', writer },
  });
  expect(await settings()).toMatchObject({
    writer: { ...writer, model: 'claude-opus-5-6' },
    availability: 'ready',
  });
  const commits = async () =>
    (
      await session.read(
        {
          method: 'GET',
          path: '/api/git/commit-models?projectId=' + session.projectId,
        },
        200,
      )
    ).body;
  expect(await commits()).toEqual([
    { id: `claude:sonnet:${profile}`, label: 'Claude Work / Sonnet' },
    { id: `claude:haiku:${profile}`, label: 'Claude Work / Haiku' },
  ]);
  await session.read(
    { method: 'POST', path: profiles, body: { action: 'remove', id: profile } },
    200,
  );
  await session.read({ method: 'POST', path: profiles, body: add }, 200);
  expect(await settings()).toMatchObject({
    writer,
    availability: 'missing-model',
  });
  expect(await commits()).toEqual([]);
});
