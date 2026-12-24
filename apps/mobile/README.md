# Local development

For everyday development, use an Android Studio emulator or an Xcode simulator on macOS. After `pnpm install` at the repository root, run one of these commands and select your device. Expo builds Porcelain Dev and starts Metro. No device pool, Expo account or automation driver is required.

```sh
pnpm --filter @porcelain/mobile exec expo run:android --device
pnpm --filter @porcelain/mobile exec expo run:ios --device
```

For repeatable checks with a disposable server, sample data and pairing, use [mobile verification](../../.agents/skills/mobile-verify/SKILL.md). Its launcher uses agent-device. See [Android setup](../../.agents/skills/mobile-verify/references/android.md) for SDK prerequisites and emulator selection.

# Porcelain mobile delivery

The [Porcelain Expo project](https://expo.dev/accounts/fabiofiorita/projects/porcelain) is built from `apps/mobile`. After a successful tagged Porcelain release, the GitHub Actions **Mobile delivery** workflow delivers the released commit to iOS and Android production, each independently, so a failure on one does not hold back the other. Only the latest release is delivered; a re-run of an older tag skips. To retry by hand, open **Actions → Mobile delivery → Run workflow** and select the latest release tag; the workflow refuses branches, so unreleased code from `main` never reaches TestFlight or Play. To try a change before it is released, build the development client locally.

| Profile       | Delivery                                                   | App           |
| ------------- | ---------------------------------------------------------- | ------------- |
| `development` | Local development client, loaded from Metro                | Porcelain Dev |
| `preview`     | Emulator and simulator builds on their own update channel  | Porcelain     |
| `production`  | iOS to TestFlight; Android to Google Play internal testing | Porcelain     |

The app version is the `version` in the root `package.json`, shared with the npm package and the Mac app, so each release bumps it. The stores show the version of their last binary, which an OTA update doesn't change. One iOS build supports iPhone and iPad.

Each delivery fingerprints the production variant and looks for a compatible build on the production channel. The fingerprint ignores the version, so a release that changes no native code publishes an OTA update to the existing binary; if the native runtime changed, it creates a signed binary. Set **force_build** to create a new binary regardless. A matching in-progress build is awaited instead of starting another one.

Production submits iOS binaries to App Store Connect for TestFlight and Android app bundles to Google Play internal testing. An OTA run submits its matching binary too when the store doesn't have it yet, so re-running a failed submission needs no new build for the 30 days EAS keeps the first one. A production OTA reaches compatible installations on the production channel, including TestFlight and any future store installations. Public store review and release remain separate actions. Build numbers increment on EAS.

Expo Updates checks for compatible updates at launch without delaying startup for the network. The app also looks when someone returns to it after 15 minutes, when a computer runs a newer Porcelain, and from Settings → Check for updates. A downloaded update takes effect when someone presses Restart to update, or on a later cold launch; the bundled code remains available offline and Expo's default error-recovery protections remain enabled. Expo Observe and behavioral analytics are not included; the privacy-page OTA disclosure is tracked separately.

### Check an update inside the app

The development client cannot update over the air, so check the download and restart once per release that changes them, on a `preview` build. It publishes to its own channel, which no store installation reads. Building on this machine with `--local` uses no EAS build; publishing needs the owner's approval.

1. From `apps/mobile`, at the release candidate, fetch the Firebase file as in [Android](#android) and run `APP_VARIANT=production eas build --profile preview --platform android --local` and install the APK on an emulator.
2. Open Porcelain → Settings → Try the demo. Open a worktree, then Files, open a file and scroll to a line you can recognise. Keep the app open.
3. Change a visible label, such as Privacy policy, without committing it. Run `APP_VARIANT=production eas update --channel preview --environment production --message "In-app update check"`.
4. In the same running app, press Settings → Check for updates. Restart to update replaces it, and the drawer's Settings row reads Update ready.
5. Press Restart to update. The app returns to the same file and line, and Settings shows the changed label.
6. Publish a second change. Leave the app in the background for 15 minutes and return: Settings already offers Restart to update.
7. Turn the network off and press Check for updates: one message appears under the button and the app keeps working.
8. Repeat steps 2 to 5 on an iPhone simulator with `--platform ios`, because iOS reopens its launch link after a restart.

## App Review notes for iPhone and iPad

Paste the following into App Review Notes in App Store Connect.

> The app includes a built-in demo with sample data. It works offline and requires no account, credentials, or paired computer.
>
> 1. Open Porcelain. In **Worktrees**, under **No computers paired**, tap **Try the demo**.
> 2. Under **Hello Garden**, tap **A warmer welcome for every visitor**. The sample **Walkthrough** opens.
> 3. Select **Changes**, then tap the row for **welcome.ts** to open the diff.
> 4. Return to **Walkthrough** and tap the step **Choose the fallback greeting**. Tap **Comment**, enter a message, then tap **Comment** in the sheet. The draft appears on the step and stays in the demo.

## One-time Expo setup

Set the secret `EXPO_TOKEN` in the GitHub environment `production` to an Expo access token with permission to build, submit and publish updates for the project. Fingerprinting and OTA bundling run on GitHub. Expo hosts the updates and builds the signed binaries.

Use an Expo account with access to the `fabiofiorita` project. The profile's committed `APP_VARIANT` selects the app identity; no product secrets or server address are required at build time.

Production uses the existing Porcelain App Store Connect app (`6796720233`, bundle `com.fabiofiorita.porcelain`). Configure its store signing credentials and an EAS-managed App Store Connect submission key before the first production run. For Android, create the Google Play app for `com.fabiofiorita.porcelain` and assign a Google Service Account key for Play Store submissions in EAS Android credentials. Signing and submission credentials belong in EAS, not in Git.

[Start the first internal release with EAS Submit](https://docs.expo.dev/submit/android/#first-time-submission) once the Play Console app and service account are configured. Check the submitted version code on the internal testing track before relying on automated submissions. Complete the store listing and Play Console setup tasks before promoting a release to public production.

Android builds allow HTTP connections to user-paired servers, including the local-network addresses advertised by Porcelain. This native setting requires a new binary; an OTA update cannot enable it in an older build.

## Notifications

When a Walkthrough is ready, the Porcelain server on the developer's computer posts a generic message to Expo's push service, which passes it to Apple or Google.

### iPhone and iPad

Expo needs an Apple push key, set up once before the first release that has the feature: in `apps/mobile`, run `eas credentials --platform ios`, choose the production profile, then **Push Notifications: Manage your Apple Push Notifications Key**, and set up a new key while signed in to Apple. Without the key the app works and no notification arrives.

The feature also adds the Push Notifications capability, so the store provisioning profile has to be renewed. EAS does that during the build with the App Store Connect key it holds for submissions. If the GitHub build stops on the provisioning profile instead, run `eas build --platform ios --profile production` once from a terminal and sign in to Apple.

### Android

Google's messages go through the Firebase project `porcelain-a84b9`. Expo holds the key that sends them, for `com.fabiofiorita.porcelain` and `com.fabiofiorita.porcelain.dev`. The build needs the project's `google-services.json`, which never goes into Git. It is the EAS file variable `GOOGLE_SERVICES_JSON`, in all three environments, and one file covers every package name.

EAS builders receive the file by themselves. Every other machine has to fetch it, because the file is part of the native fingerprint: `scripts/deliver-mobile.sh` does so on GitHub, and without it an over-the-air update would not match the store build. For a build or an update from a terminal:

```sh
eas env:pull --environment development --non-interactive
export GOOGLE_SERVICES_JSON="$PWD/.eas/.env/GOOGLE_SERVICES_JSON"
```

Without the file the app builds and runs, and Settings → General says that this copy can't send notifications. Set the variable, or leave it out, for Metro as well as for the build, because the app reads it from its configuration.

Firebase would register every phone with Google when the app first opens. `app.config.ts` switches that off, so nothing is sent before the person turns the switch on. Android answers the same before the permission was ever asked and after one refusal, and versions before 13 never ask; the app treats the phone as asked once its Walkthroughs channel exists, which it creates when the switch is first turned on.

When Android has stopped the app in the background, a tap reaches the restarted app while it is still loading, and Expo drops it (`onNewIntent` in its `ReactActivityDelegateWrapper.kt`). `app.config.ts` makes the main screen hand the tap over as well. A tap can then arrive twice, so the app ignores the notification it opened last. Android also restores the screen with the notification that first opened the app, which would open that Walkthrough again or keep the new tap out, so the restored screen forgets it.

The emulator receives real notifications when its image includes Google Play services.

## Commands

From a local terminal signed into the personal Expo account, run these commands in `apps/mobile` as needed:

```sh
eas credentials --platform ios
```

This configures the production submission key through **App Store Connect → Manage your API Key**. For a manual run from a terminal:

```sh
gh workflow run mobile-delivery.yml --ref vX.Y.Z
```

References: [iOS submission](https://docs.expo.dev/submit/ios/), [Android submission](https://docs.expo.dev/submit/android/).
