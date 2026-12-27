import { FuseV1Options, FuseVersion } from '@electron/fuses';
import { describe, expect, it } from 'vite-plus/test';
import {
  desktopBuildMode,
  desktopBuildSettings,
  notarytoolCredentials,
} from './desktop-build-settings.ts';

const identity = 'Developer ID Application: Verification (TEAM)';
const entitlements = '/checkout/scripts/assets/entitlements.mac.plist';
const releaseEnvironment = {
  PORCELAIN_MAC_SIGNING_IDENTITY: identity,
  PORCELAIN_MAC_KEYCHAIN: '/test/login.keychain-db',
  APPLE_API_KEY: '/test/notary.p8',
  APPLE_API_KEY_ID: 'TESTKEY',
  APPLE_API_ISSUER: 'test-issuer',
};
const passwordEnvironment = {
  PORCELAIN_MAC_SIGNING_IDENTITY: identity,
  APPLE_ID: 'verification@example.test',
  APPLE_APP_SPECIFIC_PASSWORD: 'test-only-notary-password',
  APPLE_TEAM_ID: 'TEAM',
};

describe('desktopBuildMode', () => {
  it('refuses a command that requests release and signed verification together', () => {
    expect(() =>
      desktopBuildMode(['--release', '--signed-verification']),
    ).toThrow('Choose either --release or --signed-verification');
  });
});

describe('desktopBuildSettings', () => {
  it('signs local verification with production security and no notarization credentials', () => {
    const settings = desktopBuildSettings(
      'signed-verification',
      {
        PORCELAIN_MAC_SIGNING_IDENTITY: identity,
        PORCELAIN_MAC_KEYCHAIN: '/test/login.keychain-db',
      },
      entitlements,
    );
    expect(settings.packaging.osxSign).toMatchObject({
      identity,
      keychain: '/test/login.keychain-db',
    });
    expect(settings.packaging.osxSign.optionsForFile()).toEqual({
      hardenedRuntime: true,
      entitlements: '/checkout/scripts/assets/entitlements.mac.plist',
    });
    expect(settings.packaging.asar).toEqual({
      unpack: '**/{*.node,macos-trash}',
    });
    expect(settings.fuses).toEqual({
      version: FuseVersion.V1,
      strictlyRequireAllFuses: true,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
      [FuseV1Options.LoadBrowserProcessSpecificV8Snapshot]: false,
      [FuseV1Options.GrantFileProtocolExtraPrivileges]: false,
      [FuseV1Options.WasmTrapHandlers]: true,
    });
    expect(settings.packaging.osxNotarize).toBeUndefined();
    expect(settings.release).toBeUndefined();
  });

  it('does not submit local verification to Apple even when release credentials are present', () => {
    const settings = desktopBuildSettings(
      'signed-verification',
      releaseEnvironment,
      entitlements,
    );
    expect(settings.packaging.osxSign.identity).toBe(
      'Developer ID Application: Verification (TEAM)',
    );
    expect(settings.packaging.osxSign.optionsForFile()).toEqual({
      hardenedRuntime: true,
      entitlements,
    });
    expect(settings.packaging.osxNotarize).toBeUndefined();
    expect(settings.release).toBeUndefined();
  });

  it.each([
    { name: 'missing', environment: {} },
    { name: 'blank', environment: { PORCELAIN_MAC_SIGNING_IDENTITY: '   ' } },
    { name: 'ad-hoc', environment: { PORCELAIN_MAC_SIGNING_IDENTITY: '-' } },
  ])(
    'refuses $name signing identity for local signed verification',
    ({ environment }) => {
      expect(() =>
        desktopBuildSettings('signed-verification', environment, entitlements),
      ).toThrow(
        'A signed verification build requires a real PORCELAIN_MAC_SIGNING_IDENTITY; ad-hoc signing is not supported',
      );
    },
  );

  it('keeps hardened notarized release signing and all submission inputs', () => {
    const settings = desktopBuildSettings(
      'release',
      releaseEnvironment,
      entitlements,
    );
    expect(settings.packaging.osxSign).toMatchObject({
      identity,
      keychain: '/test/login.keychain-db',
    });
    expect(settings.packaging.osxSign.optionsForFile()).toEqual({
      hardenedRuntime: true,
      entitlements,
    });
    expect(settings.packaging.osxNotarize).toEqual({
      appleApiKey: '/test/notary.p8',
      appleApiKeyId: 'TESTKEY',
      appleApiIssuer: 'test-issuer',
    });
    expect(settings.release).toEqual({
      identity: 'Developer ID Application: Verification (TEAM)',
      keychain: '/test/login.keychain-db',
      notary: settings.packaging.osxNotarize,
    });
  });

  it('prefers the App Store Connect key over the Apple ID password', () => {
    const { release } = desktopBuildSettings(
      'release',
      { ...passwordEnvironment, ...releaseEnvironment },
      entitlements,
    );
    expect(release && notarytoolCredentials(release.notary)).toEqual([
      '--key',
      '/test/notary.p8',
      '--key-id',
      'TESTKEY',
      '--issuer',
      'test-issuer',
    ]);
  });

  it('notarizes with the Apple ID password while no App Store Connect key is set', () => {
    const { release } = desktopBuildSettings(
      'release',
      { ...passwordEnvironment, APPLE_API_KEY: '', APPLE_API_KEY_ID: '' },
      entitlements,
    );
    expect(release && notarytoolCredentials(release.notary)).toEqual([
      '--apple-id',
      'verification@example.test',
      '--password',
      'test-only-notary-password',
      '--team-id',
      'TEAM',
    ]);
  });

  it.each([
    {
      name: 'no notarization credentials',
      environment: { PORCELAIN_MAC_SIGNING_IDENTITY: identity },
      missing: 'APPLE_API_KEY, APPLE_API_KEY_ID, APPLE_API_ISSUER',
    },
    {
      name: 'half an App Store Connect key beside a working password',
      environment: { ...passwordEnvironment, APPLE_API_KEY_ID: 'TESTKEY' },
      missing: 'APPLE_API_KEY, APPLE_API_ISSUER',
    },
  ])('refuses a release with $name', ({ environment, missing }) => {
    expect(() =>
      desktopBuildSettings('release', environment, entitlements),
    ).toThrow(`A release build signs and notarizes the app; set ${missing}`);
  });

  it('keeps existing development identity signing without enabling release behavior', () => {
    const settings = desktopBuildSettings(
      'development',
      releaseEnvironment,
      entitlements,
    );
    expect(settings.packaging.osxSign).toMatchObject({
      identity: 'Developer ID Application: Verification (TEAM)',
    });
    expect(settings.packaging.osxSign.optionsForFile()).toEqual({
      hardenedRuntime: false,
    });
    expect(settings.packaging.osxNotarize).toBeUndefined();
    expect(settings.release).toBeUndefined();
  });
});
