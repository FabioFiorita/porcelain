import type { NavigationLevel } from './navigation-exits';
import type { TabRoot } from './tab-href';

export type TabSwitchAction = {
  type: 'POP_TO' | 'JUMP_TO';
  payload: { name: string };
  target: string;
};

export function tabSwitch(
  root: NavigationLevel | undefined,
  tab: TabRoot,
): TabSwitchAction[] {
  for (let level = root; level;) {
    const routes = level.routes ?? [];
    const index = level.index ?? routes.length - 1;
    const tabs = routes.find((route) => route.name === '(tabs)');
    if (tabs) {
      const tabsKey = tabs.state?.key;
      if (!tabsKey || !level.key) return [];
      const jump: TabSwitchAction = {
        type: 'JUMP_TO',
        payload: { name: `(${tab})` },
        target: tabsKey,
      };
      return routes[index]?.name === '(tabs)'
        ? [jump]
        : [
            { type: 'POP_TO', payload: { name: '(tabs)' }, target: level.key },
            jump,
          ];
    }
    level = routes[index]?.state;
  }
  return [];
}
