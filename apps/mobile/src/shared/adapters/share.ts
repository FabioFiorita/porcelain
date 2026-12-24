import { Share } from 'react-native';

export function shareText(message: string) {
  return Share.share({ message });
}
