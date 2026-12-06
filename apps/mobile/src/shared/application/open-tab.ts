import { useNavigationContainerRef, useRouter } from 'expo-router';
import { tabHref, type TabRoot } from '../rules/tab-href';
import { tabSwitch } from '../rules/tab-switch';

export function useOpenTab() {
  const navigation = useNavigationContainerRef();
  const router = useRouter();
  return (
    tab: TabRoot,
    landing: 'where-it-was' | 'tab-root' = 'where-it-was',
  ) => {
    const next = tabSwitch(navigation.getRootState(), tab, landing);
    if (next.kind === 'unmounted') router.navigate(tabHref(tab));
    if (next.kind === 'switch')
      for (const action of next.actions) navigation.dispatch(action);
  };
}
