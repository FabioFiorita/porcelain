import Constants from 'expo-constants';
import { WALKTHROUGHS_CHANNEL } from '@porcelain/contracts/access';
import {
  AndroidImportance,
  getNotificationChannelAsync,
  setNotificationChannelAsync,
  type NotificationPermissionsStatus,
} from 'expo-notifications';
import type { PushPermission } from '../rules/push-permission';

export const pushNotificationsSupported =
  Constants.expoConfig?.android?.googleServicesFile !== undefined;
export const pushService = 'Google';

export async function prepareToAsk() {
  await setNotificationChannelAsync(WALKTHROUGHS_CHANNEL, {
    name: 'Walkthroughs',
    importance: AndroidImportance.HIGH,
  });
}

export async function pushPermission({
  granted,
}: NotificationPermissionsStatus): Promise<PushPermission> {
  const madeWhenFirstTurnedOn =
    await getNotificationChannelAsync(WALKTHROUGHS_CHANNEL);
  if (madeWhenFirstTurnedOn === null) return 'not-asked';
  const blocked = madeWhenFirstTurnedOn.importance === AndroidImportance.NONE;
  return granted && !blocked ? 'allowed' : 'refused';
}
