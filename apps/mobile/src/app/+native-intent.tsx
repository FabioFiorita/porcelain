import { clearInitialURL } from 'expo-linking';
import { receivePairingLink } from '../features/access';
import { tabRootPath } from '../shared/rules/tab-href';
import { launchPath } from '../shell/last-place';

export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}) {
  const target = receivePairingLink(path);
  if (target !== path) clearInitialURL();
  return launchPath(tabRootPath(target), initial);
}
