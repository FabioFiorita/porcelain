import type { StoredDevice } from '../models/device.ts';

function idleMilliseconds(device: StoredDevice, now: string): number {
  return Date.parse(now) - Date.parse(device.lastSeenAt);
}

export function deviceRevoked(device: StoredDevice): boolean {
  return device.revokedAt !== undefined;
}

export function deviceTrusted(device: StoredDevice | undefined): boolean {
  return (
    device !== undefined && !deviceRevoked(device) && device.trusted === true
  );
}

export function sightingDue(device: StoredDevice, now: string): boolean {
  return idleMilliseconds(device, now) > 0;
}

export function deviceLapsed(
  device: StoredDevice,
  now: string,
  unusedLifetimeMs: number,
): boolean {
  return idleMilliseconds(device, now) >= unusedLifetimeMs;
}

export function deviceUsable(
  device: StoredDevice,
  now: string,
  unusedLifetimeMs: number,
): boolean {
  if (deviceRevoked(device)) return false;
  if (Date.parse(device.createdAt) > Date.parse(now)) return false;
  return (
    idleMilliseconds(device, now) >= 0 &&
    !deviceLapsed(device, now, unusedLifetimeMs)
  );
}

export function sighted(
  device: StoredDevice,
  seenAt: string,
  address: string | undefined,
): StoredDevice {
  return { ...device, lastSeenAt: seenAt, lastSeenAddress: address };
}
