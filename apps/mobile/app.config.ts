import 'tsx/cjs';
import { readFileSync } from 'node:fs';
import { type ExpoConfig } from 'expo/config';
import {
  AndroidConfig,
  withAndroidManifest,
  withMainActivity,
  type ConfigPlugin,
} from 'expo/config-plugins';

import { buildIdentity } from './src/shared/rules/build-identity.ts';

const identity = buildIdentity(process.env.APP_VARIANT);
const projectId = 'e14cdaa2-be46-4c7e-8554-432e5f386871';
const rootPackage: unknown = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
);
if (
  typeof rootPackage !== 'object' ||
  rootPackage === null ||
  !('version' in rootPackage) ||
  typeof rootPackage.version !== 'string'
)
  throw new Error('The root package.json must name the release version.');
const { version } = rootPackage;

const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;

const config: ExpoConfig = {
  name: identity.name,
  slug: 'porcelain',
  owner: 'fabiofiorita',
  version,
  scheme: identity.scheme,
  platforms: ['ios', 'android'],
  userInterfaceStyle: 'automatic',
  icon: './assets/porcelain.icon/Assets/porcelain-logo.png',
  ios: {
    icon: './assets/porcelain.icon',
    bundleIdentifier: identity.bundleIdentifier,
    supportsTablet: true,
    config: { usesNonExemptEncryption: false },
    associatedDomains: ['applinks:porcelain.fabiofiorita.com'],
    infoPlist: {
      NSAppTransportSecurity: { NSAllowsLocalNetworking: true },
      NSLocalNetworkUsageDescription:
        'Connect to your Porcelain environments on the local network.',
    },
  },
  android: {
    package: identity.bundleIdentifier,
    ...(googleServicesFile === undefined ? {} : { googleServicesFile }),
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [
          {
            scheme: 'https',
            host: 'porcelain.fabiofiorita.com',
            pathPrefix: '/open',
          },
        ],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-foreground.png',
      monochromeImage: './assets/adaptive-foreground.png',
      backgroundColor: '#f5f5f4',
    },
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    [
      'expo-notifications',
      { icon: './assets/notification-icon.png', color: '#0a0a0a' },
    ],
    'expo-sqlite',
    [
      'expo-camera',
      {
        cameraPermission:
          'Scan the QR code on your computer to pair it with Porcelain.',
        microphonePermission: false,
        recordAudioAndroid: false,
      },
    ],
    [
      'expo-font',
      {
        android: {
          fonts: [
            {
              fontFamily: 'Geist Mono',
              fontDefinitions: [
                {
                  path: 'node_modules/@expo-google-fonts/geist-mono/400Regular/GeistMono_400Regular.ttf',
                  weight: 400,
                },
                {
                  path: 'node_modules/@expo-google-fonts/geist-mono/500Medium/GeistMono_500Medium.ttf',
                  weight: 500,
                },
              ],
            },
          ],
        },
        ios: {
          fonts: [
            'node_modules/@expo-google-fonts/geist-mono/400Regular/GeistMono_400Regular.ttf',
            'node_modules/@expo-google-fonts/geist-mono/500Medium/GeistMono_500Medium.ttf',
          ],
        },
      },
    ],
    [
      'expo-splash-screen',
      {
        image: './assets/splash.png',
        imageWidth: 192,
        resizeMode: 'contain',
        backgroundColor: '#ffffff',
        dark: {
          image: './assets/splash-dark.png',
          backgroundColor: '#0a0a0a',
        },
      },
    ],
    [
      'expo-build-properties',
      {
        android: { usesCleartextTraffic: true },
        ios: { deploymentTarget: '26.0', usePrecompiledModules: false },
      },
    ],
  ],
  experiments: { reactCompiler: true },
  runtimeVersion: { policy: 'fingerprint' },
  updates: {
    url: `https://u.expo.dev/${projectId}`,
    fallbackToCacheTimeout: 0,
  },
  extra: { eas: { projectId } },
};

const withFirebaseSilentUntilAsked: ConfigPlugin = (app) =>
  withAndroidManifest(app, (android) => {
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(
      AndroidConfig.Manifest.getMainApplicationOrThrow(android.modResults),
      'firebase_messaging_auto_init_enabled',
      'false',
    );
    return android;
  });

const beforeMainComponentName =
  /\n {2}\/\*\*\n {3}\* Returns the name of the main component/;
const beforeCreatingTheScreen = /\n {4}super\.onCreate\(null\)/;

const notificationTapsWhileLoading = `
  override fun onNewIntent(intent: android.content.Intent) {
    super.onNewIntent(intent)
    expo.modules.notifications.service.delegates.ExpoNotificationLifecycleListener().onNewIntent(intent)
  }
`;
const forgetOpenedNotificationWhenRestored = `
    if (savedInstanceState != null) intent?.removeExtra("google.message_id")`;

const withNotificationTapsWhileLoading: ConfigPlugin = (app) =>
  withMainActivity(app, (android) => {
    const { contents } = android.modResults;
    if (contents.includes(notificationTapsWhileLoading)) return android;
    if (
      !beforeMainComponentName.test(contents) ||
      !beforeCreatingTheScreen.test(contents)
    )
      throw new Error(
        'Expo changed MainActivity, so app.config.ts must find another place for the notification taps that arrive while the app is loading.',
      );
    android.modResults.contents = contents
      .replace(
        beforeCreatingTheScreen,
        (match) => `${forgetOpenedNotificationWhenRestored}${match}`,
      )
      .replace(
        beforeMainComponentName,
        (match) => `${notificationTapsWhileLoading}${match}`,
      );
    return android;
  });

export default withNotificationTapsWhileLoading(
  withFirebaseSilentUntilAsked(config),
);
