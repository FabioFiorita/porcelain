import { useAtomMount } from '@effect/atom-react';
import { Stack, useNavigationContainerRef } from 'expo-router';
import { sheetOptions } from '../components/ui/sheet';
import { shellStartup } from '../shared/application/store';
import {
  keyCommandRouting,
  keyCommandSync,
} from '../shared/application/key-commands';
import { useAppKeyCommands } from './app-key-commands';
import { rememberPlace } from './last-place';
import { lookOnReturn } from '../features/access';
import { gitSuccessNotices } from '../features/git-actions';
import {
  openNotifiedWalkthrough,
  pushRegistration,
} from '../features/notifications';

export function ShellStartup() {
  const navigation = useNavigationContainerRef();
  useAtomMount(shellStartup);
  useAtomMount(keyCommandSync);
  useAtomMount(keyCommandRouting);
  useAtomMount(gitSuccessNotices);
  useAtomMount(lookOnReturn);
  useAtomMount(rememberPlace(navigation));
  useAtomMount(pushRegistration);
  useAtomMount(openNotifiedWalkthrough(navigation));
  useAppKeyCommands();
  return (
    <Stack
      screenOptions={({ theme }) => ({
        headerShown: false,
        headerTintColor: theme.colors.text,
      })}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(settings)" options={{ presentation: 'modal' }} />
      <Stack.Screen name="+not-found" options={{ animation: 'none' }} />
      <Stack.Screen
        name="archive-pull-request"
        options={{ title: 'Archive pull request', ...sheetOptions('tall') }}
      />
      <Stack.Screen
        name="worktree-actions"
        options={{ title: 'Worktree', ...sheetOptions('half') }}
      />
      <Stack.Screen
        name="rename-project"
        options={{ title: 'Rename project', ...sheetOptions('half') }}
      />
      <Stack.Screen
        name="review-pull-request"
        options={{ title: 'Review a pull request', ...sheetOptions('tall') }}
      />
      <Stack.Screen
        name="file-action"
        options={{ title: 'File', ...sheetOptions('half') }}
      />
      <Stack.Screen
        name="walkthrough-screenshot"
        options={{ title: 'Screenshot', ...sheetOptions('tall') }}
      />
      <Stack.Screen
        name="comment"
        options={{ title: 'Comment', ...sheetOptions('half') }}
      />
      <Stack.Screen
        name="publish-comments"
        options={{ title: 'Publish review', ...sheetOptions('tall') }}
      />
      <Stack.Screen
        name="walkthrough-writer"
        options={{ title: 'Writer', ...sheetOptions('tall') }}
      />
      <Stack.Screen
        name="merge-pull-request"
        options={{ title: 'Merge', ...sheetOptions('half') }}
      />
      <Stack.Screen
        name="pair-computer"
        options={{ title: 'Pair a computer', ...sheetOptions('tall') }}
      />
      <Stack.Screen name="open/pair" options={{ animation: 'none' }} />
      <Stack.Screen
        name="scan-pairing-link"
        options={{
          title: 'Scan QR code',
          presentation: 'fullScreenModal',
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="keyboard-shortcuts"
        options={{ title: 'Keyboard Shortcuts', ...sheetOptions('tall') }}
      />
    </Stack>
  );
}
