import Constants from 'expo-constants';
import {
  AndroidImportance,
  getNotificationChannelAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';

// The computer sends to this channel: apps/server/src/adapters/access/expo-push-sender.ts.
const CHANNEL = 'walkthroughs';

export const pushNotificationsSupported =
  Constants.expoConfig?.android?.googleServicesFile !== undefined;
export const pushService = 'Google';

export async function prepareToAsk() {
  await setNotificationChannelAsync(CHANNEL, {
    name: 'Walkthroughs',
    importance: AndroidImportance.HIGH,
  });
}

// Android 12 and older grant notifications without asking, and newer ones answer the same before
// asking and after one refusal. The channel exists only once the switch was turned on.
export async function neverAsked() {
  return (await getNotificationChannelAsync(CHANNEL)) === null;
}
