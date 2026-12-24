import { Schema } from 'effect';

export type DeviceRoute = 'loopback' | 'lan' | 'tailnet' | 'tunnel';

export type Device = {
  id: string;
  label: string;
  platform: string;
  createdAt: string;
  lastSeenAt: string;
  lastSeenAddress?: string | undefined;
  route: DeviceRoute;
  routeInferred?: boolean | undefined;
  trusted?: boolean | undefined;
  canManageSharing?: boolean | undefined;
  canEditWaysIn?: boolean | undefined;
};

export type StoredDevice = Device & {
  secretHash: string;
  revokedAt?: string | undefined;
  pushToken?: string | undefined;
};

export type DeviceDetailLimits = {
  labelLength: number;
  platformLength: number;
};

export type DeviceKey = { deviceId: string };

export type DeviceSighting = { device: StoredDevice };

export type DeviceRevocation = { device: StoredDevice; revokedAt: string };

export type DeviceTrust = { device: StoredDevice; trusted: boolean };

export type DevicePushToken = {
  device: StoredDevice;
  token: string | undefined;
};

export type DeviceManagementPermission = {
  device: StoredDevice;
  allowed: boolean;
};

export type DeviceWaysInPermission = { device: StoredDevice; allowed: boolean };

export type Viewer = { kind: 'owner' } | { kind: 'device'; deviceId: string };

export type AuthenticateDeviceInput = {
  credential: string;
  route: DeviceRoute;
  address?: string | undefined;
};

export type RecognizeDeviceInput =
  | AuthenticateDeviceInput
  | (EndDeviceAccessInput & { route: 'any'; address?: undefined });

export type EndDeviceAccessInput = { credential: string };

export type AuthenticatedDevice = { deviceId: string };

type DeviceEnding = 'revoked' | 'unused' | 'other-way-in';

export type AuthenticateDeviceResult =
  | { kind: 'authenticated'; deviceId: string }
  | { kind: 'refused'; ended?: DeviceEnding | undefined };

export type AuthenticateDeviceOptions = { unusedLifetimeMs: number };

export type RevokeDeviceInput = {
  id: string;
  links: 'cancelled' | 'kept';
};

export type RevokeDeviceResult = { kind: 'revoked' } | { kind: 'not-revoked' };

export type SetPushTokenInput = {
  viewer: Viewer;
  token: string | undefined;
};

export type SetDeviceTrustInput = { id: string; trusted: boolean };

export type SetDeviceTrustResult = { id: string; trusted: boolean };

const setManagementPermissionSchema = Schema.Struct({
  id: Schema.String,
  allowed: Schema.Boolean,
});
export type SetManagementPermissionInput =
  typeof setManagementPermissionSchema.Type;
export type SetManagementPermissionResult =
  typeof setManagementPermissionSchema.Type;

export type DesktopSession = {
  deviceId: string;
  secretHash: string;
};
