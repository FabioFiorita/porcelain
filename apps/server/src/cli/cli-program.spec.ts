import { NodeServices } from '@effect/platform-node';
import { expect, it } from '@effect/vitest';
import { ConfigProvider, Console, Effect, Layer } from 'effect';
import { quietLanDisclosure } from '../../spec/fakes/quiet-lan-disclosure.ts';
import {
  EnvironmentSettings,
  type PorcelainEnvironment,
} from '../config/environment-settings.ts';
import { runCli } from '../bootstrap/main.ts';
import { cliProgram } from './cli-program.ts';
import { CliOperations } from './operations.ts';
import { CliInvocation } from './settings.ts';

function agentCli(
  args: readonly string[],
  environment: PorcelainEnvironment = {},
) {
  const calls: { operation: string; input: unknown }[] = [];
  const output: string[] = [];
  const stdout: string[] = [];
  const stderr: string[] = [];
  const record = (operation: string, input: unknown) =>
    Effect.sync(() => {
      calls.push({ operation, input });
    });
  const operations = Layer.succeed(CliOperations, {
    serve: (input) => record('serve', input),
    status: (input) => record('status', input).pipe(Effect.as(0)),
    pair: (input) => record('pair', input),
    devices: (input) => record('devices', input),
    revoke: (input) => record('revoke', input).pipe(Effect.as(1)),
    trust: (input) => record('trust', input),
    share: (input) => record('share', input).pipe(Effect.as(0)),
    service: (input) => record('service', input),
    comments: (input) => record('comments', input),
    walkthrough: (input) => record('walkthrough', input),
    open: (input) => record('open', input).pipe(Effect.as(0)),
    traceSummary: (input) => record('traceSummary', input).pipe(Effect.as(0)),
  });
  const console: Console.Console = {
    ...globalThis.console,
    log: (...values: readonly unknown[]) => {
      const message = values.join(' ');
      stdout.push(message);
      output.push(message);
    },
    error: (...values: readonly unknown[]) => {
      const message = values.join(' ');
      stderr.push(message);
      output.push(message);
    },
  };
  return cliProgram(args, '1.2.3').pipe(
    Effect.provide(
      Layer.mergeAll(
        operations,
        EnvironmentSettings.layer,
        Layer.succeed(CliInvocation, {
          homeDirectory: '/home/agent',
          webRoot: '/build/web',
        }),
        ConfigProvider.layer(ConfigProvider.fromEnvRecord({ ...environment })),
        NodeServices.layer,
      ),
    ),
    Effect.provideService(Console.Console, console),
    Effect.map((code) => ({ code, calls, output, stdout, stderr })),
  );
}

it.effect(
  'serves by default with CLI settings overriding environment settings',
  () =>
    Effect.gen(function* () {
      const result = yield* agentCli(
        [
          '--host',
          'localhost',
          '--port=0',
          '--allow-host',
          'agent.example',
          '--allow-host',
          'tablet.example',
        ],
        {
          PORCELAIN_HOST: '127.0.0.1',
          PORCELAIN_PORT: '8123',
          PORCELAIN_PROJECT_HOME: '/projects',
          PORCELAIN_ALLOWED_HOSTS: 'remote.example',
        },
      );
      expect(result.code).toBe(0);
      expect(result.calls).toHaveLength(1);
      expect(result.calls[0]).toMatchObject({
        operation: 'serve',
        input: {
          host: 'localhost',
          port: 0,
          projectHome: '/projects',
          dataDirectory: '/home/agent/.porcelain',
          webRoot: '/build/web',
          allowedHosts: [
            'localhost',
            'agent.example',
            'tablet.example',
            'remote.example',
          ],
        },
      });
    }),
);

it.effect(
  'dispatches an explicit LAN serve with an isolated data directory',
  () =>
    Effect.gen(function* () {
      const result = yield* agentCli([
        'serve',
        '--lan',
        '--data-directory=/tmp/agent-server',
      ]);
      expect(result.code).toBe(0);
      expect(result.calls).toHaveLength(1);
      expect(result.calls[0]).toMatchObject({
        operation: 'serve',
        input: { host: '0.0.0.0', dataDirectory: '/tmp/agent-server' },
      });
    }),
);

it.each([
  {
    name: 'discloses --lan in the banner with managed LAN off',
    args: ['--lan'],
    environment: {},
    address: '0.0.0.0',
    discloseInBanner: true,
  },
  {
    args: [],
    name: 'discloses a LAN PORCELAIN_HOST in the banner with managed LAN off',
    environment: { PORCELAIN_HOST: '192.168.1.21' },
    address: '192.168.1.21',
    discloseInBanner: true,
  },
  {
    name: 'stays quiet on default loopback with managed LAN off',
    args: [],
    environment: {},
    address: '127.0.0.1',
    discloseInBanner: false,
  },
])('$name', async ({ args, environment, address, discloseInBanner }) => {
  const ready = Promise.withResolvers<void>();
  const abort = new AbortController();
  const output: string[] = [];
  const runtime = Effect.runPromiseExit(
    runCli(['serve', ...args], environment, {
      homeDirectory: '/home/agent',
      startServer: (settings) =>
        Effect.succeed({
          address: `http://${settings.host.includes(':') ? `[${settings.host}]` : settings.host}:4173`,
          socketPath: '/tmp/fixture.sock',
          lanDisclosure: quietLanDisclosure,
          close: () => Effect.void,
        }),
      stdout: (message) => {
        output.push(message);
        if (message.startsWith('Pair a device with')) ready.resolve();
      },
    }),
    { signal: abort.signal },
  );
  try {
    await Promise.race([ready.promise, runtime]);
    expect(output).toContain(`Porcelain listening at http://${address}:4173\n`);
    if (discloseInBanner)
      expect(output.slice(1, 4)).toEqual([
        'Warning: LAN sharing uses unencrypted HTTP.\n',
        'Anyone on the same network can read what Porcelain shows and the device credentials it sends. For an encrypted connection, use Tailscale.\n',
        'Configure Tailscale with porcelain share tailscale <hostname>.\n',
      ]);
    else expect(output.join('')).not.toContain('unencrypted HTTP');
  } finally {
    abort.abort();
    await runtime;
  }
});

it.effect(
  'pairs every named device with the normalized origins and trust requested by the agent',
  () =>
    Effect.gen(function* () {
      const result = yield* agentCli([
        'pair',
        'iPhone',
        'iPad',
        '--address',
        'http://localhost:3000/',
        '--address',
        'https://remote.example',
        '--trusted',
      ]);
      expect(result.code).toBe(0);
      expect(result.calls).toEqual([
        {
          operation: 'pair',
          input: {
            dataDirectory: '/home/agent/.porcelain',
            labels: ['iPhone', 'iPad'],
            addresses: ['http://localhost:3000', 'https://remote.example'],
            trusted: true,
          },
        },
      ]);
    }),
);

it.effect('fails pairing before dispatch when an address has credentials', () =>
  Effect.gen(function* () {
    const result = yield* agentCli([
      'pair',
      'iPad',
      '--address',
      'https://owner:secret@remote.example',
    ]);
    expect(result.code).toBe(1);
    expect(result.calls).toEqual([]);
  }),
);

it.effect('keeps a failed revoke observable through the exit code', () =>
  Effect.gen(function* () {
    const result = yield* agentCli(['revoke', 'missing-id']);
    expect(result.code).toBe(1);
    expect(result.calls).toEqual([
      {
        operation: 'revoke',
        input: { dataDirectory: '/home/agent/.porcelain', id: 'missing-id' },
      },
    ]);
  }),
);

it.effect('prints review comments as Markdown, or JSON with a flag', () =>
  Effect.gen(function* () {
    const markdown = yield* agentCli(['comments']);
    const json = yield* agentCli([
      'comments',
      '--json',
      '--data-directory',
      '/tmp/agent-data',
    ]);
    expect([markdown.code, json.code]).toEqual([0, 0]);
    expect([...markdown.calls, ...json.calls]).toEqual([
      {
        operation: 'comments',
        input: { dataDirectory: '/home/agent/.porcelain', json: false },
      },
      {
        operation: 'comments',
        input: { dataDirectory: '/tmp/agent-data', json: true },
      },
    ]);
  }),
);

it.effect(
  'opens this folder by default, or the folder or pull request link given',
  () =>
    Effect.gen(function* () {
      const here = yield* agentCli(['open']);
      const pull = yield* agentCli([
        'open',
        'https://github.com/example/widgets/pull/42',
        '--print-url',
        '--desktop',
      ]);
      expect([here.code, pull.code]).toEqual([0, 0]);
      expect([...here.calls, ...pull.calls]).toEqual([
        {
          operation: 'open',
          input: {
            dataDirectory: '/home/agent/.porcelain',
            target: '.',
            printUrl: false,
            desktop: false,
          },
        },
        {
          operation: 'open',
          input: {
            dataDirectory: '/home/agent/.porcelain',
            target: 'https://github.com/example/widgets/pull/42',
            printUrl: true,
            desktop: true,
          },
        },
      ]);
    }),
);

it.effect('removes trust through the same operation with trusted false', () =>
  Effect.gen(function* () {
    const result = yield* agentCli([
      'untrust',
      'phone-id',
      '--data-directory',
      '/tmp/agent-data',
    ]);
    expect(result.code).toBe(0);
    expect(result.calls).toEqual([
      {
        operation: 'trust',
        input: {
          dataDirectory: '/tmp/agent-data',
          id: 'phone-id',
          trusted: false,
        },
      },
    ]);
  }),
);

it.effect(
  'turns off Cloudflare sharing through the declared route command',
  () =>
    Effect.gen(function* () {
      const result = yield* agentCli([
        'share',
        'cloudflare',
        'off',
        '--data-directory',
        '/tmp/agent-data',
      ]);
      expect(result.code).toBe(0);
      expect(result.calls).toEqual([
        {
          operation: 'share',
          input: {
            dataDirectory: '/tmp/agent-data',
            action: { kind: 'cloudflare', hostname: undefined },
          },
        },
      ]);
    }),
);

it.effect('keeps service downgrade permission specific to update', () =>
  Effect.gen(function* () {
    const result = yield* agentCli(['service', 'install', '--allow-downgrade']);
    expect(result.code).toBe(1);
    expect(result.calls).toEqual([]);
  }),
);

it.effect(
  'dispatches an explicitly permitted service downgrade to update',
  () =>
    Effect.gen(function* () {
      const result = yield* agentCli([
        'service',
        'update',
        '--allow-downgrade',
      ]);
      expect(result.code).toBe(0);
      expect(result.calls).toEqual([
        {
          operation: 'service',
          input: {
            dataDirectory: '/home/agent/.porcelain',
            action: 'update',
            port: 3000,
            allowDowngrade: true,
          },
        },
      ]);
    }),
);

it.effect('refuses to install a remotely listening owner service', () =>
  Effect.gen(function* () {
    const result = yield* agentCli(['service', 'install', '--lan']);
    expect(result.code).toBe(1);
    expect(result.calls).toEqual([]);
  }),
);

it.effect('reads status from the configured data directory', () =>
  Effect.gen(function* () {
    const result = yield* agentCli(['status'], {
      PORCELAIN_DATA_DIRECTORY: '/tmp/agent-data',
    });
    expect(result.code).toBe(0);
    expect(result.calls).toEqual([
      { operation: 'status', input: { dataDirectory: '/tmp/agent-data' } },
    ]);
  }),
);

it.effect('turns the trace summary window into milliseconds', () =>
  Effect.gen(function* () {
    const result = yield* agentCli(
      ['trace', 'summary', '--since', '2h', '--limit', '5'],
      { PORCELAIN_DATA_DIRECTORY: '/tmp/agent-data' },
    );
    expect(result.code).toBe(0);
    expect(result.calls).toEqual([
      {
        operation: 'traceSummary',
        input: {
          dataDirectory: '/tmp/agent-data',
          windowMs: 7_200_000,
          limit: 5,
        },
      },
    ]);
  }),
);

it.effect('rejects a trace window without a unit before dispatch', () =>
  Effect.gen(function* () {
    const result = yield* agentCli(['trace', 'summary', '--since', '30']);
    expect(result.code).toBe(1);
    expect(result.stderr.join('\n')).toContain(
      'Window must be a number and a unit, such as 30m, 2h or 1d',
    );
    expect(result.calls).toEqual([]);
  }),
);

it.effect(
  'shows native help without reading invalid application configuration or dispatching work',
  () =>
    Effect.gen(function* () {
      const result = yield* agentCli(['--help'], {
        PORCELAIN_PORT: 'broken',
        PORCELAIN_HOST: 'bad host',
      });
      expect(result.code).toBe(0);
      expect(result.calls).toEqual([]);
      expect(result.output.join('\n')).toContain('porcelain');
      expect(result.output.join('\n')).toContain('SUBCOMMANDS');
    }),
);

it.effect('retains the help command as native generated help', () =>
  Effect.gen(function* () {
    const result = yield* agentCli(['help']);
    expect(result.code).toBe(0);
    expect(result.calls).toEqual([]);
    expect(result.output.join('\n')).toContain('SUBCOMMANDS');
  }),
);

it.effect(
  'applies the shared data directory when it precedes the route subcommand',
  () =>
    Effect.gen(function* () {
      const result = yield* agentCli([
        'share',
        '--data-directory',
        '/tmp/agent-data',
        'lan',
        'on',
      ]);
      expect(result.code).toBe(0);
      expect(result.calls).toEqual([
        {
          operation: 'share',
          input: {
            dataDirectory: '/tmp/agent-data',
            action: { kind: 'lan', on: true },
          },
        },
      ]);
    }),
);

it.effect(
  'inherits the shared data directory when it precedes the application command',
  () =>
    Effect.gen(function* () {
      const result = yield* agentCli([
        '--data-directory',
        '/tmp/agent-data',
        'status',
      ]);
      expect(result.code).toBe(0);
      expect(result.calls).toEqual([
        { operation: 'status', input: { dataDirectory: '/tmp/agent-data' } },
      ]);
    }),
);

it.effect(
  'keeps the configured listen port when installing the local owner service',
  () =>
    Effect.gen(function* () {
      const result = yield* agentCli(['service', 'install'], {
        PORCELAIN_PORT: '8123',
      });
      expect(result.code).toBe(0);
      expect(result.calls).toEqual([
        {
          operation: 'service',
          input: {
            dataDirectory: '/home/agent/.porcelain',
            action: 'install',
            port: 8123,
            allowDowngrade: false,
          },
        },
      ]);
    }),
);

it.effect('rejects the removed mcp command without running an operation', () =>
  Effect.gen(function* () {
    const result = yield* agentCli(['mcp']);
    expect(result.code).toBe(1);
    expect(result.calls).toEqual([]);
  }),
);
