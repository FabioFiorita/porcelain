---
screen: /review-changes
selectors:
  - 'All changes'
  - 'review-all-changes'
  - 'review-code-changes'
  - 'Code changes'
  - 'Supporting files'
  - 'Files'
  - 'spinner'
  - "Couldn't load diff"
  - 'Retry'
  - 'Large diff'
  - 'Open file'
  - 'No changes'
  - 'Review unavailable'
  - 'line-selection'
  - 'review-publish-comments'
  - 'Mark reviewed'
  - 'Unmark reviewed'
  - 'Review again'
  - 'The review mark could not be saved'
tests:
  - apps/mobile/src/features/workspace/queries/review.spec.ts
  - apps/mobile/src/features/workspace/rules/changes-page.spec.ts
  - apps/mobile/src/features/workspace/rules/comparison.spec.ts
  - apps/mobile/src/features/workspace/rules/diff-page.spec.ts
  - apps/mobile/src/features/workspace/rules/line-comments.spec.ts
api:
  - GET /api/worktrees/:worktreeId/changes
  - GET /api/worktrees/:worktreeId/branch-changes
  - POST /api/worktrees/:worktreeId/changes/diffs
  - POST /api/worktrees/:worktreeId/branch-changes/diffs
  - GET /api/worktrees/:worktreeId/text
  - GET /api/worktrees/:worktreeId/comments
---

# reviews.all-changes

Every changed file of the selected comparison reads as one scrolling page, each diff under a file heading that sticks to the top while its diff scrolls.

## How to get to it (user POV)

- Changes tab → All changes, the first row of the Changed files list. It opens the comparison the Changes menu shows (Uncommitted or Branch · base). Native Back returns to Changes.
- Code changes, the row below it, opens the same page without supporting files (tests, docs, data and config, assets and deleted files). The row shows only when the list has both kinds.

## Driving it with agent-device

Preconditions: [surface baseline](README.md) with `--fixture development` (its worktree has staged, unstaged and untracked changes).

1. Open All changes. The native title is All changes with the comparison (Uncommitted or Branch · main) beneath.
   A caption counts the changes. File headings show the name, folder and comparison before the first diff batch
   arrives. Each comparison of a file is its own section in the Changes order. A file with staged and unstaged edits
   shows two sections, staged and unstaged. The diff bodies and line counts fill in as the reads complete.
   Untracked files read as added lines. Verify the lines against the server's diffs.
2. Scroll from the first to the last file without tapping: headings stick under the opaque bar while their diff scrolls, diffs appear before they reach the screen, nothing blinks and nothing jumps. With General → Long lines → Scroll, a horizontal drag on a diff pans only that diff and a vertical drag that starts on code scrolls the page. With Wrap, lines wrap and nothing pans sideways.
3. Conflicts, unsupported comparisons, binary and omitted patches, metadata-only changes and diffs above 1,000 rows show an Open file row with the reason or `Large diff · n lines`. It opens the file screen. A refused diff read shows Couldn't load diff with Retry. Tap Retry after a transient Branch patch failure and confirm the diff loads in place.
4. Tap a heading: [the file screen](reviews.file.md) opens on that comparison with Mark reviewed. Back returns to the same scroll place. The circle at the end of a heading marks that file reviewed without leaving the page or folding the diff, also on the pinned heading; it fills when marked, and the Changes list then shows the file as Reviewed. A file with staged and unstaged sections has one mark, so both circles change. A file that cannot be marked has no circle. The Walkthrough's own pages keep plain headings.
5. iPhone: the Files top-bar menu lists up to 100 sections, one line each (the file name, the folder only when two names collide, the comparison only when a file has two sections, such as `staged` and `unstaged`); choosing one scrolls there, and the pinned heading names the section being read. iPad with content at least 700 wide (landscape, and portrait now that the worktrees list slides over the page instead of sitting beside it): the section list stays on the left, marks the section at the top as the page scrolls, and tapping one scrolls the page to it; narrower content falls back to the iPhone layout. Rotate with the page open.
6. Select lines in any file's diff: one floating bar for the page names the range with Comment and Clear selection; selecting in another file moves it there. Follow [the file draft steps](reviews.file.md) to verify that a matching draft follows its cited range and an outdated draft opens for editing from above that file's diff. Draft comments on the branch also show as a count badge on each file in the Changes list, and a `n draft comments` row above the files opens `/publish-comments`.
7. Supporting files: the Changes list shows code files first; below them, Supporting files · n files is collapsed and opens into one section per kind, and a section with more than eight files starts collapsed. All changes lists code first and the supporting files after it. Turn Supporting files off in Changes & Git (on a fresh computer choose Use these settings first, which enables the switch): the original order returns with no Code changes row. A change without any code keeps the ordinary list. Opening a supporting file or Code changes and going Back keeps the opened sections open. On a tablet the first code file opens beside the list.
8. Edit a changed file through the fixture: the page keeps showing the previous diff until the new one arrives, then updates in place. Switch to Branch in Changes and reopen: the page reads the branch comparison. Change workspace: Review unavailable.

Automated coverage: `review.spec.ts` (Branch patch retry), `comparison.spec.ts` (code first, Code changes), `changes-page.spec.ts` (sections, order, requests) and `diff-page.spec.ts` (compact rows, counts, groups of requests).

## Gotchas

- On a tablet with at least 700 units of content width the Changes section shows the changed-file list beside the chosen file's diff, opening the first code file (or the first changed file when there is no code) until you choose one; Mark reviewed and Comment on this file join the tab's top bar. All changes still pushes. Changing the comparison clears the open file.
- Files are requested twenty at a time as they approach the screen; the per-file screen keeps its own reading place.
