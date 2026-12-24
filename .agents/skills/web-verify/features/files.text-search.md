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

`files-text-search.test.tsx` opens a Markdown match on Source with its line selected. The server's `files-search-text.integration.ts` covers which files match.

Not in the tests:

- Before typing, the dialog shows "Ignored, hidden and binary files are left out." Text no file contains gives "No file contains that text."
- `needle` lists the groups "search-target.md" and "search-target.ts", each with its line number and the match highlighted, and no `build.log`. Choosing the `search-target.ts` line opens the file with line 3 selected.

### 2. Too many matches

Search one common letter. Expect: at most 20 lines of each file and 500 in all, followed by "Only the first matches are shown. Type more to narrow them."

### 3. A pasted line number

Press `ControlOrMeta+p`, paste `search-target.ts:3` and press Enter. Expect: the file opens with line 3 selected.

### Observable proof

`GET /api/worktrees/<worktreeId>/search?text=needle` answers 200 once typing pauses. Typing on cancels the request before it.
