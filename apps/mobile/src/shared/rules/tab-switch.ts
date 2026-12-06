import type { NavigationLevel } from './navigation-exits';
import type { TabRoot } from './tab-href';

type TabSwitchAction = {
  type: 'JUMP_TO' | 'POP_TO_TOP';
  payload?: { name: string };
  target: string;
};

export type TabSwitch =
  | { kind: 'switch'; actions: TabSwitchAction[] }
  | { kind: 'covered' }
  | { kind: 'unmounted' };

export function tabSwitch(
  root: NavigationLevel | undefined,
  tab: TabRoot,
  landing: 'where-it-was' | 'tab-root',
): TabSwitch {
  for (let level = root; level;) {
    const routes = level.routes ?? [];
    const index = level.index ?? routes.length - 1;
    const tabs = routes.find((route) => route.name === '(tabs)');
    if (tabs) {
      const tabsKey = tabs.state?.key;
      if (!tabsKey) return { kind: 'unmounted' };
      if (routes[index]?.name !== '(tabs)') return { kind: 'covered' };
      const name = `(${tab})`;
      const stack = tabs.state?.routes?.find(
        (route) => route.name === name,
      )?.state;
      const deeper =
        landing === 'tab-root' && stack?.key && (stack.index ?? 0) > 0
          ? [{ type: 'POP_TO_TOP' as const, target: stack.key }]
          : [];
      return {
        kind: 'switch',
        actions: [
          { type: 'JUMP_TO', payload: { name }, target: tabsKey },
          ...deeper,
        ],
      };
    }
    level = routes[index]?.state;
  }
  return { kind: 'unmounted' };
}
