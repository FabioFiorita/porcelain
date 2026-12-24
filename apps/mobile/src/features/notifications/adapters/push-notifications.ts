import * as Notifications from 'expo-notifications';
import type { PushPermission } from '../rules/push-permission';
import { neverAsked, prepareToAsk } from './push-platform';

async function permission(
  status: Notifications.NotificationPermissionsStatus,
): Promise<PushPermission> {
  if (await neverAsked(status)) return 'not-asked';
  return status.granted ? 'allowed' : 'refused';
}

export async function readPushPermission() {
  return permission(await Notifications.getPermissionsAsync());
}

export async function requestPushPermission() {
  await prepareToAsk();
  return permission(await Notifications.requestPermissionsAsync());
}

export async function readPushToken() {
  return (await Notifications.getExpoPushTokenAsync()).data;
}

export async function stopPush() {
  await Notifications.setAutoServerRegistrationEnabledAsync(false);
  await Notifications.unregisterForNotificationsAsync();
}

export function showNotificationsUnless(
  alreadyShown: (data: unknown) => boolean,
) {
  Notifications.setNotificationHandler({
    handleNotification: async ({ request }) => {
      const shown = !alreadyShown(request.content.data);
      return {
        shouldShowBanner: shown,
        shouldShowList: shown,
        shouldPlaySound: shown,
        shouldSetBadge: false,
      };
    },
  });
  return () => Notifications.setNotificationHandler(null);
}

export function onNotificationOpened(open: (data: unknown) => void) {
  const opened = ({ notification }: Notifications.NotificationResponse) => {
    Notifications.clearLastNotificationResponse();
    open(notification.request.content.data);
  };
  const launch = Notifications.getLastNotificationResponse();
  if (launch) opened(launch);
  const subscription =
    Notifications.addNotificationResponseReceivedListener(opened);
  return () => subscription.remove();
}
