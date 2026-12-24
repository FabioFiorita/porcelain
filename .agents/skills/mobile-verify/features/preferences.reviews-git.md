---
screen: /reviews-git
selectors:
  - 'Changes & Git'
  - 'When archiving a review'
  - 'Supporting files'
  - 'Pull strategy'
  - 'pull-merge'
  - 'pull-rebase'
  - 'Look for new commits'
  - 'Read settings again'
tests:
  - packages/client/src/features/preferences/queries/review-git-settings.spec.ts
  - packages/client/src/features/preferences/store.spec.ts
  - packages/client/src/features/preferences/rules/review-git-settings.spec.ts
  - packages/client/src/features/projects/queries/folders.spec.ts
api:
  - GET /api/review-git-settings
  - PATCH /api/review-git-settings
---

# preferences.reviews-git

Changes & Git edits the archive deletions, Supporting files, pull strategy and Look for new commits that a computer keeps for every device connected to it.

## How to get to it (user POV)

- Drawer → Settings → Changes & Git. Native Back returns to Settings.
- With several paired computers, the Computer choice picks which one is edited; with one, the page names it.

## Driving it with agent-device

Preconditions: [surface baseline](README.md).

1. Open Changes & Git against a fresh disposable computer. Section headings and the archive rows’ descriptions match the web; the page ends with where these settings are saved. The switches and Pull strategy are enabled and show the defaults, with remote branch deletion off; GET `/api/review-git-settings` answers those values with revision 0.
2. Toggle an archive deletion and choose Rebase. Read the setting from a browser on the same computer: it changed there too. Change a different setting from the browser and reopen the page: both changes stay. Look for new commits is on until someone turns it off; turn it off here and the browser shows Off.
3. Pair a second disposable computer: the Computer choice lists both and each keeps its own values.
   After reading both computers’ settings, switch between them again: each computer’s last confirmed values stay visible while its fresh read completes.
4. Stop the server while the page is open and reopen it: the error offers Read settings again and the controls show no values (switches off, no Pull strategy selected) rather than the defaults; after restarting, it restores the controls.
5. Confirm there is no Commit model setting: model choice belongs to the web/desktop commit dialog. Mobile has no commit action.
6. Preview archive through [Worktrees](projects.worktrees.md): deletion choices agree with the computer's settings, and Archive is disabled with the reason until they are confirmed.

Automated coverage: `preferences/queries/review-git-settings.spec.ts` (retention and isolation), `preferences/rules/review-git-settings.spec.ts` (view states), `store.spec.ts`, `folders.spec.ts`.

## Gotchas

- An untrusted device reached over the local network or a remote route can read but not change the computer’s settings: the changed control returns to the computer’s value and the error says an owner must trust the device.
- Mobile has no Pull action; pull strategy is used by the web and desktop Git menu.
