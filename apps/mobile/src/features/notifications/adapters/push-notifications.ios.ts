import * as Notifications from 'expo-notifications';
import type { PushPermission } from '../rules/push-permission';

export const pushNotificationsSupported = true;

function permission({
  granted,
  canAskAgain,
}: Notifications.NotificationPermissionsStatus): PushPermission {
  if (granted) return 'allowed';
  return canAskAgain ? 'not-asked' : 'refused';
}

export async function readPushPermission() {
  return permission(await Notifications.getPermissionsAsync());
}

export async function requestPushPermission() {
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
