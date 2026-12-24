---
screen: /review-file
selectors:
  - 'This file is no longer changed.'
  - 'Comment on this file'
  - 'line-selection'
  - 'Clear selection'
  - 'Outdated draft'
  - 'Select fewer lines to comment on them.'
  - 'Mark reviewed'
  - 'Comparison:'
  - 'More actions'
tests:
  - apps/mobile/src/features/workspace/rules/line-comments.spec.ts
  - apps/mobile/src/features/documents/adapters/code-highlighter.spec.ts
  - apps/mobile/src/features/workspace/reading-place.spec.ts
  - apps/mobile/src/shared/application/document-reading.spec.ts
api:
  - POST /api/worktrees/:worktreeId/changes/diffs
  - POST /api/worktrees/:worktreeId/branch-changes/diffs
  - GET /api/worktrees/:worktreeId/text
  - GET /api/worktrees/:worktreeId/comments
  - PUT /api/worktrees/:worktreeId/reviewed-bulk
  - DELETE /api/worktrees/:worktreeId/reviewed-bulk
---

# reviews.file

Diff documents support Reviewed marks, comparison switching and draft comments on the file and on lines.

## How to get to it (user POV)

- Changes tab → changed file. Reviewed, Comment on this file and Comparison are native top-bar actions.

## Driving it with agent-device

Preconditions: [surface baseline](README.md).

Open the document from its worktree. Confirm the native top bar contains the document actions. Read source and diffs in light and dark, return with Back and reopen to check the reading place. On tablets verify landscape and portrait. For changed files, mark reviewed and unmark, checking the persisted fingerprint through the server; change the fixture and confirm Changed since review. For staged plus unstaged content, the Comparison menu still switches the displayed diff.

An uncached syntax-heavy diff draws its literal rows and change markers before both sides finish coloring. Each side can gain colors independently; the hunk order, word changes, reading line and selection stay intact. Leave during coloring and reopen to check cancellation and retained completed colors.

Draft comments: the top bar's Comment on this file opens the `/comment` sheet with a file anchor. Tap a line to select it and tap more lines to extend the range on the same side (long press offers Select for review and Extend review selection); a floating bar names the range (`Line n`, `Lines n–m`, `Removed line n`) with Comment and Clear selection. Comment opens `/comment` with a lines anchor holding the selected text and clears the selection. A range longer than 64,000 characters says `Select fewer lines to comment on them.` instead.

Save a draft on a changed line. A tappable `Line n · Draft: …` row follows the cited range while the whole range still matches on its selected side. Add lines above it in the fixture: the row moves with its line and names the new number, when the cited text appears once in the file and holds at least 12 characters besides spaces. Then edit the cited line itself. Reopen the file and verify `Original line n · Outdated draft: …` above the diff and no note at the old line. Tap the row to read the full text in Edit comment, then go Back to the same file. Confirm the original anchor and `outdated: true` with `GET /api/worktrees/:worktreeId/comments`. File drafts and ranges missing from the selected comparison also appear above the diff. A range that still matches the worktree but is absent from this comparison shows its original location with `Draft`.

## Gotchas

Walkthrough conversations are separate and remain on the Walkthrough page. The selection is held per document, so it survives scrolling and is cleared when Comment opens the sheet.
