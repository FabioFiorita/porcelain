import {
  useNavigationContainerRef,
  useRootNavigationState,
  useRouter,
} from 'expo-router';
import { useKeyCommands } from '../shared/application/key-commands';
import { useOpenTab } from '../shared/application/open-tab';
import { navigationExits } from '../shared/rules/navigation-exits';

export function useAppKeyCommands() {
  const router = useRouter();
  const openTab = useOpenTab();
  const navigation = useNavigationContainerRef();
  const root = useRootNavigationState();
  const exits = navigationExits(root);
  const closeCommand = (target: string | undefined) =>
    target === undefined
      ? []
      : [
          {
            binding: 'close' as const,
            run: () =>
              navigation.dispatch({
                type: 'POP',
                payload: { count: 1 },
                target,
              }),
          },
        ];
  useKeyCommands('app', [
    { binding: 'settings', run: () => router.navigate('/settings') },
    { binding: 'walkthrough', run: () => openTab('walkthrough') },
    { binding: 'changes', run: () => openTab('changes') },
    { binding: 'files', run: () => openTab('files') },
    { binding: 'history', run: () => openTab('history') },
    { binding: 'shortcuts', run: () => router.navigate('/keyboard-shortcuts') },
    ...(exits.back
      ? [
          { binding: 'back' as const, run: () => router.back() },
          { binding: 'backEscape' as const, run: () => router.back() },
        ]
      : []),
    ...closeCommand(exits.close),
  ]);
}
