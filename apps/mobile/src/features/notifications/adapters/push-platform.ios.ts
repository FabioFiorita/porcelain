import type { NotificationPermissionsStatus } from 'expo-notifications';
import type { PushPermission } from '../rules/push-permission';

export const pushNotificationsSupported = true;
export const pushService = 'Apple';

export async function prepareToAsk() {}

export async function pushPermission({
  granted,
  canAskAgain,
}: NotificationPermissionsStatus): Promise<PushPermission> {
  if (granted) return 'allowed';
  return canAskAgain ? 'not-asked' : 'refused';
}
