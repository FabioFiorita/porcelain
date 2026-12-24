import type { NotificationPermissionsStatus } from 'expo-notifications';

export const pushNotificationsSupported = true;
export const pushService = 'Apple';

export async function prepareToAsk() {}

export async function neverAsked({
  granted,
  canAskAgain,
}: NotificationPermissionsStatus) {
  return !granted && canAskAgain;
}
