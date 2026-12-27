import * as Updates from 'expo-updates';

export const appUpdatesEnabled = !__DEV__ && Updates.isEnabled;

export function appUpdateDownloaded() {
  return Updates.latestContext.isUpdatePending;
}

export function onAppUpdateChange(changed: () => void) {
  const subscription = Updates.addUpdatesStateChangeListener(() => changed());
  return () => subscription.remove();
}

export async function downloadAppUpdate() {
  if (appUpdateDownloaded()) return;
  const found = await Updates.checkForUpdateAsync();
  if (found.isAvailable || found.isRollBackToEmbedded)
    await Updates.fetchUpdateAsync();
}

export function reloadApp() {
  return Updates.reloadAsync();
}
