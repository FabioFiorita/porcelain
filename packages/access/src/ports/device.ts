import { type Effect, Context } from 'effect';
import type {
  DeviceKey,
  DeviceManagementPermission,
  DevicePushToken,
  DeviceRevocation,
  DeviceSighting,
  DeviceTrust,
  DeviceWaysInPermission,
  StoredDevice,
  DesktopSession as DesktopSessionShape,
  AuthenticateDeviceOptions as AuthenticateDeviceOptionsShape,
} from '../models/device.ts';

export interface DeviceStore {
  find(input: DeviceKey): Effect.Effect<StoredDevice | undefined>;
  list(): Effect.Effect<StoredDevice[]>;
  markRevoked(input: DeviceRevocation): Effect.Effect<void>;
  recordSighting(input: DeviceSighting): Effect.Effect<void>;
  recordTrust(input: DeviceTrust): Effect.Effect<void>;
  recordPushToken(input: DevicePushToken): Effect.Effect<void>;
  recordManagementPermission(
    input: DeviceManagementPermission,
  ): Effect.Effect<void>;
  recordWaysInPermission(input: DeviceWaysInPermission): Effect.Effect<void>;
}

export const DeviceStore = Context.Service<
  '@porcelain/access/DeviceStore',
  DeviceStore
>('@porcelain/access/DeviceStore');

export interface DeviceSightingStore {
  find(input: DeviceKey): StoredDevice | undefined;
  save(input: DeviceSighting): void;
  take(): StoredDevice[];
  remove(input: DeviceKey): void;
}

export const DeviceSightingStore = Context.Service<
  '@porcelain/access/DeviceSightingStore',
  DeviceSightingStore
>('@porcelain/access/DeviceSightingStore');

export const DesktopSession = Context.Service<
  '@porcelain/access/DesktopSession',
  DesktopSessionShape | undefined
>('@porcelain/access/DesktopSession');

export const AuthenticateDeviceOptions = Context.Service<
  '@porcelain/access/AuthenticateDeviceOptions',
  AuthenticateDeviceOptionsShape
>('@porcelain/access/AuthenticateDeviceOptions');
