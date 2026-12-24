# reviews.workspace-shell

The navigator keeps the user's chosen pixel width when the window changes size. A temporary width constraint does not replace that preference. Document tabs have a separate document menu and a divider before trailing controls; every open document remains reachable at narrow widths. Compact comparison icons retain selected-tab semantics and disclose their names and current selection on hover or keyboard focus.

## How to get to it (user POV)

- Open any registered worktree and drag the divider between its navigator and documents, or focus the divider and resize with the keyboard.
- Open several files from Review → Files, then use the down-chevron button "Open document list" beside the tabs. The menu lists all documents, shows the selected document, and keeps full paths available when labels are clipped in the strip.
- Opening a diff and its source gives each a different icon. The diff tab and its document-list item include "branch diff" or "uncommitted diff" after the file path in their accessible name.
- Tab into a document strip at its selected tab. Left and Right Arrow move focus within that pane. Enter or Space opens the focused document. Tab continues to the controls after the strip and then the document. Use Shift+F10 on a tab for pin, close and split actions.
- Select Changes to reach the Uncommitted/Branch comparison controls. Hover or focus each compact icon to read its tooltip.

## Driving it with browser

Preconditions: [surface baseline](README.md). Use one running disposable instance.

`workspace-shell.e2e.ts` covers the navigator's width and scroll position, the keyboard's way between worktrees, the plain address and the document menu. `reviews-tab-keyboard.e2e.ts` covers tab focus, Alt+W, Close others and Reopen closed tab. Not in the tests:

1. Capture the same top-left region at 3440px before and after a resize cycle through 900px and 1100px.
2. With three long-named files open at 1100px and 900px, activate Changes. Capture the tab strip: a visible divider and gap separate its document menu from comparison/Git controls, and tabs stay inside their own viewport.
3. Pin one of three files and choose Close others on the second: the pinned file stays too. The last ten closes per worktree are kept until the page reloads.
4. Right-click the second file tab and choose Close unpinned. Only Review and the pinned file remain. Reload in the same browser session and confirm those are still the only tabs.
5. At 900px with Changes active, inspect Compare: Uncommitted is selected. Hover it: tooltip "Uncommitted (current comparison)" is visible below the controls. Move the pointer away, focus Branch: tooltip "Branch" appears. Activate Branch, move away and hover again: tooltip "Branch (current comparison)"; Compare's description names Branch. Capture the tooltip with the compact selected control visible.
6. Repeat the resize cycle in disposable macOS Electron using native maximize/unmaximize, including the identical-size before/after screenshot. Shared Chromium proof alone does not establish native window behavior. Check a phone-width workspace still uses its navigator sheet and that document-menu selection works there.
7. Tab from the document list goes on through the header controls into the panel content. Repeat the tab keyboard journey in native Electron and check names and selection announcements with Mac VoiceOver when available.
8. At 414px, scroll the navigator, reload, and open it again: the same row returns to the same place. An independently opened window starts at the top.

## Gotchas

- The document menu deliberately lists every tab whenever multiple documents are open; it remains stable while scrolling and avoids hiding its trigger as the viewport changes. Pin, close, close others/unpinned and split actions remain on the existing tab controls and context menus.
- Pixel preference lasts for the mounted workspace; this does not add saved cross-session sidebar sizing.
- Scroll position lasts for the window session. When a saved project group disappears, the navigator opens at the top.
- Read geometry after layout settles. The group callback distinguishes direct user input from automatic resizes, so a temporary clamp must not be saved as a new preference.
- Record actual dimensions, theme, connection and screenshots. This map is a recipe, not runtime evidence.
