import { useNavigationContainerRef, useRouter } from 'expo-router';
import { tabHref, type TabRoot } from '../rules/tab-href';
import { tabSwitch } from '../rules/tab-switch';

export function useOpenTab() {
  const navigation = useNavigationContainerRef();
  const router = useRouter();
  return (tab: TabRoot) => {
    const actions = tabSwitch(navigation.getRootState(), tab);
    if (actions.length === 0) router.navigate(tabHref(tab));
    for (const action of actions) navigation.dispatch(action);
  };
}
