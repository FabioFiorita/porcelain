# files.tree-expansion

Opening a folder loads its children lazily. A folder with more than 2,000 entries lists its first 2,000 and says how many more are not shown; search still finds the rest. A single-child folder chain becomes one row and opens with one click. A close while a read is pending keeps the resulting flattened row closed and does not load the next directory.

## How to get to it (user POV)

- Review (phone width) → Files → a folder in the tree under region "All files". At desktop width Files is in the review sidebar.
- A focused folder opens with ArrowRight and closes with ArrowLeft.
- [Quick open](files.quick-open.md) and opening a [pinned file](files.pin.md) reveal the selected file's ancestor folders. "Search files" searches the recursive Quick Open path index, including untracked files in unopened folders, with case-insensitive path/name matching.

## Driving it with browser

Preconditions: [surface baseline](README.md).

```sh
mkdir -p "$REPO/a/b" "$REPO/c/d/e" "$REPO/x/nested" "$REPO/w" "$REPO/closed/b/x" "$REPO/closed/b/y"
printf 'First file\n' > "$REPO/a/b/first.txt"
printf 'Second file\n' > "$REPO/a/b/second.txt"
printf 'Keep visible\n' > "$REPO/x/nested/visible.txt"
printf 'Deep file\n' > "$REPO/c/d/e/deep.txt"
printf 'Lazy sibling\n' > "$REPO/w/loaded.txt"
printf 'Stay closed\n' > "$REPO/closed/b/x/closed.txt"
```

`files-tree-expansion.test.tsx` opens single-child chains with one click, closes them with the pointer and the arrow keys, closes a folder and collapses all before a held read finishes, searches with and without matches, and returns to Files with its search and expansion. `file-tree.spec.ts` keeps a closed folder closed when a sibling is deleted. `files-search.desktop.e2e.ts` searches a deeply nested, untracked name.

Not in the tests:

1. Load and open "x / nested", then observe the tree's shadow root for childList, subtree and attributes. On every callback look up rows by name again: "visible.txt" must exist and "x / nested" must retain `aria-expanded="true"`. Click "w" (which sorts before "x"): "loaded.txt" appears without a recorded disappearance or collapse.
2. While the filename index is pending or after it failed, "No files match your search." does not show; failure keeps its retry action. Hidden files stay excluded until Show is enabled, and the no-match state leaves that control available.
3. Open "closed" and then its child "x" until "closed.txt" is visible. Collapse "closed / b", then remove the empty fixture directory `closed/b/y` on disk. After the live rebuild, "closed / b / x" stays collapsed and "closed.txt" stays absent.
4. Take the screenshot after the first click on "a" in light and dark, at phone and desktop width. Native Electron bridge behavior is outside this map.

To hold a read by hand, start from a full page load with cold reads and arm `GET .../directory?path=a` before page initialization using browser-context routing. Restore routing in `finally`.

### A folder past the listing limit

```sh
mkdir -p "$REPO/bulk" && for i in $(seq -w 0 4999); do printf 'line %s\n' "$i" > "$REPO/bulk/file-$i.txt"; done
```

1. Open "bulk". It lists its first 2,000 entries (folders first) and the panel shows "bulk: 3,000 more not shown; search to find them." `GET .../directory?path=bulk` answers 200 with `omitted: 3000`; no folder-read failure appears below the tree.
2. Search `file-4999`, open it, then clear the search: the file stays open and stays in the tree under "bulk".

### Observable proof

Directory reads answer 200. Closing an ancestor before a held read settles must not open/read its child; remaining paths stay closed even if sibling deletion flattens the chain. A removed/reintroduced path is newly discovered.

## Gotchas

- A pending directory read is not an empty folder. Close before release to prove cancellation rather than ordinary expansion.

## Returning to Files

Open a folder, enter a search, and open a matching file. Return through Review → Files: the query and requested folders remain. Clear search and confirm the earlier expansion. Close and reopen the panel with a closed loaded folder too: it stays closed. State is scoped to environment and worktree, and preserves the focused row and first visible tree path without retaining live tree subscriptions while closed. Pierre restores the row anchor rather than an exact pixel offset.

## File type icons

Files use Pierre’s coloured Complete icons, including TypeScript, React for TSX, JSON, Markdown, named configuration files and a generic fallback. Folders and chevrons keep their existing appearance. Check expanded folders and search results in light and dark mode. Mobile parses the bundled SVG artwork once before rows mount. Regenerate the shared upstream data after a Pierre upgrade with `node scripts/generate-file-icons.ts`.
