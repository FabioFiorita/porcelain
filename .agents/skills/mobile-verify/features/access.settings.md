---
screen: /settings
selectors:
  - 'Close Settings'
  - 'Settings'
  - 'General'
  - 'Changes & Git'
  - 'Computers'
  - 'settings-general'
  - 'settings-reviews-git'
  - 'settings-computers'
  - 'Development'
  - 'Component library'
  - 'Privacy policy'
  - 'settings-privacy-policy'
  - 'settings-guide'
  - 'settings-report-problem'
  - 'settings-check-for-updates'
  - 'restart-to-update'
tests:
  - packages/client/src/features/access/rules/settings-updates.spec.ts
  - apps/mobile/spec/screens/settings.spec.tsx
api: []
---

# access.settings

Settings opens as a modal from the last row of the worktree drawer, phone and tablet; Close Settings returns to where you were. It offers General, Changes & Git and Computers, with the app version, Guide, Report a problem and Privacy policy in the footer, and a Development section in development builds. Everything under the native bar uses Porcelain's web look: outlined groups with no fill on the page background, hairlines between rows, plain line icons and web-style section headings, in light and dark. A build that can update over the air also has Check for updates in the footer. The app looks for an update at launch and, when 15 minutes have passed since the last look, on returning to it. A downloaded update turns the button into Restart to update and puts Update ready on the drawer's Settings row; the app restarts only when that button is pressed, and returns to the same tab and file. Computers is the only place a computer is named. Each saved computer opens [its page](access.computer.md).

## How to get to it (user POV)

- Worktree drawer → Settings (last row), or `porcelain.dev://settings` → General, Changes & Git or Computers.

## Driving it with agent-device

Preconditions: [surface baseline](README.md).

1. Open Settings from the worktree drawer's last row, then try `porcelain.dev://settings`. Settings opens as a modal with three root rows; each pushes a native destination and Back returns. General summarizes theme and long lines (System theme · Scroll long lines), Changes & Git says Pull, archive and supporting files on each computer, and Computers shows the paired count plus N update(s) ready only while a computer offers an update this device may install. Change a General preference and return: its summary follows. While saved computers load the row shows no count; unreadable storage says Saved computers could not be read. Root row accessible names begin with General, Changes & Git and Computers, without symbol descriptions.
2. Open General and [appearance](preferences.appearance.md); Changes & Git and [its preferences](preferences.reviews-git.md); Computers and [computer management](access.computers.md). Pairing remains on return. Development builds also show Development with Component library.
3. Compare footer version with the installed Expo configuration. No This device page or device ID footer remains. Activate Privacy policy (`settings-privacy-policy`): the system browser opens `https://porcelain.fabiofiorita.com/privacy/`. Return to Porcelain and confirm Settings remains available. Guide (`settings-guide`) opens the website's guide and Report a problem (`settings-report-problem`) a new GitHub issue. A URL-opening failure shows an accessible error in the footer instead of silently failing.
4. Tablets with at least 700 units of content width show the Settings list beside the chosen page (General first, the chosen row selected); Component library and Keyboard Shortcuts still push. Narrower content pushes as on a phone. Verify landscape and portrait: rows and About stay bounded, every destination pushes with native Back, and controls remain reachable without overlap.

Automated coverage: `settings-updates.spec.ts`; `settings.spec.tsx` covers a failed check, nothing new, and a download that restarts only when pressed.

## Gotchas

- Settings does not change the native release version.
- Development clients cannot update over the air, so they show no Check for updates. The real download and restart need the [preview build check](../../../../apps/mobile/README.md#check-an-update-inside-the-app).
- `expo-updates` forgets a downloaded update when a second download finds nothing newer, so the app never looks again while one is waiting.
