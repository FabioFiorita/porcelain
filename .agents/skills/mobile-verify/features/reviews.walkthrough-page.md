---
screen: /walkthrough
selectors:
  - 'Walkthrough'
  - 'Changes to review'
  - 'No changes to review.'
  - 'Branch'
  - 'Uncommitted'
  - 'Write walkthrough'
  - 'Writing the walkthrough'
  - 'Start'
  - 'Your call'
  - 'Data'
  - 'See every changed file'
  - 'Ready to merge'
  - 'Update walkthrough'
  - 'Try again'
  - 'Check again'
  - 'Writing log'
  - 'Earlier questions'
  - 'Publish review'
  - 'The walkthrough could not be read.'
tests:
  - packages/client/src/features/walkthroughs/rules/walkthrough.spec.ts
  - packages/client/src/features/walkthroughs/rules/review-progress.spec.ts
  - packages/client/src/features/walkthroughs/rules/conversations.spec.ts
  - packages/client/src/features/comments/rules/comments.spec.ts
  - apps/mobile/spec/screens/walkthrough.spec.tsx
  - apps/mobile/src/shared/adapters/demo-transport.spec.ts
api:
  - GET /api/worktrees/:worktreeId/walkthrough
  - POST /api/worktrees/:worktreeId/walkthrough
  - GET /api/worktrees/:worktreeId/walkthrough/:runId/conversations
  - GET /api/worktrees/:worktreeId/comments
  - GET /api/worktrees/:worktreeId/branch-changes
  - GET /api/projects/:projectId/pull-requests
  - GET /api/projects/:projectId/pull-requests/:number
  - GET /api/projects/:projectId/pull-requests/:number/status
---

# reviews.walkthrough-page

The Walkthrough tab, the first of the four worktree tabs, lists the steps of the tour a fresh agent wrote about the change: title, one or two sentences, the Merge status with a button to the pull request, "N of M files reviewed" with its bar, then one row per step with its number or a tick, its file count and an amber "Your call" or the concern's name (such as "Data"). Start, or "Continue with step N", opens the first step with files left. Below sit "N changed files outside these steps", See every changed file, draft comments, earlier questions, Merge, and one line on who wrote it with Update walkthrough and Writing log. Each step is [its own page](reviews.walkthrough-step.md). The wording follows the web map [reviews.walkthrough-page](../../web-verify/features/reviews.walkthrough-page.md).

On tablets with at least 700 units of content width the list stays beside the step; narrower content opens the step as a page, like a phone. Without a current-branch run, every worktree opens on Changes, with Walkthrough one tap away.

## How to get to it (user POV)

- The Walkthrough tab of the selected worktree. With no run yet it shows one bordered bar, "Changes to review" with its scope ("1 commit · 1 file since main · 2 uncommitted", only the parts that exist), the writer button and Write walkthrough (and one sentence when the last Walkthrough was written by an older version and can’t be shown), over a "Branch" and an "Uncommitted" section (each only when it has files): All changes with its count, then each changed file, opening its diff. With no change since the base and no run it shows the one line "No changes to review." with a Files button. A Walkthrough saved in an older format counts as not written.
- The writer button (for example "Claude / Opus 5.6, medium") opens [the writer sheet](reviews.walkthrough-writer.md); the next Write, Update or Try again uses its choice.
- See every changed file opens [All changes](reviews.all-changes.md) on Branch. Merge #N pushes the merge sheet (`/merge-pull-request`), Open #N the [pull request](reviews.pull-request.md). Native Back returns to the same place on the page.

## Driving it with agent-device

Preconditions: [surface baseline](README.md), started with `$C start --fixture focused --coding-tool`, which installs the fake writer. It answers from `$REPO/.git/porcelain-fake-walkthrough`: no file writes a ready walkthrough; `hold` waits until the file changes; `signed-out` fails signed out.

```sh
git -C "$REPO" switch -c feature
printf 'first line\nsecond line\n' > "$REPO/notes.md"
git -C "$REPO" add --all && git -C "$REPO" commit -m "Add notes"
```

1. Open the worktree. With no run, Changes is selected; choose Walkthrough for the "Changes to review" bar reading "1 commit · 1 file since main", the writer button, "Write walkthrough" and the "Branch" section listing notes.md.
2. `printf hold > "$REPO/.git/porcelain-fake-walkthrough"`, press Write walkthrough. Expect "Writing the walkthrough". With a saved effort the connected computer reports as unsupported, Write, Update and Try again are disabled and the note names the model and effort. A failed check, missing writer or signed-out run shows one bordered notice with a single Check again button.
3. `rm "$REPO/.git/porcelain-fake-walkthrough"`. Without leaving, expect "Teach the sample to explain itself", the steps, "0 of N files reviewed" and Start. Read a step to its end and press "Mark 1 file reviewed": back on the list its row has a tick and the count grew.
4. Commit another change in `$REPO`. Expect "The work changed after this walkthrough’s snapshot. Update to include the latest changes." with Update walkthrough. With `hold`, press it: the page stays with "Writing the walkthrough"; remove the file and the new page arrives.
5. `printf signed-out > …`, Update walkthrough: the page stays, with "Sign in to Claude again with claude auth login, then try again." and Try again.
6. `$C walkthrough sample` writes the shared note-search sample for pull request #423. When GitHub reports that pull request with failing checks and review required (see [the pull request page](reviews.pull-request.md)), the line under the title reads "Not ready to merge: 2 checks failing, review required, 1 decision open" beside "#423 · Open".
7. Tablet, landscape and portrait: choose steps in the list and read them beside it. Rotate with a step open: the same step stays open.

## Gotchas

- The stock fake never produces pictures and has no pull request; `$C walkthrough sample` replaces the writer with the scripted one, so run the hold and signed-out journeys first or restart the instance.
- The fixture's fake GitHub does not list pull request #423 for the branch nor answer review previews, so Merge and "Review on the pull request" are not drivable with it; the bundled demo answers previews with "no pull request".
- The driver's helper input method draws no soft keyboard. To see the composer above a real keyboard, switch the emulator to its stock keyboard with `adb shell ime set`, focus the question field of a step, capture, then switch back.
- With a PR behind the local captured head, the page is ready without PR pictures and says once: "Screenshots and checks are not shown: the pull request is at another commit. Push, then update."
