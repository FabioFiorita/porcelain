import type { RouteState } from '@porcelain/access/models';
import { describe, expect, it } from 'vite-plus/test';
import {
  changedRemoteAccess,
  httpsHosts,
  listenedState,
  tunnelHostname,
} from './remote-access.ts';

describe('tunnelHostname', () => {
  it.each([
    ['porcelain.example.com', 'porcelain.example.com'],
    ['  Porcelain.Example.COM. ', 'porcelain.example.com'],
    ['https://porcelain.example.com', 'porcelain.example.com'],
    ['https://porcelain.example.com/', 'porcelain.example.com'],
    ['203.0.113.example', '203.0.113.example'],
    ['porcelain-x.example.com', 'porcelain-x.example.com'],
  ])('reads %j as the hostname %s', (value, hostname) => {
    expect(tunnelHostname(value, 253)).toBe(hostname);
  });

  it.each([
    ['plain HTTP', 'http://porcelain.example.com'],
    ['a path', 'porcelain.example.com/review'],
    ['a port', 'porcelain.example.com:8443'],
    ['a query', 'https://porcelain.example.com/?next=1'],
    ['credentials', 'user@porcelain.example.com'],
    ['a single label', 'porcelain'],
    ['an IPv4 address', '203.0.113.5'],
    ['an IPv6 address', '[2001:db8::1]'],
    ['a bad label', 'porcelain_.example.com'],
    ['nothing', '   '],
  ])('refuses a hostname with %s', (_, value) => {
    expect(tunnelHostname(value, 253)).toBeUndefined();
  });

  it('refuses a hostname longer than the limit', () => {
    expect(tunnelHostname('porcelain.example.com', 20)).toBeUndefined();
    expect(tunnelHostname('porcelain.example.com', 21)).toBe(
      'porcelain.example.com',
    );
  });
});

describe('changedRemoteAccess', () => {
  const off = { lan: false, tailnet: false, cloudflare: false };

  const home = {
    interfaceName: 'wlp2s0',
    subnet: '192.168.1.0/24',
    gateway: '192.168.1.1',
    gatewayHardware: 'a4:91:b1:0c:7e:11',
  };
  const here = { ...home, address: '192.168.1.20' };

  const tailnet = {
    tailnet: true,
    tailnetHostname: 'laptop.tail0000.ts.net',
  };

  it('changes only the routes the request names', () => {
    expect(
      changedRemoteAccess(
        {
          ...off,
          ...tailnet,
          tailnetPort: 41000,
          cloudflareHostname: 'a.example.com',
        },
        { lan: true },
        253,
        here,
      ),
    ).toEqual({
      kind: 'settings',
      settings: {
        lan: true,
        lanNetwork: home,
        ...tailnet,
        tailnetPort: 41000,
        cloudflare: false,
        cloudflareHostname: 'a.example.com',
      },
    });
  });

  it("turns the tailnet on at this computer's Tailscale name, read in lower case", () => {
    expect(
      changedRemoteAccess(
        off,
        { tailnet: true, tailnetHostname: ' Laptop.Tail0000.ts.net ' },
        253,
      ),
    ).toEqual({ kind: 'settings', settings: { ...off, ...tailnet } });
  });

  it.each(['porcelain.example.com', 'laptop', 'https://laptop.ts.net:8443'])(
    'refuses %j as a Tailscale name, since Tailscale serves HTTPS only at a ts.net name',
    (tailnetHostname) => {
      expect(
        changedRemoteAccess(off, { tailnet: true, tailnetHostname }, 253),
      ).toEqual({ kind: 'invalid-tailnet-hostname' });
    },
  );

  it('forgets the listener port when the tailnet is turned off and keeps its name, so turning it on again picks a free port', () => {
    expect(
      changedRemoteAccess(
        { ...off, ...tailnet, tailnetPort: 41000 },
        { tailnet: false },
        253,
      ),
    ).toEqual({
      kind: 'settings',
      settings: { ...off, tailnetHostname: tailnet.tailnetHostname },
    });
  });

  it('turns Cloudflare on with the hostname it names, written the canonical way', () => {
    expect(
      changedRemoteAccess(
        off,
        { cloudflare: true, cloudflareHostname: 'https://Review.Example.com/' },
        253,
      ),
    ).toEqual({
      kind: 'settings',
      settings: {
        ...off,
        cloudflare: true,
        cloudflareHostname: 'review.example.com',
      },
    });
  });

  it('keeps the saved hostname when Cloudflare is turned off', () => {
    expect(
      changedRemoteAccess(
        { ...off, cloudflare: true, cloudflareHostname: 'a.example.com' },
        { cloudflare: false },
        253,
      ),
    ).toEqual({
      kind: 'settings',
      settings: { ...off, cloudflareHostname: 'a.example.com' },
    });
  });

  it('refuses a hostname it cannot read, even while Cloudflare stays off', () => {
    expect(
      changedRemoteAccess(
        off,
        { cloudflareHostname: 'http://a.example.com' },
        253,
      ),
    ).toEqual({ kind: 'invalid-hostname' });
  });
});

describe('listenedState', () => {
  it('is on at every bound address, with IPv6 addresses in brackets', () => {
    expect(
      listenedState({
        port: 4173,
        bound: ['192.168.1.20', 'fd00::9'],
      }),
    ).toEqual({
      kind: 'on',
      urls: ['http://192.168.1.20:4173', 'http://[fd00::9]:4173'],
    });
  });

  it('stays on when only some addresses could be bound', () => {
    expect(
      listenedState({
        port: 4173,
        bound: ['10.0.0.7'],
        failure: 'address-in-use',
      }),
    ).toEqual({ kind: 'on', urls: ['http://10.0.0.7:4173'] });
  });

  it('fails with the reason the listener gave when nothing could be bound', () => {
    expect(
      listenedState({ port: 4173, bound: [], failure: 'address-in-use' }),
    ).toEqual({ kind: 'failed', reason: 'address-in-use' });
    expect(listenedState({ port: 4173, bound: [] })).toEqual({
      kind: 'failed',
      reason: 'address-unavailable',
    });
  });
});

describe('httpsHosts', () => {
  const settings = {
    lan: false,
    tailnet: true,
    tailnetHostname: 'laptop.tail0000.ts.net',
    cloudflare: true,
    cloudflareHostname: 'porcelain.example.com',
  };
  const on = { kind: 'on' as const, urls: [] };
  const routes = (tailnet: RouteState) => ({
    states: { lan: { kind: 'off' as const }, tailnet, cloudflare: on },
    origins: [],
    tailnetProxy: {
      hostname: 'laptop.tail0000.ts.net',
      address: '127.0.0.1',
      port: 41000,
    },
  });
  const throughTailnet = { localAddress: '127.0.0.1', localPort: 41000 };
  const mainListener = { localAddress: '127.0.0.1', localPort: 4173 };

  it.each<[string, RouteState]>([
    ['on', on],
    ['being checked', { kind: 'starting' }],
    ['unanswered', { kind: 'failed', reason: 'unreachable' }],
  ])(
    'names the tunnel hostname, and the Tailscale name for a request on the listener Tailscale forwards to while the tailnet is %s',
    (_, tailnet) => {
      expect(httpsHosts(settings, routes(tailnet), throughTailnet)).toEqual([
        'porcelain.example.com',
        'laptop.tail0000.ts.net',
      ]);
    },
  );

  it('names no Tailscale name for a request on any other listener, so a forward to the wrong port is never answered as the tailnet', () => {
    expect(httpsHosts(settings, routes(on), mainListener)).toEqual([
      'porcelain.example.com',
    ]);
  });

  it('names no Tailscale name while the tailnet has no listener', () => {
    expect(
      httpsHosts(
        settings,
        {
          states: {
            lan: { kind: 'off' },
            tailnet: { kind: 'off' },
            cloudflare: on,
          },
          origins: [],
        },
        throughTailnet,
      ),
    ).toEqual(['porcelain.example.com']);
  });
});
