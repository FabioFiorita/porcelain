import '../app.css';
import type { ReactNode } from 'react';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { StatusBar, type ColorValue } from 'react-native';
import { useCSSVariable, useUniwind } from 'uniwind';
import { NotificationViewport } from '../components/ui/notify';
import { unsentStorage } from '@porcelain/client/unsent';
import { lastPlaceValues } from './last-place';
import { deviceUnsentStorage } from '../shared/adapters/unsent-storage';
import { ShellStartup } from './shell-startup';
import {
  RegistryProvider,
  useAtomMount,
  useAtomValue,
} from '@effect/atom-react';
import { notificationNotice } from '../shared/application/notice';
import { keyboardTop } from '../shared/application/notify';
import { preferenceTheme } from '../features/preferences';

function themeColor(
  value: string | number | undefined,
  fallback: ColorValue,
): ColorValue {
  return typeof value === 'string' ? value : fallback;
}

const startingValues = [
  ...lastPlaceValues,
  [unsentStorage, deviceUnsentStorage] as const,
];

export function RootLayout({ children }: { children?: ReactNode }) {
  return (
    <RegistryProvider initialValues={startingValues}>
      <ThemedShell>{children}</ThemedShell>
    </RegistryProvider>
  );
}

function ThemedShell({ children }: { children: ReactNode }) {
  useAtomMount(preferenceTheme);
  const notice = useAtomValue(notificationNotice);
  const keyboard = useAtomValue(keyboardTop);
  const { theme } = useUniwind();
  const [background, foreground, border] = useCSSVariable([
    '--background',
    '--foreground',
    '--border',
  ]);
  const nativeTheme = theme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider
      value={{
        ...nativeTheme,
        colors: {
          ...nativeTheme.colors,
          background: themeColor(background, nativeTheme.colors.background),
          card: themeColor(background, nativeTheme.colors.card),
          text: themeColor(foreground, nativeTheme.colors.text),
          border: themeColor(border, nativeTheme.colors.border),
        },
      }}
    >
      <StatusBar
        barStyle={theme === 'dark' ? 'light-content' : 'dark-content'}
      />
      <ShellStartup />
      {children}
      <NotificationViewport title={notice ?? undefined} keyboard={keyboard} />
    </ThemeProvider>
  );
}
