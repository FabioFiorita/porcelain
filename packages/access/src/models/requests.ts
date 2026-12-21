import type { DeviceRoute } from './device.ts';

export type CheckLocalRequestInput = {
  host: string | undefined;
  route: DeviceRoute;
  remoteAddress: string | undefined;
  localAddress: string | undefined;
  headers: readonly string[];
  origin?: string | undefined;
  referer?: string | undefined;
  fetchSite?: string | undefined;
};

export type CheckLocalRequestResult = { kind: 'local' } | { kind: 'remote' };

type CrossOriginPolicy = 'refused' | 'bearer' | 'ticket' | 'anyone';

type PresentedCredential = 'bearer' | 'ticket' | 'none';

export type CheckRequestOriginInput = {
  host: string | undefined;
  origin: string | undefined;
  method: string;
  scheme: string;
  localAddress: string | undefined;
  localPort: number | undefined;
  allowedHosts: readonly string[];
  requireSameOrigin: boolean;
  crossOrigin: CrossOriginPolicy;
  credential: PresentedCredential;
};

export type RequestOriginRefusal =
  | { kind: 'host-malformed' }
  | { kind: 'host-not-allowed'; hostname: string }
  | { kind: 'origin-required' }
  | { kind: 'origin-opaque' }
  | { kind: 'origin-malformed' }
  | { kind: 'cross-origin'; origin: string };

export type CheckRequestOriginResult =
  | { kind: 'allowed'; crossOrigin: boolean }
  | { kind: 'refused'; refusal: RequestOriginRefusal };

export type IdentifyRequestClientInput = {
  host: string | undefined;
  scheme: string;
  peerAddress: string;
  localAddress: string | undefined;
  localPort: number | undefined;
  connectingAddress: string | undefined;
  forwardedFor: string | undefined;
};

export type RequestClient = {
  route: DeviceRoute;
  address: string;
  secure: boolean;
  tunnelHostname?: string | undefined;
};

export type RequestAuthority = {
  hostname: string;
  port: string | undefined;
};

export type HostPolicy = {
  allowedHosts: readonly string[];
  localAddresses: readonly string[];
};
