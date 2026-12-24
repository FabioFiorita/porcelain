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
  return Promise.resolve({ data: 'ExponentPushToken[screen]' });
}

export const setNotificationHandler = () => undefined;
export const getLastNotificationResponse = () => null;
export const clearLastNotificationResponse = () => undefined;
export const addNotificationResponseReceivedListener = () => ({
  remove: () => undefined,
});
