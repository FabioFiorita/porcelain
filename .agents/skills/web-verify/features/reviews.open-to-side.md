# reviews.open-to-side

File tree, pinned files, changed-file rows (including Branch), and commit rows in History, Graph and file timelines offer the existing pane owner's side-opening action.

## How to get to it (user POV)

- Right-click an openable file or commit row, then choose "Open to the side". Once split, the menu label is "Open in the right pane" or "Open in the left pane", according to the source/focused pane.
- Alt-click the same row, including an already-selected tree file.
- Pin a file from Files → "Pin file" to reach the same action under "Pinned files".
- History → "Open graph", or a file menu → "Show timeline", reaches the additional commit rows.

## Driving it with browser

Preconditions: [surface baseline](README.md).

Alt-click opens the row's ordinary document into the other pane. The source pane keeps its active document. Files opens contents; explicit Changes/review rows open their comparison. Commit rows retain their commit identity and timeline file anchor.

`reviews-open-to-side.test.tsx` uses the menu and Alt-click from the file tree, a pinned file, a changed file, a History commit and the graph, and the menu from a Branch file and a timeline. It checks the document's identity, the focus and the pane that keeps its document. Not in the test: Alt-click on a Branch file.

## Gotchas

- Pane focus determines opening direction and keyboard ownership. Use the History commit’s actual OID, not its subject, for readbacks.
