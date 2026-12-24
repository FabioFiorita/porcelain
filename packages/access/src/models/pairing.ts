import type {
  StoredDevice,
  Device,
  DeviceDetailLimits,
  DeviceRoute,
} from './device.ts';
import type { HostPolicy } from './requests.ts';
import type { Redacted } from 'effect';

export type PairingGrant = {
  id: string;
  label: string;
  addresses: string[];
  createdAt: string;
  expiresAt: string;
  trusted?: boolean | undefined;
  canManageSharing?: boolean | undefined;
};

export type StoredPairingGrant = PairingGrant & {
  secretHash: string;
  redeemedAt?: string | undefined;
  revokedAt?: string | undefined;
};

export type PairingRedemption = {
  grant: StoredPairingGrant;
  redeemedAt: string;
  device: StoredDevice;
};

export type PairingGrantKey = { grantId: string };

export type NewPairingGrants = { grants: readonly StoredPairingGrant[] };

export type PairingGrantRevocation = {
  grant: StoredPairingGrant;
  revokedAt: string;
};

export type PairingAttemptBucket = { tokens: number; at: string };

export type PairingAttempts = {
  shared: PairingAttemptBucket | undefined;
  peers: ReadonlyMap<string, PairingAttemptBucket>;
};

export type PairingAttemptLimits = {
  windowMs: number;
  attemptsPerPeer: number;
  attemptsOverall: number;
  maxPeers: number;
};

export type PairingAttemptBudgets<Budget> = {
  sameOrigin: Budget;
  crossOrigin: Budget;
};

export type PairingAttemptTaken = { attempts: PairingAttempts; taken: boolean };

export type PairingReach = {
  port: number;
  policy: HostPolicy;
  origins?: readonly string[] | undefined;
};

export type IssuePairingInput = {
  labels: readonly string[];
  addresses: readonly string[];
  environmentId: string;
  trusted?: boolean | undefined;
  canManageSharing?: boolean | undefined;
};

type PairingLink = {
  addresses: string[];
  code: Redacted.Redacted<string>;
  environmentId: string;
  appOrigin: string;
};

export type IssuedPairingGrant = {
  grant: PairingGrant & { trusted: boolean; canManageSharing: boolean };
  code: Redacted.Redacted<string>;
  link: PairingLink;
};

export type IssuePairingResult = { grants: IssuedPairingGrant[] };

export type IssuePairingOptions = {
  lifetimeMs: number;
  labelLength: number;
  appOrigin: string;
};

export type RedeemPairingInput = {
  code: string;
  platform: string;
  route: DeviceRoute;
  label?: string | undefined;
};

export type RedeemPairingResult = {
  device: Device;
  credential: Redacted.Redacted<string>;
};

export type RedeemPairingOptions = DeviceDetailLimits;

export type RefundPairingAttemptInput = { peer: string; crossOrigin: boolean };

export type RefundPairingAttemptOptions =
  PairingAttemptBudgets<PairingAttemptLimits>;

export type TakePairingAttemptInput = { peer: string; crossOrigin: boolean };

export type TakePairingAttemptOptions =
  PairingAttemptBudgets<PairingAttemptLimits>;

export type RevokePairingGrantInput = { id: string };

export type RevokePairingGrantResult =
  | { kind: 'revoked' }
  | { kind: 'not-revoked' };

export type ListAccessInput = { viewerDeviceId?: string | undefined };

type ListedDevice = Device & {
  trusted: boolean;
  canManageSharing: boolean;
  canEditWaysIn: boolean;
  current?: boolean | undefined;
  lapsed?: boolean | undefined;
};

export type ListAccessResult = {
  grants: (PairingGrant & { trusted: boolean; canManageSharing: boolean })[];
  devices: ListedDevice[];
};
