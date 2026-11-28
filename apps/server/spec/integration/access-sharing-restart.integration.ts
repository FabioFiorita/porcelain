import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { RouteListenerRunner } from '@porcelain/access/ports';
import { Effect, Layer } from 'effect';
import { mkdtemp, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import { join } from 'node:path';
import { expect, vi } from 'vite-plus/test';
import { httpRouteListenerRunnerLayer } from '../../src/adapters/access/http-route-listener-runner.ts';
import { ghPullRequestReaderLayer } from '../../src/adapters/reviews/gh-pull-request-reader.ts';
import { composeServer } from '../../src/bootstrap/compose-server.ts';
import { runCli } from '../../src/bootstrap/main.ts';
import { FixedNetworkAddressReader } from '../fakes/fixed-network-address-reader.ts';
import { ScriptedTunnelProbe } from '../fakes/scripted-tunnel-probe.ts';
import { test } from '../kit/server-test.ts';

const lanDiscovery = new FixedNetworkAddressReader(
  [
    {
      interfaceName: 'eth0',
      address: '192.168.1.20',
      family: 'IPv4',
      internal: false,
      physical: true,
      netmask: '255.255.255.0',
      cidr: '192.168.1.20/24',
    },
  ],
  [
    {
      interfaceName: 'eth0',
      metric: 100,
      gateway: '192.168.1.1',
      gatewayHardware: '02:00:5e:10:00:01',
    },
  ],
).layer;

function isolatedLanListener(target: () => Server) {
  return Layer.effect(
    RouteListenerRunner,
    Effect.map(RouteListenerRunner, (runner) => ({
      close: (input) => runner.close(input),
      listen: (input) =>
        runner.listen(
          input.route === 'lan'
            ? { ...input, addresses: input.addresses.map(() => '::1') }
            : input,
        ),
    })),
  ).pipe(Layer.provide(httpRouteListenerRunnerLayer(target)));
}

const startServer = composeServer({
  githubReader: ghPullRequestReaderLayer,
  networkAddressReader: () => lanDiscovery,
  routeListenerRunner: isolatedLanListener,
  tunnelProbe: () =>
    new ScriptedTunnelProbe(() =>
      Effect.succeed({ kind: 'unreachable' as const }),
    ).layer,
});

function cli(
  root: string,
  args: readonly string[],
  stdout: (line: string) => void,
) {
  return runCli(
    [...args, '--data-directory', join(root, 'state')],
    { PORCELAIN_PROJECT_HOME: root },
    { homeDirectory: root, currentDirectory: root, startServer, stdout },
  );
}

async function serve(
  root: string,
  port: string,
  flags: readonly string[] = [],
) {
  const ready = Promise.withResolvers<void>();
  const abort = new AbortController();
  const stdout: string[] = [];
  const running = Effect.runPromiseExit(
    cli(root, ['serve', '--port', port, ...flags], (output) => {
      stdout.push(output.trimEnd());
      if (output.startsWith('Pair a device with')) ready.resolve();
    }),
    { signal: abort.signal },
  );
  async function stop() {
    abort.abort();
    await running;
  }
  try {
    await Promise.race([ready.promise, running]);
    const address = stdout[0]?.match(
      /^Porcelain listening at (http:\/\/[^\s]+)$/,
    )?.[1];
    if (address === undefined) throw new Error('Porcelain did not start');
    return { address, stdout, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}

test.each([
  {
    name: 'restores saved LAN sharing and prints the disclosure once',
    saved: true,
    flags: [],
    warns: true,
  },
  {
    name: 'starts quietly when saved LAN sharing is off',
    saved: false,
    flags: [],
    warns: false,
  },
  {
    name: 'prints one disclosure when both startup and managed LAN can listen',
    saved: true,
    flags: ['--lan'],
    warns: true,
  },
])('$name', async ({ saved, flags, warns }) => {
  const root = await mkdtemp(join(temporaryRoot, 'pc-lan-restart-'));
  let application: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    application = await serve(root, '0');
    const port = new URL(application.address).port;
    if (saved) {
      const status: string[] = [];
      const code = await Effect.runPromise(
        cli(root, ['share', 'lan', 'on'], (line) => status.push(line)),
      );
      expect(code, status.join('')).toBe(0);
      expect(status.join('')).toContain(`http://[::1]:${port}`);
    }
    await application.stop();
    application = await serve(root, port, flags);
    const { stdout } = application;
    const warning = [
      'Warning: LAN sharing uses unencrypted HTTP.',
      'Anyone on the same network can read what Porcelain shows and the device credentials it sends. For an encrypted connection, use Tailscale.',
      'Configure Tailscale with porcelain share tailscale <hostname>.',
    ];
    const socket = stdout.find((line) => line.startsWith('Owner socket: '));
    expect(socket).toBeDefined();
    expect(stdout).toEqual([
      `Porcelain listening at ${application.address}`,
      ...(warns ? warning : []),
      socket,
      'Pair a device with: porcelain pair <name> --address <origin>',
    ]);

    expect((await fetch(`http://127.0.0.1:${port}/api/health`)).status).toBe(
      200,
    );
    const lanHealth = () => fetch(`http://[::1]:${port}/api/health`);
    if (saved)
      await vi.waitFor(async () =>
        expect((await lanHealth()).status).toBe(200),
      );
    else await expect(lanHealth()).rejects.toThrow();
  } finally {
    await application?.stop();
    await rm(root, { recursive: true, force: true });
  }
});
