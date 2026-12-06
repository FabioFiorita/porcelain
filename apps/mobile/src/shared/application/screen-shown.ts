import { useRootNavigationState, useRoute } from 'expo-router';
import { shownUnderSheets } from '../rules/screen-shown';

export function useShownUnderSheets() {
  const route = useRoute();
  return shownUnderSheets(useRootNavigationState(), route.key);
}
