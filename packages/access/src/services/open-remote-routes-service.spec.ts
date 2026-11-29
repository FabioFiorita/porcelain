import {
  RemoteAccessStore,
  ManagedLanStatusReporter,
  RouteStateStore,
  NetworkAddressReader,
  RouteListenerRunner,
  TunnelProbe,
  RemoteRouteOptions,
} from '@porcelain/access/ports';
import { Effect } from 'effect';
import { describe, expect, it } from 'vite-plus/test';
import type { NetworkAddress, RouteState } from '@porcelain/access/models';
import { FixedNetworkAddressReader } from '../../spec/fakes/fixed-network-address-reader.ts';
import { FixedTunnelProbe } from '../../spec/fakes/fixed-tunnel-probe.ts';
import { InMemoryRemoteAccessStore } from '../../spec/fakes/in-memory-remote-access-store.ts';
import { InMemoryRouteListenerRunner } from '../../spec/fakes/in-memory-route-listener-runner.ts';
import { InMemoryRouteStateStore } from '../../spec/fakes/in-memory-route-state-store.ts';
import { FixedRouteListenerRunner } from '../../spec/fakes/fixed-route-listener-runner.ts';
import {
  HOME_ROUTER_HARDWARE,
  routesVia,
} from '../../spec/fixtures/default-routes.ts';
import { OpenRemoteRoutesService } from './open-remote-routes-service.ts';

const environmentId = 'environment-here';

function address(
  interfaceName: string,
  cidr: string,
  physical = false,
): NetworkAddress {
  const [value = ''] = cidr.split('/');
  return {
    interfaceName,
    address: value,
    family: value.includes(':') ? 'IPv6' : 'IPv4',
    internal: false,
    physical,
    netmask: cidr.endsWith('/16') ? '255.255.0.0' : '255.255.255.0',
    cidr,
  };
}

const machine = [
  address('wlp2s0', '192.168.1.20/24', true),
  address('docker0', '172.17.0.1/16'),
  address('virbr0', '192.168.122.1/24'),
  address('tun0', '10.8.0.51/24'),
  address('tailscale0', '100.64.0.9/32'),
];
const home = {
  interfaceName: 'wlp2s0',
  subnet: '192.168.1.0/24',
  gateway: '192.168.1.1',
  gatewayHardware: HOME_ROUTER_HARDWARE,
};
const lanAtHome = {
  lan: true,
  lanNetwork: home,
  tailnet: false,
  cloudflare: false,
};

function setup(options: { refusing?: boolean } = {}) {
  const reportedLan: RouteState['kind'][] = [];
  const settings = new InMemoryRemoteAccessStore();
  const routes = new InMemoryRouteStateStore();
  const addresses = new FixedNetworkAddressReader(
    machine,
    routesVia('wlp2s0', HOME_ROUTER_HARDWARE),
  );
  const listeners = new InMemoryRouteListenerRunner(4173, 41000, []);
  const probe = new FixedTunnelProbe({ kind: 'answered', environmentId });
  const service = Effect.runSync(
    OpenRemoteRoutesService.pipe(
      Effect.provide(OpenRemoteRoutesService.layer),
      Effect.provideService(RemoteAccessStore, settings),
      Effect.provideService(ManagedLanStatusReporter, {
        report: (status) =>
          Effect.sync(() => {
            reportedLan.push(status);
          }),
      }),
      Effect.provideService(RouteStateStore, routes),
      Effect.provideService(NetworkAddressReader, addresses),
      Effect.provideService(
        RouteListenerRunner,
        options.refusing
          ? new FixedRouteListenerRunner(4173, 'address-in-use')
          : listeners,
      ),
      Effect.provideService(TunnelProbe, probe),
      Effect.provideService(RemoteRouteOptions, {
        loopbackAddress: '127.0.0.1',
      }),
    ),
  );
  const open = () => Effect.runPromise(service.execute({ environmentId }));
  const close = () =>
    Effect.runPromise(service.execute({ environmentId, closing: true }));
  return {
    settings,
    routes,
    addresses,
    listeners,
    probe,
    open,
    close,
    reportedLan,
  };
}

const tailnetName = 'laptop.tail0000.ts.net';
const tailnetOnly = {
  lan: false,
  tailnet: true,
  tailnetHostname: tailnetName,
  cloudflare: false,
};

describe('OpenRemoteRoutesService', () => {
  it.each([
    { status: 'on', saved: true, onNetwork: true, refusing: false },
    { status: 'paused', saved: true, onNetwork: false, refusing: false },
    { status: 'failed', saved: true, onNetwork: true, refusing: true },
    { status: 'off', saved: false, onNetwork: true, refusing: false },
  ])(
    'reports $status once while the managed LAN status is steady',
    async ({ status, saved, onNetwork, refusing }) => {
      const { settings, addresses, open, reportedLan } = setup({ refusing });
      if (saved) await Effect.runPromise(settings.save(lanAtHome));
      if (!onNetwork) addresses.replace(machine, []);
      await open();
      await open();
      expect(reportedLan).toEqual([status]);
    },
  );

  it('keeps every route off and listens nowhere while nothing is turned on', async () => {
    const { routes, listeners, open } = setup();
    await open();

    expect(routes.read()).toEqual({
      states: {
        lan: { kind: 'off' },
        tailnet: { kind: 'off' },
        cloudflare: { kind: 'off' },
      },
      origins: [],
    });
    expect(listeners.bound({ route: 'lan' })).toEqual([]);
  });

  it('listens on the local network only at its address on the network it was turned on for, never on Docker, libvirt or VPN interfaces', async () => {
    const { settings, routes, listeners, open } = setup();
    await Effect.runPromise(settings.save(lanAtHome));
    await open();

    expect(listeners.bound({ route: 'lan' })).toEqual(['192.168.1.20']);
    expect(routes.read()).toEqual({
      states: {
        lan: { kind: 'on', urls: ['http://192.168.1.20:4173'] },
        tailnet: { kind: 'off' },
        cloudflare: { kind: 'off' },
      },
      origins: ['http://192.168.1.20:4173'],
    });
  });

  it('answers the tailnet through a loopback listener of its own once this server answers at the Tailscale name, records its port and offers the name for pairing', async () => {
    const { settings, routes, listeners, open } = setup();
    await Effect.runPromise(settings.save(tailnetOnly));
    await open();

    expect(listeners.bound({ route: 'tailnet' })).toEqual(['127.0.0.1']);
    expect((await Effect.runPromise(settings.read())).tailnetPort).toBe(41000);
    expect(routes.read()).toEqual({
      states: {
        lan: { kind: 'off' },
        tailnet: { kind: 'on', urls: [`https://${tailnetName}`] },
        cloudflare: { kind: 'off' },
      },
      origins: [`https://${tailnetName}`],
      tailnetProxy: {
        hostname: tailnetName,
        address: '127.0.0.1',
        port: 41000,
      },
    });
  });

  it('listens on its recorded port again after a restart, so the forward the owner set up in Tailscale keeps working', async () => {
    const { settings, routes, open } = setup();
    await Effect.runPromise(
      settings.save({ ...tailnetOnly, tailnetPort: 39000 }),
    );
    await open();

    expect((await Effect.runPromise(settings.read())).tailnetPort).toBe(39000);
    expect(routes.read().tailnetProxy).toEqual({
      hostname: tailnetName,
      address: '127.0.0.1',
      port: 39000,
    });
  });

  it.each([
    [{ kind: 'unreachable' } as const, 'unreachable'],
    [
      { kind: 'answered', environmentId: 'somewhere-else' } as const,
      'other-server',
    ],
    [{ kind: 'foreign' } as const, 'other-server'],
  ])(
    'fails the tailnet when the Tailscale name answers %j, keeping its listener for the forward the owner has yet to set up',
    async (answer, reason) => {
      const { settings, routes, listeners, probe, open } = setup();
      probe.replace(answer);
      await Effect.runPromise(settings.save(tailnetOnly));
      await open();

      expect(routes.read()).toEqual({
        states: {
          lan: { kind: 'off' },
          tailnet: { kind: 'failed', reason },
          cloudflare: { kind: 'off' },
        },
        origins: [],
        tailnetProxy: {
          hostname: tailnetName,
          address: '127.0.0.1',
          port: 41000,
        },
      });
      expect(listeners.bound({ route: 'tailnet' })).toEqual(['127.0.0.1']);
    },
  );

  it('fails the tailnet without asking its name when another program holds its recorded port, keeping the port it told the owner', async () => {
    const { settings, routes, open } = setup({ refusing: true });
    await Effect.runPromise(
      settings.save({ ...tailnetOnly, tailnetPort: 39000 }),
    );
    await open();

    expect(routes.read()).toEqual({
      states: {
        lan: { kind: 'off' },
        tailnet: { kind: 'failed', reason: 'address-in-use' },
        cloudflare: { kind: 'off' },
      },
      origins: [],
    });
    expect((await Effect.runPromise(settings.read())).tailnetPort).toBe(39000);
  });

  it('keeps a checked tailnet as it was until its settings change, rather than asking again on every pass', async () => {
    const { settings, routes, probe, open } = setup();
    await Effect.runPromise(settings.save(tailnetOnly));
    await open();
    probe.replace({ kind: 'unreachable' });
    await open();

    expect(routes.read().states.tailnet).toEqual({
      kind: 'on',
      urls: [`https://${tailnetName}`],
    });
  });

  it('asks the Tailscale name again on every pass while it fails, showing the failure meanwhile, and turns the tailnet on once it answers', async () => {
    const { settings, routes, probe, open } = setup();
    probe.replace({ kind: 'unreachable' });
    await Effect.runPromise(settings.save(tailnetOnly));
    await open();
    await open();
    expect(routes.read().states.tailnet).toEqual({
      kind: 'failed',
      reason: 'unreachable',
    });

    probe.replace({ kind: 'answered', environmentId });
    await open();
    expect(routes.read().states.tailnet).toEqual({
      kind: 'on',
      urls: [`https://${tailnetName}`],
    });
  });

  it('stops listening for Tailscale when the tailnet is turned off', async () => {
    const { settings, routes, listeners, open } = setup();
    await Effect.runPromise(settings.save(tailnetOnly));
    await open();
    await Effect.runPromise(
      settings.save({
        ...(await Effect.runPromise(settings.read())),
        tailnet: false,
      }),
    );
    await open();

    expect(listeners.bound({ route: 'tailnet' })).toEqual([]);
    expect(routes.read()).toEqual({
      states: {
        lan: { kind: 'off' },
        tailnet: { kind: 'off' },
        cloudflare: { kind: 'off' },
      },
      origins: [],
    });
  });

  it('closes every route when the server stops, keeping what the owner turned on', async () => {
    const { settings, routes, listeners, open, close } = setup();
    await Effect.runPromise(
      settings.save({ ...lanAtHome, ...tailnetOnly, lan: true }),
    );
    await open();
    await close();

    expect(listeners.bound({ route: 'lan' })).toEqual([]);
    expect(listeners.bound({ route: 'tailnet' })).toEqual([]);
    expect(await Effect.runPromise(settings.read())).toEqual({
      ...lanAtHome,
      ...tailnetOnly,
      lan: true,
      tailnetPort: 41000,
    });
    expect(routes.read().origins).toEqual([]);
  });

  it('follows a new address the computer gets on the same network', async () => {
    const { settings, routes, addresses, listeners, open } = setup();
    await Effect.runPromise(settings.save(lanAtHome));
    await open();
    addresses.replace([address('wlp2s0', '192.168.1.44/24', true)]);
    await open();

    expect(listeners.bound({ route: 'lan' })).toEqual(['192.168.1.44']);
    expect(routes.read().states.lan).toEqual({
      kind: 'on',
      urls: ['http://192.168.1.44:4173'],
    });
  });

  it('pauses on another network, listening nowhere and offering nothing for pairing, and listens again back on its own network', async () => {
    const { settings, routes, addresses, listeners, open } = setup();
    await Effect.runPromise(settings.save(lanAtHome));
    await open();

    addresses.replace([address('wlp2s0', '10.0.0.7/24', true)]);
    await open();
    expect(listeners.bound({ route: 'lan' })).toEqual([]);
    expect(routes.read()).toMatchObject({
      states: { lan: { kind: 'paused' } },
      origins: [],
    });

    addresses.replace(machine);
    await open();
    expect(listeners.bound({ route: 'lan' })).toEqual(['192.168.1.20']);
  });

  it('pauses on a network with the same addresses reached through another interface', async () => {
    const { settings, routes, addresses, listeners, open } = setup();
    await Effect.runPromise(settings.save(lanAtHome));
    addresses.replace(
      [address('enp3s0', '192.168.1.20/24', true)],
      routesVia('enp3s0', HOME_ROUTER_HARDWARE),
    );
    await open();

    expect(listeners.bound({ route: 'lan' })).toEqual([]);
    expect(routes.read().states.lan).toEqual({ kind: 'paused' });
  });

  it('pauses on a café network with the same interface, subnet and router address but another router', async () => {
    const { settings, routes, addresses, listeners, open } = setup();
    await Effect.runPromise(settings.save(lanAtHome));
    addresses.replace(machine, routesVia('wlp2s0', '10:20:30:40:50:60'));
    await open();

    expect(listeners.bound({ route: 'lan' })).toEqual([]);
    expect(routes.read().states.lan).toEqual({ kind: 'paused' });
  });

  it('pauses while it cannot read the hardware address of the router, rather than guess the network', async () => {
    const { settings, routes, addresses, listeners, open } = setup();
    await Effect.runPromise(settings.save(lanAtHome));
    addresses.replace(machine, routesVia('wlp2s0'));
    await open();

    expect(listeners.bound({ route: 'lan' })).toEqual([]);
    expect(routes.read().states.lan).toEqual({ kind: 'paused' });
  });

  it('pauses while the computer is on no network', async () => {
    const { settings, routes, addresses, listeners, open } = setup();
    await Effect.runPromise(settings.save(lanAtHome));
    addresses.replace(machine, []);
    await open();

    expect(listeners.bound({ route: 'lan' })).toEqual([]);
    expect(routes.read().states.lan).toEqual({ kind: 'paused' });
  });

  it('pauses a local network that was turned on before its network was recorded', async () => {
    const { settings, routes, listeners, open } = setup();
    await Effect.runPromise(
      settings.save({ lan: true, tailnet: false, cloudflare: false }),
    );
    await open();

    expect(listeners.bound({ route: 'lan' })).toEqual([]);
    expect(routes.read().states.lan).toEqual({ kind: 'paused' });
  });

  it('stops listening on a route that was turned off', async () => {
    const { settings, routes, listeners, open } = setup();
    await Effect.runPromise(settings.save(lanAtHome));
    await open();
    await Effect.runPromise(
      settings.save({ lan: false, tailnet: false, cloudflare: false }),
    );
    await open();

    expect(listeners.bound({ route: 'lan' })).toEqual([]);
    expect(routes.read()).toMatchObject({
      states: { lan: { kind: 'off' } },
      origins: [],
    });
  });

  it('fails a route with the reason its addresses could not be bound', async () => {
    const { settings, routes, open } = setup({ refusing: true });
    await Effect.runPromise(settings.save(lanAtHome));
    await open();

    expect(routes.read().states.lan).toEqual({
      kind: 'failed',
      reason: 'address-in-use',
    });
  });

  it('turns Cloudflare on once this server answers through the tunnel hostname', async () => {
    const { settings, routes, open } = setup();
    await Effect.runPromise(
      settings.save({
        lan: false,
        tailnet: false,
        cloudflare: true,
        cloudflareHostname: 'porcelain.example.com',
      }),
    );
    await open();

    expect(routes.read()).toMatchObject({
      states: {
        cloudflare: { kind: 'on', urls: ['https://porcelain.example.com'] },
      },
      origins: ['https://porcelain.example.com'],
    });
  });

  it('fails Cloudflare when another server or nothing answers at the hostname', async () => {
    const { settings, routes, probe, open } = setup();
    await Effect.runPromise(
      settings.save({
        lan: false,
        tailnet: false,
        cloudflare: true,
        cloudflareHostname: 'porcelain.example.com',
      }),
    );
    probe.replace({ kind: 'answered', environmentId: 'somewhere-else' });
    await open();
    expect(routes.read().states.cloudflare).toEqual({
      kind: 'failed',
      reason: 'other-server',
    });

    routes.save({
      states: { ...routes.read().states, cloudflare: { kind: 'starting' } },
      origins: [],
    });
    probe.replace({ kind: 'unreachable' });
    await open();
    expect(routes.read().states.cloudflare).toEqual({
      kind: 'failed',
      reason: 'unreachable',
    });
  });

  it('keeps a checked tunnel as it was until its settings change, rather than asking again on every pass', async () => {
    const { settings, routes, probe, open } = setup();
    await Effect.runPromise(
      settings.save({
        lan: false,
        tailnet: false,
        cloudflare: true,
        cloudflareHostname: 'porcelain.example.com',
      }),
    );
    await open();
    probe.replace({ kind: 'unreachable' });
    await open();

    expect(routes.read().states.cloudflare).toEqual({
      kind: 'on',
      urls: ['https://porcelain.example.com'],
    });
  });
});
