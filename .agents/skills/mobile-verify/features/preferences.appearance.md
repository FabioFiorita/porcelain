---
screen: /general
selectors:
  - 'General'
  - 'Appearance'
  - 'Theme'
  - 'theme-system'
  - 'theme-light'
  - 'theme-dark'
  - 'Long lines'
  - 'lines-wrap'
  - 'lines-scroll'
  - 'Open as'
  - 'documents-rendered'
  - 'documents-source'
  - 'spinner'
  - 'Read saved preferences again'
  - 'notify-walkthrough-ready'
  - 'When a Walkthrough is ready'
  - 'Allow notifications'
  - 'Open Settings'
  - 'These preferences are saved on this device.'
tests:
  - packages/client/src/features/preferences/store.spec.ts
  - packages/client/src/features/preferences/store/saved-preferences.spec.ts
  - apps/mobile/spec/screens/general-settings.spec.tsx
  - apps/mobile/spec/screens/walkthrough-notification.spec.tsx
api:
  - PUT /api/session/notifications
---

# preferences.appearance

General saves Theme, Long lines, one document default for Markdown and HTML and the Walkthrough notification for this app across cold launches.

## How to get to it (user POV)

- Drawer → Settings → General. Native Back returns to Settings.
- The deep link porcelain.dev://general.

## Driving it with agent-device

Preconditions: [surface baseline](README.md).

1. Open General. Expect section headings Appearance (Theme), Code (Long lines) and Documents (Open as), Scroll before Wrap, selected choices announced, and These preferences are saved on this device. at the end. On tablets verify landscape and portrait: controls stay bounded.
2. Select Dark, Light, then System; inspect content and native navigation. Choose Scroll and Documents Source. Open Markdown and HTML from Files and expect Source; code files always open as source. Cold-launch/reopen: choices persist; independently read the owned app's porcelain-preferences.db.
3. Back to Settings → Computers preserves paired state/Add computer. Close Settings and confirm you return to the same tab.
4. Corrupt one field of the disposable preference record, cold-launch: only that field resets to default; other choices stay. Exercise refused read/write: old record remains, choices disable, and Read saved preferences again recovers.

5. Notifications has one switch, When a Walkthrough is ready, off at first. Turn it on: iOS asks for permission once, and Android 13 or newer asks then too (never earlier) and gets one notification channel, Walkthroughs. Refuse, and the switch stays on with a line saying notifications are turned off on this device and Open Settings; allow it there, return, and the line goes. A computer that is off or on an older version is named below the switch and gets the change when the app is next opened. Turning it off also stops the device itself receiving, so a computer that did not get the change can no longer reach it. An Android build made without the Firebase file shows one sentence instead of the switch.
6. Opening a notification selects its worktree and shows Walkthrough, both with the app running (over Settings or a sheet too) and from a cold launch. On an iOS simulator, send one with `xcrun simctl push <device> com.fabiofiorita.porcelain.dev <file>`, where the file holds `{"aps":{"alert":{"title":"A Walkthrough is ready","body":"Tap to read it."}},"body":{"environmentId":"…","projectId":"…","worktreeId":"…"}}`. A computer that is no longer paired gives a notice instead. While that worktree is already open, nothing pops up.

Automated coverage: `store.spec.ts`, `saved-preferences.spec.ts`, `general-settings.spec.tsx`.

## Gotchas

- An iOS simulator never receives what the server sends. Real delivery there needs the Apple push key held by Expo and a real device.
- An Android emulator does receive it when its image has Google Play services and the client was built and started with `GOOGLE_SERVICES_JSON` set (see `apps/mobile/README.md`, Android). The disposable server's sandbox has no network, so it only logs that the push service took nothing; send the same message to `https://exp.host/--/api/v2/push/send` from the host instead, with the device's address kept out of evidence.
- Turn the emulator's Wi-Fi off first (`settings wifi off`) and leave mobile data on. Its Wi-Fi connection to Google goes quiet after a few minutes, and messages then arrive late or not at all.
- The development client drops the notification that launched the app, so opening one from a closed app needs a release build (`gradlew app:assembleRelease` with `APP_VARIANT=development`). Also open the app from one notification, stop it with `am kill`, then tap a second one: Android restores the screen with the first.
- A failed read must not write defaults over saved data; a failed write keeps the last successful choices.
- Destination-specific consumption needs Files/History/Review proof. Diff layout/Supporting files are absent; archive switches are under Changes & Git.
