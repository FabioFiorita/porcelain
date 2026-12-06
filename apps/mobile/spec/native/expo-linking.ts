import { Linking } from './react-native.tsx';

export const openURL = Linking.openURL;

export function openSettings() {
  return Linking.openURL('app-settings:');
}

export function clearInitialURL() {
  return undefined;
}
