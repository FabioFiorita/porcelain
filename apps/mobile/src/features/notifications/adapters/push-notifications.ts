import * as Notifications from 'expo-notifications';
import { firstTimeOpened } from './opened-notification';
import { prepareToAsk, pushPermission } from './push-platform';

export async function readPushPermission() {
  return pushPermission(await Notifications.getPermissionsAsync());
}

export async function requestPushPermission() {
  await prepareToAsk();
  return pushPermission(await Notifications.requestPermissionsAsync());
}

let stopping: Promise<void> = Promise.resolve();

export async function readPushToken() {
  await stopping.catch(() => {});
  return (await Notifications.getExpoPushTokenAsync()).data;
}

async function giveUpToken() {
  await Notifications.setAutoServerRegistrationEnabledAsync(false);
  await Notifications.unregisterForNotificationsAsync();
}

export function stopPush() {
  stopping = giveUpToken();
  return stopping;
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
    const { identifier, content } = notification.request;
    if (firstTimeOpened(identifier)) open(content.data);
  };
  const launch = Notifications.getLastNotificationResponse();
  if (launch) opened(launch);
  const subscription =
    Notifications.addNotificationResponseReceivedListener(opened);
  return () => subscription.remove();
}
