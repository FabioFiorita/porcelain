# reviews.split-shortcuts

With the document area split into two panes, the tab shortcuts act on the focused pane only: `Alt+W` closes the focused pane's active tab, and closing the last tab of the right pane folds the split back into one pane.

## How to get to it (user POV)

- Split: right-click a tab → menuitem "Open to the side" (its name also carries the shortcut text), or `Alt+\` on the focused pane's active tab. Once split, the menu item reads "Open in the right pane" / "Open in the left pane".
- Tab shortcuts (shortcuts dialog `Mod+/`, group "Tabs"): `Alt+ArrowRight` next tab, `Alt+ArrowLeft` previous tab, `Alt+W` close tab, `Alt+Shift+T` reopen the last closed tab, `Alt+\` open the tab to the side. They are ignored while focus is in a text field.
- A narrow browser stacks the two panes vertically. This is browser behavior, not native phone or iPad proof.
- The right pane keeps the Git action label at the existing `lg` pane breakpoint (512px). Check a 1440px split with the navigator visible: Commit remains labelled beside its chevron. At 1080px and 414px, narrower panes fold the label into its icon while keeping the action's accessible name, tooltip and Git actions menu. Check light and dark in web and the desktop renderer.

## Driving it with browser

Preconditions: [surface baseline](README.md).

Opening the split registers the tab shortcuts once; development builds reject duplicate registrations with an error, and production builds warn.

`reviews-split-shortcuts.test.tsx` opens README.md to the side, checks that each shortcut is registered once, closes only the focused pane with Alt+W, and returns from Settings to the same pane. Not in the test: at phone width, open the Side panel sheet and press `Escape`. Focus returns to button "Side panel", which only the right pane shows while split, so the right pane is now focused.

### Observable proof

- Keep a published walkthrough visible while opening and closing a side file: its DOM and reading place remain mounted.
- Repeat tab shortcuts inside the file editor: typing and editing retain ownership and the shortcut must not close or switch a document.
- Hold the destination text read while switching to a file tab. The file tab becomes active and a small spinner appears in its pane after 400 ms. Returning to the previous tab while the read is held keeps that tab active after the read finishes. Reduced motion removes the side-pane entrance animation.

## Gotchas

- Both panes can have identical README tabs. Scope Right pane or focus it via its Review button; Alt+W acts on the last focused pane.
- Alt+Backslash opens/focuses the other pane. Split layout persists; close right-pane tabs to reset.
