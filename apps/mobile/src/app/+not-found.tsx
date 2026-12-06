import { useFocusEffect, useRouter } from 'expo-router';
import { tabHref } from '../shared/rules/tab-href';

export default function NotFound() {
  const router = useRouter();
  useFocusEffect(() => {
    router.dismissTo(tabHref('walkthrough'));
  });
  return null;
}
