import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { mkdtemp, writeFile, chmod, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { ConfigProvider, Layer, ManagedRuntime } from 'effect';
import { NodeServices } from '@effect/platform-node';
import { expect, it } from 'vite-plus/test';
import { WalkthroughModelReader } from '@porcelain/walkthroughs/ports';
import { installedWalkthroughModelReaderLayer } from './installed-walkthrough-model-reader.ts';
it('lists signed-in installed writers with the models their CLI reports, and uses each Codex model’s cached effort levels and default', async () => {
  const root = await mkdtemp(join(temporaryRoot, 'writer-models-'));
  const state = join(root, 'signed-in');
  await writeFile(state, 'yes');
  const efforts = ['low', 'medium', 'high', 'xhigh', 'max'];
  const reported = join(root, 'claude-models');
  const report = (models: object[]) =>
    writeFile(
      reported,
      JSON.stringify({
        type: 'control_response',
        response: { subtype: 'success', response: { models } },
      }),
    );
  await writeFile(reported, 'an older CLI');
  const script = `#!${process.execPath}\nconst fs=require('fs');if(process.argv[2]==='login' && process.env.CODEX_HOME!==${JSON.stringify(root)}){process.exit(1)}const signed=fs.readFileSync(${JSON.stringify(state)},'utf8')==='yes';if(process.argv.includes('stream-json')) console.log(fs.readFileSync(${JSON.stringify(reported)},'utf8'));else if(process.argv[2]==='auth') console.log(JSON.stringify({loggedIn:signed}));else process.exitCode=signed?0:1;`;
  await writeFile(join(root, 'claude'), script, { mode: 0o700 });
  await writeFile(join(root, 'codex'), script, { mode: 0o700 });
  await writeFile(
    join(root, 'models_cache.json'),
    JSON.stringify({
      models: [
        {
          slug: 'capable-model',
          display_name: 'Capable',
          visibility: 'list',
          default_reasoning_level: 'persistent',
          supported_reasoning_levels: [
            { effort: 'medium' },
            { effort: 'high' },
            { effort: 'persistent' },
          ],
        },
        { slug: 'hidden-model', display_name: 'Hidden', visibility: 'hide' },
      ],
    }),
  );
  const runtime = ManagedRuntime.make(
    installedWalkthroughModelReaderLayer({
      processDeadlineMs: 2000,
      processGroup: { lingerMs: 20, cleanupMs: 1000, pollMs: 5 },
      codexCacheBytes: 65536,
      claudeOutputBytes: 65536,
      codexOutputBytes: 65536,
      plan: {
        maxGroups: 5,
        maxMessageLength: 100,
        maxPathLength: 100,
        maxPaths: 10,
      },
    }).pipe(
      Layer.provide(NodeServices.layer),
      Layer.provide(
        ConfigProvider.layer(
          ConfigProvider.fromUnknown({ PATH: root, CODEX_HOME: root }),
        ),
      ),
    ),
  );
  try {
    const reader = await runtime.runPromise(WalkthroughModelReader);
    const claude = async () =>
      (await runtime.runPromise(reader.read())).filter(
        (model) => model.provider === 'claude',
      );
    expect((await claude()).map((model) => model.model)).toEqual([
      'opus',
      'claude-opus-5-5',
      'sonnet',
      'haiku',
    ]);
    await report([
      {
        value: 'default',
        resolvedModel: 'claude-opus-5-6',
        displayName: 'Default (recommended)',
        supportedEffortLevels: efforts,
      },
      {
        value: 'opus',
        resolvedModel: 'claude-opus-5-6[1m]',
        displayName: 'Opus 5.6',
        supportedEffortLevels: efforts,
      },
      {
        value: 'sonnet',
        resolvedModel: 'us.anthropic.claude-sonnet-5-6-v1:0',
        displayName: 'Sonnet 5.6',
        supportedEffortLevels: ['low', 'medium', 'later'],
      },
      {
        value: 'claude-opus-5-5',
        displayName: 'Opus 5.5',
        supportedEffortLevels: efforts,
      },
      { value: 'claude-haiku-4-5', displayName: 'Haiku 4.5' },
    ]);
    const listed = await runtime.runPromise(reader.read());
    expect(await claude()).toEqual([
      {
        provider: 'claude',
        model: 'claude-opus-5-6',
        label: 'Opus 5.6',
        family: 'Opus',
        efforts,
        defaultEffort: 'high',
      },
      {
        provider: 'claude',
        model: 'sonnet',
        label: 'Sonnet 5.6',
        family: 'Sonnet',
        efforts: ['low', 'medium'],
        defaultEffort: 'low',
      },
      {
        provider: 'claude',
        model: 'claude-opus-5-5',
        label: 'Opus 5.5',
        family: 'Opus',
        efforts,
        defaultEffort: 'high',
      },
    ]);
    expect(listed.filter((model) => model.provider === 'codex')).toEqual([
      {
        provider: 'codex',
        model: 'capable-model',
        label: 'Capable',
        efforts: ['medium', 'high'],
        defaultEffort: 'medium',
      },
    ]);
    await writeFile(state, 'no');
    expect(await runtime.runPromise(reader.read())).toEqual([]);
    await writeFile(state, 'yes');
    await chmod(join(root, 'codex'), 0o600);
    expect(
      (await runtime.runPromise(reader.read())).map((model) => model.provider),
    ).toEqual(['claude', 'claude', 'claude']);
  } finally {
    await runtime.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
