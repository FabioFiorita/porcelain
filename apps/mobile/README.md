# Local development

Contributors on Linux or macOS can build and drive the native Android development client without an Expo account. Follow [Android development and verification](../../.agents/skills/mobile-verify/references/android.md) for SDK setup, an explicit emulator selection, the disposable server/Metro fixture, pairing, evidence and cleanup. The same mobile verification launcher supports iOS on macOS with Xcode and CocoaPods; see [mobile verification](../../.agents/skills/mobile-verify/SKILL.md).

# Porcelain mobile delivery

The [Porcelain Expo project](https://expo.dev/accounts/fabiofiorita/projects/porcelain) uses the repository's `apps/mobile` base directory. After a successful tagged Porcelain release, the GitHub Actions **Mobile delivery** workflow delivers the released commit to iOS and Android production, each independently, so a failure on one does not hold back the other. Only the latest release is delivered; a re-run of an older tag skips. Preview is on demand: open **Actions → Mobile delivery → Run workflow**, pick `preview` and select any ref, for example to try a change before it is released. To retry production by hand, pick `production` and select the latest release tag; production refuses branches, so unreleased code from `main` never reaches TestFlight or Play.

| Profile       | Delivery                                                   | App               |
| ------------- | ---------------------------------------------------------- | ----------------- |
| `development` | Simulator development client, loaded from Metro            | Porcelain Dev     |
| `preview`     | Standalone, ad hoc iOS install link                        | Porcelain Preview |
| `production`  | iOS to TestFlight; Android to Google Play internal testing | Porcelain         |

Preview builds include the JavaScript bundle and connect directly to a paired Porcelain service; Metro is only needed for development. One iOS build supports iPhone and iPad. Preview delivery builds iOS only.

Each delivery fingerprints its own variant and looks for a compatible build on its own channel, so a preview build never stands in for production: when a release changes the native runtime, production builds its own binary. If one exists, the workflow publishes an OTA update; if the native runtime changed, it creates a signed binary. Set **force_build** to create a new binary regardless, for example after changing the ad hoc provisioning profile. A matching in-progress build is awaited instead of starting another one.

Production submits newly built iOS binaries to App Store Connect for TestFlight and Android app bundles to Google Play internal testing. An OTA-only run has no store submission. A production OTA reaches compatible installations on the production channel, including TestFlight and any future store installations. Public store review and release remain separate actions. Build numbers increment on EAS.

Expo Updates checks for compatible updates at launch without delaying startup for the network. Downloaded updates take effect on a later cold launch; the bundled code remains available offline and Expo's default error-recovery protections remain enabled. Preview and production use separate native identities and channels. Expo Observe and behavioral analytics are not included; the privacy-page OTA disclosure is tracked separately.

## App Review notes for iPhone and iPad

Paste the following into App Review Notes in App Store Connect.

> The app includes a built-in demo with sample data. It works offline and requires no account, credentials, or paired computer.
>
> 1. Open Porcelain. In **Worktrees**, under **No computers paired**, tap **Try the demo**.
> 2. Under **Hello Garden**, tap **A warmer welcome for every visitor**. The sample **Walkthrough** opens.
> 3. Select **Changes**, then tap the row for **welcome.ts** to open the diff.
> 4. Return to **Walkthrough** and scroll to **Choose the fallback greeting**. Tap **Comment** below the step, enter a message, then tap **Comment** in the sheet. The draft appears below the step and stays in the demo.

## One-time Expo setup

Set the GitHub Actions secret `EXPO_TOKEN` to an Expo access token with permission to build, submit and publish updates for the project. Fingerprinting and OTA bundling run on GitHub. Expo hosts the updates and builds the signed binaries.

Connect `FabioFiorita/porcelain` in the project's GitHub settings and set its base directory to `apps/mobile`. Use an Expo account with access to the `fabiofiorita` project. The profile's committed `APP_VARIANT` selects the app identity; no product secrets or server address are required at build time.

Ad hoc preview requires Apple signing credentials for `com.fabiofiorita.porcelain.preview` and a provisioning profile that includes each physical iPhone/iPad. Register devices and configure the `preview` profile before the first delivery. Existing provisioning profiles do not automatically gain newly registered devices; regenerate the profile before building for additional devices.

Production uses the existing Porcelain App Store Connect app (`6796720233`, bundle `com.fabiofiorita.porcelain`). Configure its store signing credentials and an EAS-managed App Store Connect submission key before the first production run. For Android, create the Google Play app for `com.fabiofiorita.porcelain` and assign a Google Service Account key for Play Store submissions in EAS Android credentials. Signing and submission credentials belong in EAS, not in Git.

[Start the first internal release with EAS Submit](https://docs.expo.dev/submit/android/#first-time-submission) once the Play Console app and service account are configured. Check the submitted version code on the internal testing track before relying on automated submissions. Complete the store listing and Play Console setup tasks before promoting a release to public production.

Android builds allow HTTP connections to user-paired servers, including the local-network addresses advertised by Porcelain. This native setting requires a new binary; an OTA update cannot enable it in an older build.

From a local terminal signed into the personal Expo account, run these commands in `apps/mobile` as needed:

```sh
eas device:create
eas credentials:configure-build --platform ios --profile preview
eas credentials --platform ios
```

The last command configures the production submission key through **App Store Connect → Manage your API Key**. For a manual run from a terminal:

```sh
gh workflow run mobile-delivery.yml --ref main -f profile=preview
gh workflow run mobile-delivery.yml --ref "v$version" -f profile=production
```

To submit a specific completed Android build:

```sh
APP_VARIANT=production eas submit --platform android --profile production --id <build-id>
```

References: [workflow syntax](https://docs.expo.dev/eas/workflows/syntax/), [ad hoc distribution](https://docs.expo.dev/build/internal-distribution/), [iOS submission](https://docs.expo.dev/submit/ios/), [Android submission](https://docs.expo.dev/submit/android/).
