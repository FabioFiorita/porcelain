import { ENVIRONMENT_PROTOCOL } from '@porcelain/contracts/shared';
import { Redacted } from 'effect';
import { describe, expect, it } from 'vite-plus/test';
import {
  connectionRoutes,
  connectionRouteTitle,
  operationJournalKey,
  parseRemotes,
  readingConnectionNotice,
  remoteStatus,
  remoteWritesAvailable,
  remoteStatusNote,
  serializeRemotes,
  withConnectionRoutes,
  withRemote,
} from './remotes.ts';
const environmentId = '1bc3e6b1-f849-4176-93b2-850147d4ebb3';
const remote = {
  environmentId,
  name: 'home-server',
  address: 'http://192.0.2.10:4738',
  credential: Redacted.make('pcd_secret'),
};
const environment = {
  environmentId,
  name: 'home-server',
  version: '1.2.0',
  protocol: ENVIRONMENT_PROTOCOL,
};

describe('remoteStatus', () => {
  it.each([
    [undefined, { kind: 'checking' }],
    [{ kind: 'unauthorized' as const }, { kind: 'needs-pairing' }],
    [{ kind: 'unreachable' as const }, { kind: 'offline' }],
    [
      { kind: 'described' as const, environment },
      { kind: 'online', name: 'home-server', version: '1.2.0' },
    ],
    [
      {
        kind: 'described' as const,
        environment: { ...environment, environmentId: 'another' },
      },
      { kind: 'other-server' },
    ],
    [
      {
        kind: 'described' as const,
        environment: { ...environment, protocol: ENVIRONMENT_PROTOCOL - 1 },
      },
      { kind: 'incompatible', update: 'computer' },
    ],
    [
      {
        kind: 'described' as const,
        environment: { ...environment, protocol: ENVIRONMENT_PROTOCOL + 1 },
      },
      { kind: 'incompatible', update: 'app' },
    ],
  ])('turns the answer %j into %j', (answer, status) => {
    expect(remoteStatus(remote, answer)).toEqual(status);
  });
});

describe('remoteWritesAvailable', () => {
  it('allows writes only while the computer answers', () => {
    expect(remoteWritesAvailable({ kind: 'online', name: 'Beelink' })).toBe(
      true,
    );
    expect(
      (
        [
          { kind: 'checking' },
          { kind: 'reconnecting' },
          { kind: 'offline' },
          { kind: 'needs-pairing' },
          { kind: 'other-server' },
          { kind: 'incompatible', update: 'computer' },
        ] as const
      ).filter(remoteWritesAvailable),
    ).toEqual([]);
  });
});

describe('remoteStatusNote', () => {
  it('explains each unusable remote without naming the kind of device reading it', () => {
    expect(
      (
        [
          { kind: 'offline' },
          { kind: 'needs-pairing' },
          { kind: 'other-server' },
          { kind: 'incompatible', update: 'computer' },
          { kind: 'incompatible', update: 'app' },
        ] as const
      ).map(remoteStatusNote),
    ).toEqual([
      'It did not answer. Check that it runs and that this device reaches its address.',
      'It no longer accepts this app. Run porcelain pair on it and add the new link.',
      'Another Porcelain answers at this address now, so this app stays away from it.',
      'It runs an older Porcelain than this app. Update Porcelain on that computer.',
      'It runs a newer Porcelain than this app. Update this app.',
    ]);
  });

  it('adds nothing while checking or once the remote answers', () => {
    expect([
      remoteStatusNote({ kind: 'checking' }),
      remoteStatusNote({ kind: 'online', name: 'home-server' }),
    ]).toEqual([undefined, undefined]);
  });
});

describe('readingConnectionNotice', () => {
  it('shows nothing while the computer answers', () => {
    expect(
      readingConnectionNotice({ kind: 'online', name: 'Beelink' }),
    ).toBeUndefined();
  });

  it('keeps one reconnecting title while retries alternate between kinds', () => {
    const reconnecting = {
      title: 'Reconnecting',
      interrupted: true,
      repair: false,
    };
    expect(readingConnectionNotice({ kind: 'checking' })).toEqual(reconnecting);
    expect(readingConnectionNotice({ kind: 'reconnecting' })).toEqual(
      reconnecting,
    );
    expect(readingConnectionNotice({ kind: 'offline' })).toEqual(reconnecting);
  });

  it('offers pairing only when the computer refuses this device', () => {
    expect(readingConnectionNotice({ kind: 'needs-pairing' })).toEqual({
      title: 'Needs pairing',
      interrupted: false,
      repair: true,
    });
    expect(readingConnectionNotice({ kind: 'other-server' })).toEqual({
      title: 'Another server answers',
      interrupted: false,
      repair: false,
    });
    expect(
      readingConnectionNotice({ kind: 'incompatible', update: 'computer' }),
    ).toEqual({
      title: 'Update needed',
      interrupted: false,
      repair: false,
    });
  });
});

describe('parseRemotes', () => {
  it('keeps the saved remotes that are complete and drops the rest', () => {
    expect(
      parseRemotes([
        { ...remote, credential: 'pcd_secret' },
        { ...remote, credential: '' },
        'junk',
        null,
      ]),
    ).toEqual([remote]);
  });

  it('reads nothing from a value that is not a list', () => {
    expect(parseRemotes({ remotes: [remote] })).toEqual([]);
  });
});

describe('withRemote', () => {
  it('keeps the LAN pairing when a second route pairs to the same computer', () => {
    const tailnet = {
      ...remote,
      address: 'https://server.example.ts.net',
      credential: Redacted.make('tailnet-secret'),
      deviceId: 'tailnet-device',
    };
    expect(withRemote([remote], tailnet)).toEqual([
      {
        ...remote,
        alternateRoutes: [
          {
            address: tailnet.address,
            credential: tailnet.credential,
            deviceId: tailnet.deviceId,
          },
        ],
      },
    ]);
  });
});

it('restores both route credentials and preference after serialization, including legacy single-route data', () => {
  const tailnet = {
    ...remote,
    address: 'https://development.example.ts.net',
    credential: Redacted.make('tailnet-secret'),
  };
  const saved = withRemote([remote], tailnet);
  expect(parseRemotes(JSON.parse(serializeRemotes(saved)))).toEqual(saved);
  expect(parseRemotes(JSON.parse(serializeRemotes([remote])))).toEqual([
    remote,
  ]);
});

it('orders saved connections and labels LAN and Tailscale addresses', () => {
  const alternative = {
    address: 'https://development.example.ts.net',
    credential: Redacted.make('tailnet-secret'),
  };
  const saved = { ...remote, alternateRoutes: [alternative] };
  expect(connectionRoutes(saved).map((route) => route.address)).toEqual([
    remote.address,
    alternative.address,
  ]);
  expect(connectionRouteTitle('http://192.168.1.2:4738')).toBe('LAN');
  expect(connectionRouteTitle(alternative.address)).toBe('Tailscale');
  expect(connectionRouteTitle('https://development.example.com')).toBe(
    'Network',
  );
  expect(withConnectionRoutes(saved, [alternative, remote])).toEqual({
    environmentId,
    name: remote.name,
    ...alternative,
    alternateRoutes: [
      { address: remote.address, credential: remote.credential },
    ],
  });
});

it('keeps the legacy Git journal identity when the preferred connection changes or is removed', () => {
  const original = { ...remote, deviceId: 'lan-device' };
  const tailnet = {
    address: 'https://development.example.ts.net',
    credential: Redacted.make('tailnet-secret'),
    deviceId: 'tailnet-device',
  };
  const expected = JSON.stringify([
    environmentId,
    original.address,
    'lan-device',
  ]);
  expect(operationJournalKey(original)).toBe(expected);
  const preferred = withConnectionRoutes(original, [tailnet, original]);
  expect(operationJournalKey(preferred)).toBe(expected);
  const removed = withConnectionRoutes(preferred, [original]);
  expect(operationJournalKey(removed)).toBe(expected);
  expect(
    operationJournalKey(
      parseRemotes(JSON.parse(serializeRemotes([preferred])))[0]!,
    ),
  ).toBe(expected);
});
