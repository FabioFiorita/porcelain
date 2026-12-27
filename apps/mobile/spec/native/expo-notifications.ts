const answers = { granted: false, canAskAgain: true, grants: true };

export function answerNotificationPrompt(grants: boolean) {
  Object.assign(answers, { granted: false, canAskAgain: true, grants });
}

export function getPermissionsAsync() {
  return Promise.resolve({ ...answers });
}

export function requestPermissionsAsync() {
  if (answers.canAskAgain)
    Object.assign(answers, { granted: answers.grants, canAskAgain: false });
  return Promise.resolve({ ...answers });
}

export function getExpoPushTokenAsync() {
  receiving = true;
  return Promise.resolve({ data: 'ExponentPushToken[screen]' });
}

let receiving = false;

export function receivesPush() {
  return receiving;
}

export function setAutoServerRegistrationEnabledAsync() {
  return Promise.resolve();
}

export function unregisterForNotificationsAsync() {
  receiving = false;
  return Promise.resolve();
}

export const setNotificationHandler = () => undefined;
export const getLastNotificationResponse = () => null;
export const clearLastNotificationResponse = () => undefined;

type Opened = (response: {
  notification: {
    request: { identifier: string; content: { data: unknown } };
  };
}) => void;
const listeners = new Set<Opened>();

export function addNotificationResponseReceivedListener(listener: Opened) {
  listeners.add(listener);
  return { remove: () => listeners.delete(listener) };
}

export function openNotification(
  data: unknown,
  identifier: string = crypto.randomUUID(),
) {
  for (const listener of listeners)
    listener({ notification: { request: { identifier, content: { data } } } });
}
