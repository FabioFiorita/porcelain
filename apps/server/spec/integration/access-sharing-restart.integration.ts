import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import {
  NetworkAddressReader,
  RouteListenerRunner,
} from '@porcelain/access/ports';
import { Duration, Effect, Layer, ManagedRuntime } from 'effect';
import { TestClock } from 'effect/testing';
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

const LAN_CHECK_INTERVAL_MS = 100;
const warning = [
  'Warning: LAN sharing uses unencrypted HTTP.',
  'Anyone on the same network can read what Porcelain shows and the device credentials it sends. For an encrypted connection, use Tailscale.',
  'Configure Tailscale with porcelain share tailscale <hostname>.',
];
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
);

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

function testCli(root: string, onNetwork: () => boolean) {
  const startServer = composeServer({
    githubReader: ghPullRequestReaderLayer,
    networkAddressReader: () =>
      Layer.succeed(NetworkAddressReader, {
        list: () => (onNetwork() ? lanDiscovery.list() : []),
        defaultRoutes: () => lanDiscovery.defaultRoutes(),
      }),
    routeListenerRunner: isolatedLanListener,
    tunnelProbe: () =>
      new ScriptedTunnelProbe(() =>
        Effect.succeed({ kind: 'unreachable' as const }),
      ).layer,
  });
  return (args: readonly string[], stdout: (line: string) => void) =>
    runCli(
      [...args, '--data-directory', join(root, 'state')],
      { PORCELAIN_PROJECT_HOME: root },
      {
        homeDirectory: root,
        currentDirectory: root,
        stdout,
        startServer: (settings, host) =>
          startServer(
            {
              ...settings,
              limits: {
                ...settings.limits,
                jobs: {
                  ...settings.limits.jobs,
                  openRemoteRoutes: Duration.millis(LAN_CHECK_INTERVAL_MS),
                },
              },
            },
            host,
          ),
      },
    );
}

async function serve(
  clock: ManagedRuntime.ManagedRuntime<TestClock.TestClock, never>,
  cli: ReturnType<typeof testCli>,
  port: string,
  flags: readonly string[] = [],
) {
  const ready = Promise.withResolvers<void>();
  const abort = new AbortController();
  const stdout: string[] = [];
  const running = clock.runPromiseExit(
    cli(['serve', '--port', port, ...flags], (output) => {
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
    disclosure: 'banner',
  },
  {
    name: 'starts quietly when saved LAN sharing is off',
    saved: false,
    flags: [],
    disclosure: 'none',
  },
  {
    name: 'prints once after joining the network with saved LAN sharing on',
    saved: true,
    flags: [],
    disclosure: 'after joining',
  },
  {
    name: 'warns for --lan while managed LAN is saved off',
    saved: false,
    flags: ['--lan'],
    disclosure: 'banner',
  },
  {
    name: 'prints one disclosure when both startup and managed LAN can listen',
    saved: true,
    flags: ['--lan'],
    disclosure: 'banner',
  },
])('$name', async ({ saved, flags, disclosure }) => {
  const root = await mkdtemp(join(temporaryRoot, 'pc-lan-restart-'));
  const clock = ManagedRuntime.make(TestClock.layer());
  const joinsLater = disclosure === 'after joining';
  let connected = true;
  let discoveryReads = 0;
  const cli = testCli(root, () => {
    discoveryReads += 1;
    return connected;
  });
  let application: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    application = await serve(clock, cli, '0');
    const port = new URL(application.address).port;
    if (saved) {
      const status: string[] = [];
      const code = await Effect.runPromise(
        cli(['share', 'lan', 'on'], (line) => status.push(line)),
      );
      expect(code, status.join('')).toBe(0);
      expect(status.join('')).toContain(`http://[::1]:${port}`);
    }
    await application.stop();
    connected = !joinsLater;
    application = await serve(clock, cli, port, flags);
    const { stdout } = application;
    const socket = stdout.find((line) => line.startsWith('Owner socket: '));
    expect(socket).toBeDefined();
    const banner = [
      `Porcelain listening at ${application.address}`,
      ...(disclosure === 'banner' ? warning : []),
      socket,
      'Pair a device with: porcelain pair <name> --address <origin>',
    ];
    expect(stdout).toEqual(banner);

    expect((await fetch(`http://127.0.0.1:${port}/api/health`)).status).toBe(
      200,
    );
    const lanHealth = () => fetch(`http://[::1]:${port}/api/health`);
    const readStatus = async () => {
      const lines: string[] = [];
      const code = await Effect.runPromise(
        cli(['share'], (line) => lines.push(line)),
      );
      expect(code).toBe(0);
      return lines.join('');
    };
    if (joinsLater) {
      expect(await readStatus()).toContain('Managed LAN  paused');
      await expect(lanHealth()).rejects.toThrow();
      connected = true;
      await clock.runPromise(TestClock.adjust(LAN_CHECK_INTERVAL_MS));
    }
    if (saved) {
      await vi.waitFor(
        async () => {
          expect(await readStatus()).toContain(
            `Managed LAN  on  http://[::1]:${port}`,
          );
          expect((await lanHealth()).status).toBe(200);
          if (joinsLater) expect(stdout).toEqual([...banner, ...warning]);
        },
        { timeout: 2_000 },
      );
    } else {
      expect(await readStatus()).toContain('Managed LAN  off');
      await expect(lanHealth()).rejects.toThrow();
    }
    const settledDiscoveryReads = discoveryReads;
    await clock.runPromise(TestClock.adjust(3 * LAN_CHECK_INTERVAL_MS));
    expect(discoveryReads - settledDiscoveryReads).toBe(3);
    expect(stdout).toEqual([...banner, ...(joinsLater ? warning : [])]);
  } finally {
    await application?.stop();
    await clock.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
