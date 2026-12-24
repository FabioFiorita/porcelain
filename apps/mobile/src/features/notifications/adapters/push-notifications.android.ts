import type { PushPermission } from '../rules/push-permission';

export const pushNotificationsSupported = false;

export function readPushPermission(): Promise<PushPermission> {
  return Promise.resolve('not-asked');
}

export const requestPushPermission = readPushPermission;

export function readPushToken(): Promise<string> {
  return Promise.reject(new Error('Android gets no push notifications.'));
}

export function stopPush(): Promise<void> {
  return Promise.resolve();
}

export function showNotificationsUnless(
  _alreadyShown: (data: unknown) => boolean,
) {
  return () => {};
}

export function onNotificationOpened(_open: (data: unknown) => void) {
  return () => {};
}
