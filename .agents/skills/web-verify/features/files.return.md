# files.return

Files is a helper for quick browsing and small changes. Reading a file preserves its place when another document is selected. Reviewing stays an explicit diff action.

## How to get to it

Choose a worktree in the project/worktree sidebar, open Files, then select a plain text or code file. The same file may be opened from a pin or Quick Open. Selecting an already open file focuses its existing document tab.

## Drive and record

These tests cover part of the journey:

- `files-return.test.tsx`: the reading position on return, no Reviewed control or mark on a plain file, Reviewed in its diff, no branch comparison for a plain file, and the tree staying visible while a folder refresh is held.
- `reviews-document-navigation.test.tsx`: a file selected before its text arrives, and browser Back and Forward between Review and files, with one pane, two panes and a bare URL.
- `pierre-workers.test.tsx`: highlighting reused for an unchanged revision and requested again for changed contents.

By hand:

1. Add a code file with several hundred numbered lines to the disposable fixture. Open it from Files and confirm its tab is a file document, not a change document.
2. Scroll well below the first screen. Select a source line.
3. Select Changes or a second file tab, then return to the original file tab. Confirm the source selection returns with the reading position. Repeat after switching worktrees and back.
4. Close/reopen Files or switch its panel mode. Confirm the previous folder expansion, selected file, query and list position return. Repeat at 414 width through the Worktree review sheet. Reopening must not create a duplicate file tab.
5. Open a known relative path such as config/.env through Quick Open while Files is closed. Git ignore must not prevent explicit guarded access. Paths deliberately hidden in Porcelain follow Show hidden. Missing/unreadable paths show recovery without changing the current workspace.
6. Capture light/dark and keyboard focus/return behavior. Long-path labels retain the full accessible value. Record directory/text requests and compare a warm return to the same fixture, without correctness assertions on wall-clock durations.
7. Check that source files and diff cards preserve their separate palettes when both appear in split panes. On a fresh development instance, worker initialization must not reload the document and dismiss an open application dialog.
8. From Review, select a previously unopened tracked file and hold its text response. Its tab becomes active while the read is pending. The selected pane shows the delayed spinner, and Review returns through browser Back. Release the read and confirm the file text appears if the file is still selected. Use browser Back after scrolling, then reopen the file and verify the same reading landmark.
9. Open `notes.md`, then load the worktree URL without search parameters. Confirm the file returns. Select Review, go Back to the file, then go Forward to Review. Repeat with a second document open in the right pane. Confirm it stays selected throughout and that a second Back from Review reaches the page before the bare worktree URL.
10. In a fresh browser context, open a clean worktree with a tracked file. Confirm "No changes to review." and a bare URL. Open the tracked file, then go Back to the same bare URL and confirm Review is selected. Go Forward and confirm the file is selected again.

Web/desktop renderer behavior is shared. Electron bridge, native phone Back and iPad dock/sheet behavior require their own surface proof. No browser width is native evidence.
