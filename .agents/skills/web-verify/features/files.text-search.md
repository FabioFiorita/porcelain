# files.text-search

Find text in every file of the worktree and open a file at the matching line. Letter case is ignored and the text is taken literally. Ignored and binary files are never searched; files hidden in Files stay out until Files → Show is enabled.

## How to get to it (user POV)

- `Mod+Shift+F` while reading a worktree, with the Files panel open or closed. It opens the command dialog "Find text in all files".
- The "Find text in all files" button beside the search box of the Files panel.
- The navigator’s Keyboard shortcuts dialog lists the key under Workspace → Find text in all files.
- Pressing `Mod+Shift+F` again or `Escape` closes it. Its last text is kept, selected, for the next time.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

```sh
printf 'one\ntwo\nA Needle here\n' > "$REPO/search-target.ts"
printf 'title\n\nneedle in a document\n' > "$REPO/search-target.md"
printf 'build.log\n' > "$REPO/.gitignore"
printf 'needle\n' > "$REPO/build.log"
```

### 1. Find text and open its line

1. Press `ControlOrMeta+Shift+f`. Expect: the dialog with a focused, empty combobox and the note "Ignored, hidden and binary files are left out."
2. Fill `needle`. Expect: the groups "search-target.md" and "search-target.ts", each with its line number and the match highlighted, and no `build.log`.
3. Choose the `search-target.ts` line. Expect: the file opens with line 3 selected.
4. Search again and choose the `search-target.md` line. Expect: the file opens on Source, with line 3 selected.
5. Fill text no file contains. Expect: "No file contains that text."

### 2. Too many matches

Search one common letter. Expect: at most 20 lines of each file and 500 in all, followed by "Only the first matches are shown. Type more to narrow them."

### 3. A pasted line number

Press `ControlOrMeta+p`, paste `search-target.ts:3` and press Enter. Expect: the file opens with line 3 selected.

### Observable proof

`GET /api/worktrees/<worktreeId>/search?text=needle` answers 200 once typing pauses. Typing on cancels the request before it.

Automated coverage: `files-text-search.test.tsx` and the server's `files-search-text.integration.ts`.
