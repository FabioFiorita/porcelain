# changes.live-update

While the page stays open, a file another writer rewrites, creates or removes on disk updates the open file's text, the Files tree and the Changes list through the live socket (`GET /api/live`), with no reload and without moving the reader off the tab they chose.

## How to get to it (user POV)

- Nothing to click: it happens on any open workspace when the worktree changes on disk.
- To watch it: button "Side panel" → tab "Files" (shortcut `Alt+1`) shows the tree; tab "Changes" (`Alt+2`) shows the change list; right-click a changed file in the tree → menuitem "Open file" opens its text (a Markdown file opens on tab "Reader" unless Documents open as says Source; tab "Source" shows the raw text).

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

None before a full page load: every disk write below happens while the page is open, after the step that shows the old state. Never a full page load between the write and the check, or the reload hides what is under test.

`changes-live-update.test.tsx` rewrites an open file, creates one and removes one on disk, and checks the text, the tree and the change list without a reload. `files-disk-refresh.test.tsx` covers split panes and the editor.

### Observable proof

No reload between mutations. Disk agrees with rendered text/tree; `git status --porcelain` adds then removes live-note.md. Refreshed text/directory/changes reads answer 200.

Repeat the open-file update with the file tab's context menu → Open to the side. Both clean panes show the new text, including when another writer restores an earlier version. Open Edit afterward and confirm the editor starts with the latest disk text. The console stays free of React render-update warnings throughout.

With an unsaved edit in one pane, repeat the disk update. The other pane shows the disk text while the editor keeps its draft. Done reports the existing conflict; Reload shows the disk text. Follow [files.edit-conflict](files.edit-conflict.md) for the conflict controls and independent disk readback.

Edit the open file, save it with Done, and rewrite it on disk as soon as Edit returns. The view shows the rewritten text, not the saved one: the save never hides a later outside change.

Edit the open file, save it with `Ctrl+S` and wait for status "Saved", then rewrite it on disk with the editor still open. The editor shows the rewritten text and status "Saves as you pause", including when the outside writer restores the text originally opened before the save. Done shows the rewritten text, Edit opens on it again, and a further edit saves with Done without the conflict alert.

## Gotchas

- Wait for changed content/tree after each write. A changed README click opens its diff; context menu Open file opens text.
- Match the exact sidebar tab "Changes" inside the Review sidebar; the document tab is "Walkthrough". Restore rewritten README; live-note.md is removed in the recipe.

## Diff reading place

Open a long tracked diff in Changes or as a single-file diff tab. Scroll to a known line and select a range. Switch to Changes/another document and return: the reading line, selection and comparison remain. This is a read; independent reviewed-files readback stays unchanged.

While reading All changes, rewrite an already-changed unrelated file externally, then create a new file: the diffs already on screen never disappear, and the selected file and reading place stay when new patches arrive. Do both with a new, untracked file listed, whose text arrives before the diffs. While reading a single-file diff, an unrelated write need not request that diff again. Rewrite that file below the visible range to exercise a relevant refresh: remain on the same tab and line. Use the existing fetch gate to hold the real diff request, then release it; do not add a sleep or increase a deadline. Cold/recovery reads must still occur and inactive document reads must release their subscriptions.

The viewport position, selection and focused file are stored by environment/worktree/document/comparison. The adapter restores the viewport through Pierre's supported content-coordinate scroll API, including its sticky-header metric when converting the offset. Restore the saved position once per mounted viewer and document/comparison owner; a prop refresh leaves live layout anchoring to Pierre. Find and file-row jumps still apply their intentional destinations after that restore. Compare visible text relative to the code viewport when a header changes height. A restored file remains the target for Reviewed and next/previous shortcuts. A selection whose original content changed is cleared from the code and reports that the lines must be selected again; it cannot silently target a new fingerprint.

Automated coverage: changes-return.test.tsx, files-return.test.tsx.
