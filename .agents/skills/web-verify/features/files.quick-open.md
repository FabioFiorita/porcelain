# files.quick-open

Quick open searches eligible worktree file names and opens the chosen file document. It also reaches other worktrees, across projects and, in the desktop app, across connected computers. Ignore rules keep files out of name results. Entering an explicit relative path, such as `config/.env`, offers `Open path config/.env` without scanning ignored folders; the existing server path guards still decide whether it can be read. Project-hidden paths stay out until Files → Show is enabled.

## How to get to it (user POV)

- `Mod+P` (`ControlOrMeta+p` with the browser driver) while reading the worktree, including with the Files panel closed. It opens the command dialog "Find a file" with combobox "Find a file by name".
- The navigator’s Keyboard shortcuts dialog lists the key under Workspace → Find a file.
- Pressing `Mod+P` again closes it.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

Before a full page load:

```sh
printf '# Quick target\n' > "$REPO/quick-target.md"
printf 'build.log\n' > "$REPO/.gitignore"
printf 'ignored output\n' > "$REPO/build.log"
```

`files-quick-open.test.tsx` covers finding a file by name and opening it, leaving out an ignored file, a direct path, hidden files, empty-query suggestions, the reads it makes and moving with Ctrl+J/K and Ctrl+N/P.

Not in the test: with no open file tabs or pinned files, the dialog prompts "Type a file name or relative path.". The tree still lists the ignored `build.log`.

### Observable proof

Open result content through text GET; server path list excludes ignored build.log.

## Gotchas

- `Mod+P` belongs to the worktree document workspace. Verify it with the Files panel closed too.
- Write setup files before loading the workspace. Name results exclude Git-ignored paths; an explicit path is an intentional direct open, not a broader search.
- Once visibility has loaded, a preferences refresh keeps the visible results mounted and reuses the file-name read. Check this with quick open left open while a second tab changes a file pin or hidden preference.
- While the list loads the dialog shows nothing for 400 ms, then one small spinner labelled "Reading file names". Wait for options before filling.
- Every word separated by a space must appear somewhere in the path, in any order; a pasted `:line` or `:line:column` ending is dropped. Matches ignore case and surrounding whitespace. Exact basenames rank first, followed by basename prefixes, basename contains, then path contains. Shorter paths win ties, followed by deterministic path order. The 50-result limit applies after ranking. Rows show the basename first and the parent folder dimmed.

## Other worktrees

1. Open worktree A, then worktree B, and press Mod+P. With nothing typed, A is the first option, `Worktree <title>, <project>`, above the open files; Enter goes back to it. Up to three recent worktrees appear, never the current one.
2. Type part of a branch, title or project name. The five best files come first, then up to five matching worktrees, then the remaining files. Choosing a worktree opens it and clears the query.
3. While file names are still loading, no worktree is offered for a typed query, so an early Enter cannot switch by accident. Unavailable worktrees and offline computers are left out.

Automated coverage: `workspace-shell.e2e.ts`.

## Explicit path and hidden preferences

`files-quick-open.test.tsx` opens the ignored `config/.env` by its full path, and hides a file until Files → Show.

Not in the test:

- Hidden ancestors also apply to direct paths.
- Absolute paths, traversal, `.git`, repeated separators and backslashes never get an explicit-path action.

Opening the worktree with Files closed makes no name-list or file-preference request for Quick Open. The shortcut opens the popup and reads preferences. Name-list reads begin only after entering a query. While visibility preferences are pending, candidates and explicit-path actions stay absent; failure offers Try again. Closing the popup unmounts those reads. Reopening the same file focuses its existing document tab.

## Empty query suggestions

`files-quick-open.test.tsx` checks the order (open files by most recent use, then pinned files, each once), leaves out folders and hidden files, reuses an open tab and makes no name read.

Not in the test: Changes, review documents, timelines and history do not appear.

Activation order lasts for the browser session in the existing tab owner and contains only currently open tabs. A cold reload seeds active-first followed by the saved tab order; it adds no stored history.
