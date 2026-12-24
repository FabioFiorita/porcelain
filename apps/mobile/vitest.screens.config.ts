import { fileURLToPath } from 'node:url';
import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig } from 'vite-plus';
import { playwright } from 'vite-plus/test/browser-playwright';

const native = (file: string) =>
  fileURLToPath(new URL(`./spec/native/${file}`, import.meta.url));

const standIns = {
  'react-native': native('react-native.tsx'),
  'react-native-safe-area-context': native('safe-area.tsx'),
  'react-native-screens/experimental': native('react-native-screens.tsx'),
  'react-native-screens': native('react-native-screens.tsx'),
  'react-native-reanimated': native('reanimated.tsx'),
  'react-native-worklets': native('worklets.ts'),
  'react-native-svg': native('svg.tsx'),
  'react-native-shiki-engine': native('shiki-engine.ts'),
  'expo-router/native-tabs': native('native-tabs.tsx'),
  'expo-router/react-navigation': native('react-navigation.ts'),
  'expo-router': native('expo-router.tsx'),
  'expo-symbols': native('expo-symbols.tsx'),
  'expo-sqlite/kv-store': native('device-storage.ts'),
  'expo-secure-store': native('device-storage.ts'),
  'expo-device': native('expo-device.ts'),
  'expo-crypto': native('expo-crypto.ts'),
  'expo-clipboard': native('expo-clipboard.ts'),
  'expo-linking': native('expo-linking.ts'),
  'expo-constants': native('expo-constants.ts'),
  'expo-notifications': native('expo-notifications.ts'),
  'expo-updates': native('expo-updates.ts'),
  'expo-camera': native('expo-camera.tsx'),
  '@expo/ui/swift-ui/modifiers': native('expo-ui.tsx'),
  '@expo/ui/swift-ui': native('expo-ui.tsx'),
  '@expo/ui/jetpack-compose': native('expo-ui.tsx'),
  uniwind: native('uniwind.tsx'),
  expo: native('expo.tsx'),
};

export default defineConfig({
  root: import.meta.dirname,
  plugins: [
    react(),
    babel({
      include: /\/apps\/mobile\/src\/.*\.tsx?$/,
      presets: [reactCompilerPreset({ panicThreshold: 'all_errors' })],
    }),
  ],
  define: { __DEV__: 'false', 'process.env.EXPO_OS': JSON.stringify('ios') },
  resolve: {
    alias: [
      ...Object.entries(standIns).map(([find, replacement]) => ({
        find: new RegExp(`^${find.replace(/[/.]/g, '\\$&')}$`),
        replacement,
      })),
      { find: /^\.\.\/app\.css$/, replacement: native('app.css') },
      {
        find: /^\.\/demo-transport$/,
        replacement: native('demo-transport.ts'),
      },
    ],
    extensions: ['.ios.tsx', '.ios.ts', '.tsx', '.ts', '.mjs', '.js', '.json'],
  },
  test: {
    name: '@porcelain/mobile-screens',
    include: ['spec/screens/*.spec.tsx'],
    allowOnly: false,
    passWithNoTests: false,
    retry: 0,
    sequence: { groupOrder: 1 },
    expect: { requireAssertions: true, poll: { timeout: 10_000 } },
    attachmentsDir: 'test-results/screens/attachments',
    browser: {
      enabled: true,
      provider: playwright(),
      headless: true,
      screenshotDirectory: 'test-results/screens/screenshots',
      instances: [
        { browser: 'chromium', viewport: { width: 393, height: 852 } },
      ],
    },
  },
});
