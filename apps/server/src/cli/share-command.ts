import { Effect } from 'effect';
import { isNonLoopbackHttpAddress } from '@porcelain/access/rules';
import {
  type ReadRemoteAccessResponse,
  type RemoteAccessChange,
} from '@porcelain/contracts/access';
import type { Limits } from '../config/limits.ts';
import { LAN_WARNING_LINES } from './lan-disclosure.ts';
import type { ShareAction } from './settings.ts';
import { ownerClient, ownerRequest } from './owner-client.ts';

type Output = {
  stdout: (message: string) => void;
  stderr: (message: string) => void;
};

type RouteName = keyof ReadRemoteAccessResponse['routes'];
type Route = ReadRemoteAccessResponse['routes'][RouteName];
type FailureReason = Extract<Route['status'], { kind: 'failed' }>['reason'];

const ROUTES: readonly { name: RouteName; label: string }[] = [
  { name: 'lan', label: 'Managed LAN' },
  { name: 'tailnet', label: 'Tailscale' },
  { name: 'cloudflare', label: 'Cloudflare' },
];
const STARTUP_LAN_LABEL = 'Startup LAN';
const statusWidth = Math.max(
  STARTUP_LAN_LABEL.length,
  ...ROUTES.map(({ label }) => label.length),
);

function statusLine(label: string, value: string): string {
  return `  ${label.padEnd(statusWidth)}  ${value}`;
}

function printable(value: string): string {
  return value.replace(/\p{Cc}/gu, '?');
}

function failure(reason: FailureReason, hostname: string | undefined): string {
  const where = hostname === undefined ? '' : ` ${printable(hostname)}`;
  switch (reason) {
    case 'address-in-use':
      return 'another program already listens at this address';
    case 'address-unavailable':
      return 'this computer no longer has that address';
    case 'unreachable':
      return `nothing reaches this server at${where || ' its address'}`;
    case 'other-server':
      return `another server answers at${where || ' its address'}`;
  }
}

function hostnameOf(
  access: ReadRemoteAccessResponse,
  route: RouteName,
): string | undefined {
  if (route === 'tailnet') return access.tailnetHostname;
  if (route === 'cloudflare') return access.cloudflareHostname;
  return undefined;
}

function state(access: ReadRemoteAccessResponse, route: RouteName): string {
  const { enabled, status } = access.routes[route];
  switch (status.kind) {
    case 'off':
      return enabled ? 'on, not started yet' : 'off';
    case 'starting':
      return 'checking';
    case 'on':
      return `on  ${status.urls.map(printable).join('  ')}`;
    case 'paused':
      return 'paused: this computer is on another network than the one it was turned on for';
    case 'failed':
      return `failed: ${failure(status.reason, hostnameOf(access, route))}`;
  }
}

function report(access: ReadRemoteAccessResponse): string {
  const serviceUrl = printable(access.serviceUrl);
  const lines = [`Porcelain at ${serviceUrl}`];
  const startupLan = isNonLoopbackHttpAddress(access.serviceUrl);
  if (startupLan)
    lines.push(statusLine(STARTUP_LAN_LABEL, `on  ${serviceUrl}`));
  for (const { name, label } of ROUTES)
    lines.push(statusLine(label, state(access, name)));
  const lan = access.routes.lan;
  if (startupLan || lan.enabled || lan.status.kind === 'on')
    lines.push('', ...LAN_WARNING_LINES);
  if (startupLan)
    lines.push(
      'To close the startup LAN listener, restart with porcelain serve --host 127.0.0.1.',
    );
  const network = access.lanNetwork ?? access.localNetwork;
  if (network !== undefined)
    lines.push(
      '',
      `LAN subnet: ${printable(network.subnet)} through ${printable(network.interfaceName)}`,
    );
  if (access.tailnetHostname !== undefined)
    lines.push(`Tailscale name: ${printable(access.tailnetHostname)}`);
  if (access.tailnetTarget !== undefined)
    lines.push(
      'Run once on this computer so Tailscale forwards to Porcelain:',
      `  tailscale serve --bg --https=443 ${printable(access.tailnetTarget)}`,
    );
  if (access.cloudflareHostname !== undefined)
    lines.push(`Cloudflare hostname: ${printable(access.cloudflareHostname)}`);
  return `${lines.join('\n')}\n`;
}

function change(
  action: ShareAction,
  current: ReadRemoteAccessResponse,
): RemoteAccessChange | undefined {
  switch (action.kind) {
    case 'show':
      return undefined;
    case 'lan':
      return { lan: action.on };
    case 'tailnet':
      return action.hostname === undefined
        ? { tailnet: false }
        : { tailnet: true, tailnetHostname: action.hostname };
    case 'cloudflare':
      return action.hostname === undefined
        ? { cloudflare: false }
        : { cloudflare: true, cloudflareHostname: action.hostname };
    case 'check': {
      const { lan, tailnet, cloudflare } = current.routes;
      if (!lan.enabled && !tailnet.enabled && !cloudflare.enabled)
        return undefined;
      return {
        ...(lan.enabled ? { lan: true } : {}),
        ...(tailnet.enabled ? { tailnet: true } : {}),
        ...(cloudflare.enabled ? { cloudflare: true } : {}),
      };
    }
  }
}

function settling(access: ReadRemoteAccessResponse): boolean {
  return ROUTES.some(({ name }) => {
    const { enabled, status } = access.routes[name];
    return status.kind === 'starting' || (!enabled && status.kind !== 'off');
  });
}

function touched(action: ShareAction): readonly RouteName[] {
  switch (action.kind) {
    case 'show':
      return [];
    case 'check':
      return ROUTES.map(({ name }) => name);
    case 'lan':
    case 'tailnet':
    case 'cloudflare':
      return [action.kind];
  }
}

function failing(
  access: ReadRemoteAccessResponse,
  routes: readonly RouteName[],
): boolean {
  return routes.some(
    (name) =>
      access.routes[name].enabled &&
      access.routes[name].status.kind === 'failed',
  );
}

const readSharing = Effect.fn('readSharing')(function* (
  dataDirectory: string,
  limits: Limits,
) {
  return yield* ownerRequest(
    (yield* ownerClient(
      dataDirectory,
      limits.owner.requestTimeoutMs,
    )).remoteAccess.readRemoteAccess(),
  );
});

const settled = Effect.fn('settled')(function* (
  dataDirectory: string,
  changed: ReadRemoteAccessResponse,
  limits: Limits,
) {
  const polls = limits.cli.shareSettleMs / limits.cli.sharePollMs;
  let access = changed;
  for (let poll = 0; poll < polls && settling(access); poll += 1) {
    yield* Effect.sleep(limits.cli.sharePollMs);
    access = yield* readSharing(dataDirectory, limits);
  }
  return access;
});

export const shareRemoteAccess = Effect.fn('shareRemoteAccess')(function* (
  dataDirectory: string,
  action: ShareAction,
  output: Output,
  limits: Limits,
) {
  const current = yield* readSharing(dataDirectory, limits);
  const requested = change(action, current);
  if (requested === undefined) {
    output.stdout(report(current));
    if (action.kind === 'check')
      output.stderr('No managed sharing routes to check.\n');
    return action.kind === 'check' ? 1 : 0;
  }
  const changed = yield* ownerRequest(
    (yield* ownerClient(
      dataDirectory,
      limits.owner.requestTimeoutMs,
    )).remoteAccess.setRemoteAccess({
      payload: { expected: current.editing.fingerprint, change: requested },
    }),
  );
  const access = yield* settled(dataDirectory, changed, limits);
  output.stdout(report(access));
  if (settling(access))
    output.stdout(
      'Still checking; run porcelain share to see how it settles.\n',
    );
  return failing(access, touched(action)) ? 1 : 0;
});
