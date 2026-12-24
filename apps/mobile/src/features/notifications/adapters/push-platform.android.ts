import Constants from 'expo-constants';
import { WALKTHROUGHS_CHANNEL } from '@porcelain/contracts/access';
import {
  AndroidImportance,
  getNotificationChannelAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';

export const pushNotificationsSupported =
  Constants.expoConfig?.android?.googleServicesFile !== undefined;
export const pushService = 'Google';

export async function prepareToAsk() {
  await setNotificationChannelAsync(WALKTHROUGHS_CHANNEL, {
    name: 'Walkthroughs',
    importance: AndroidImportance.HIGH,
  });
}

export async function neverAsked() {
  const madeWhenFirstTurnedOn =
    await getNotificationChannelAsync(WALKTHROUGHS_CHANNEL);
  return madeWhenFirstTurnedOn === null;
}
