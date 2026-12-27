import { router, useNavigationContainerRef } from 'expo-router';
import { tabHref, type TabRoot } from '../rules/tab-href';
import { tabSwitch } from '../rules/tab-switch';

export type Navigation = ReturnType<typeof useNavigationContainerRef>;

export function tabOpener(navigation: Navigation) {
  return (
    tab: TabRoot,
    landing: 'where-it-was' | 'tab-root' | 'over-everything' = 'where-it-was',
  ) => {
    const next = tabSwitch(
      navigation.getRootState(),
      tab,
      landing === 'where-it-was' ? landing : 'tab-root',
    );
    if (next.kind === 'covered' && landing === 'over-everything')
      router.dismissTo(tabHref(tab));
    if (next.kind === 'unmounted') router.navigate(tabHref(tab));
    if (next.kind === 'switch')
      for (const action of next.actions) navigation.dispatch(action);
  };
}

export function useOpenTab() {
  return tabOpener(useNavigationContainerRef());
}
